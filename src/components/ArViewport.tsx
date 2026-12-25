import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ALLOY_MAP } from '../data/alloys';
import {
  detectArucoMarkers,
  estimateArucoMarkerPose,
  type ArucoDictId,
} from '../scene/arucoRuntime';
import {
  buildHalfCircleGuide,
  type HalfCircleGuideObject,
} from '../scene/halfCircleGuide';
import { dataUrlToImageBitmap } from '../scene/markerGenerator';
import { buildMetalBarGroup, type MetalBarObject } from '../scene/metalBarGeometry';
import { buildCretaCar, type CretaCarObject, type PathParams } from '../scene/cretaCarGeometry';
import {
  createFloorGridMesh,
  createProceduralTextures,
  type ProceduralTextureSet,
} from '../scene/textures';
import type {
  BarConfig,
  CameraPreset,
  InteractionMode,
  PlacedBar,
} from '../types/ar';

interface ArViewportProps {
  bars: PlacedBar[];
  selectedBarId: string | null;
  config: BarConfig;
  mode: InteractionMode;
  nextRotationDeg: number;
  cameraPreset: CameraPreset;
  cameraPresetNonce: number;
  cameraEnabled: boolean;
  xrToggleNonce: number;
  markerSrc: string;
  markerWidthCm: number;
  arucoDict: ArucoDictId;
  onXrSupportChange: (supported: boolean) => void;
  onXrActiveChange: (active: boolean) => void;
  onXrStatusChange: (status: string | null) => void;
  onCameraError: (message: string | null) => void;
  onPlaceBar: (x: number, z: number, y?: number, rotationRad?: number) => void;
  onSelectBar: (id: string | null) => void;
  onMoveBar: (id: string, x: number, z: number) => void;
  carPlaying: boolean;
  carSpeed: number;
}

const CAMERA_PRESETS: Record<
  CameraPreset,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  hero: { pos: [-1.4, 5.2, 5.4], target: [1.6, 0.02, -2.2] },
  top: { pos: [0.01, 14.5, -1.6], target: [1.2, 0, -2.4] },
  low: { pos: [0.6, 0.9, 2.1], target: [0.4, 0.02, -1.8] },
  orbit: { pos: [8.4, 4.8, 3.2], target: [1.6, 0.02, -2.2] },
};

const _raycaster = new THREE.Raycaster();
const _ndc = new THREE.Vector2();
const _floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const _hitPoint = new THREE.Vector3();
const _desiredPos = new THREE.Vector3();
const _desiredTarget = new THREE.Vector3();
const _xrCamPos = new THREE.Vector3();
const _xrToCam = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function ArViewport({
  bars,
  selectedBarId,
  config,
  mode,
  nextRotationDeg,
  cameraPreset,
  cameraPresetNonce,
  cameraEnabled,
  xrToggleNonce,
  markerSrc,
  markerWidthCm,
  arucoDict,
  onXrSupportChange,
  onXrActiveChange,
  onXrStatusChange,
  onCameraError,
  onPlaceBar,
  onSelectBar,
  onMoveBar,
  carPlaying,
  carSpeed,
}: ArViewportProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [contextLost, setContextLost] = useState(false);

  // Refs for latest React state inside persistent WebGL handlers
  const stateRef = useRef({
    bars,
    selectedBarId,
    config,
    mode,
    nextRotationDeg,
    cameraEnabled,
    markerSrc,
    markerWidthCm,
    arucoDict,
    onPlaceBar,
    onSelectBar,
    onMoveBar,
    onXrStatusChange,
    setCarPathParams: (_p: PathParams) => {},
    setCarProgress: (_p: number) => {},
    setCarSpeed: (_mps: number) => {},
    toggleCarAnimation: () => {},
    isCarAnimating: (): boolean => false,
  });
  stateRef.current = {
    bars,
    selectedBarId,
    config,
    mode,
    nextRotationDeg,
    cameraEnabled,
    markerSrc,
    markerWidthCm,
    arucoDict,
    onPlaceBar,
    onSelectBar,
    onMoveBar,
    onXrStatusChange,
    setCarPathParams: (p) => { carRef.current?.setPathParams(p); },
    setCarProgress: (p) => { carRef.current?.setProgress(p); carProgressRef.current = p; },
    setCarSpeed: (mps) => { carRef.current?.setSpeed(mps); carSpeedRef.current = mps; },
    toggleCarAnimation: () => { carRef.current?.toggleAnimation(); carPlayingRef.current = carRef.current?.isAnimating() ?? false; },
    isCarAnimating: () => carRef.current?.isAnimating() ?? false,
  };

  const sceneControlsRef = useRef<{
    syncBars: () => void;
    syncVisualFlags: () => void;
    syncGhost: () => void;
    triggerCameraPreset: (preset: CameraPreset) => void;
    setCameraBgMode: (active: boolean) => void;
    setLiveArucoPose: (pose: { x: number; y: number; z: number } | null) => void;
    toggleXrSession: () => Promise<void>;
    setCarPathParams: (p: PathParams) => void;
    setCarProgress: (p: number) => void;
    setCarSpeed: (mps: number) => void;
    toggleCarAnimation: () => void;
    isCarAnimating: () => boolean;
  } | null>(null);

  const carRef = useRef<CretaCarObject | null>(null);
  const carProgressRef = useRef(0);
  const carSpeedRef = useRef(1.0);
  const carPlayingRef = useRef(false);

  // Manage optional webcam feed for real-world AR floor preview
  useEffect(() => {
    let stream: MediaStream | null = null;
    let cancelled = false;

    async function requestCameraStream(): Promise<MediaStream> {
      const candidates: MediaStreamConstraints[] = [
        {
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 960 },
            height: { ideal: 540 },
          },
          audio: false,
        },
        {
          video: { facingMode: 'user' },
          audio: false,
        },
        { video: true, audio: false },
      ];

      let lastErr: unknown;
      for (const constraints of candidates) {
        try {
          return await navigator.mediaDevices.getUserMedia(constraints);
        } catch (err) {
          lastErr = err;
          const name = err instanceof DOMException ? err.name : '';
          // Do not retry if permission itself was denied or blocked by policy
          if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
            throw err;
          }
        }
      }
      throw lastErr;
    }

    async function enableCamera() {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        onCameraError('Live camera feed requires HTTPS and a camera-enabled browser.');
        return;
      }
      try {
        try {
          stream = await requestCameraStream();
        } catch (firstErr) {
          const firstName = firstErr instanceof DOMException ? firstErr.name : '';
          if (firstName === 'NotReadableError' || firstName === 'AbortError') {
            // Brief wait allows Android Chrome to release camera after exiting WebXR
            await new Promise((r) => window.setTimeout(r, 500));
            if (cancelled) return;
            stream = await requestCameraStream();
          } else {
            throw firstErr;
          }
        }
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        const video = videoRef.current;
        if (video) {
          video.setAttribute('playsinline', 'true');
          video.muted = true;
          video.srcObject = stream;
          if (video.readyState < 1) {
            await new Promise<void>((resolve) => {
              const onReady = () => {
                video.removeEventListener('loadedmetadata', onReady);
                resolve();
              };
              video.addEventListener('loadedmetadata', onReady);
              window.setTimeout(onReady, 1500);
            });
          }
          await video.play().catch(() => undefined);
        }
        if (!cancelled) {
          onCameraError(null);
          sceneControlsRef.current?.setCameraBgMode(true);
        }
      } catch (err) {
        if (!cancelled) {
          const name = err instanceof DOMException ? err.name : '';
          let msg = 'Unable to open camera. Showing studio floor simulator.';
          if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
            msg = 'Camera permission denied. Allow camera access in your browser bar and try again.';
          } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
            msg = 'No camera device found on this machine.';
          } else if (name === 'NotReadableError' || name === 'TrackStartError') {
            msg = 'Camera is already in use by another app or tab.';
          } else if (name === 'SecurityError') {
            msg = 'Camera blocked by browser security policy. Open the app directly over HTTPS.';
          }
          onCameraError(msg);
          sceneControlsRef.current?.setCameraBgMode(false);
        }
      }
    }

    if (cameraEnabled) {
      void enableCamera();
    } else {
      sceneControlsRef.current?.setCameraBgMode(false);
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
    }

    return () => {
      cancelled = true;
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
    };
  }, [cameraEnabled, onCameraError]);

  // Real-time ArUco marker detection on the live <video> feed (works with zero Chrome flags)
  useEffect(() => {
    const overlay = overlayCanvasRef.current;
    if (!cameraEnabled) {
      sceneControlsRef.current?.setLiveArucoPose(null);
      if (overlay) {
        const ctx = overlay.getContext('2d');
        ctx?.clearRect(0, 0, overlay.width, overlay.height);
      }
      return;
    }

    let cancelled = false;
    let timerId = 0;
    const probeCanvas = document.createElement('canvas');
    const probeCtx = probeCanvas.getContext('2d', { willReadFrequently: true });
    let smoothedPose: { x: number; y: number; z: number } | null = null;
    let missedFrames = 0;
    let lastLockedId: number | null = null;

    stateRef.current.onXrStatusChange(
      `Scanning live camera for ArUco (${stateRef.current.arucoDict.replace('ARUCO_', '')})…`,
    );

    const tick = () => {
      if (cancelled) return;
      const video = videoRef.current;
      const overlayEl = overlayCanvasRef.current;

      if (video && probeCtx && video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0) {
        const vw = video.videoWidth;
        const vh = video.videoHeight;
        const targetW = Math.min(480, vw);
        const targetH = Math.round((vh / vw) * targetW);
        if (probeCanvas.width !== targetW || probeCanvas.height !== targetH) {
          probeCanvas.width = targetW;
          probeCanvas.height = targetH;
        }
        probeCtx.drawImage(video, 0, 0, targetW, targetH);
        const imgData = probeCtx.getImageData(0, 0, targetW, targetH);

        let markers: ReturnType<typeof detectArucoMarkers> = [];
        try {
          markers = detectArucoMarkers(imgData, stateRef.current.arucoDict);
        } catch {
          markers = [];
        }

        // Resize 2D overlay canvas to match container CSS pixels
        if (overlayEl) {
          const cw = overlayEl.clientWidth || 1;
          const ch = overlayEl.clientHeight || 1;
          if (overlayEl.width !== cw || overlayEl.height !== ch) {
            overlayEl.width = cw;
            overlayEl.height = ch;
          }
          const octx = overlayEl.getContext('2d');
          if (octx) {
            octx.clearRect(0, 0, cw, ch);
            if (markers.length > 0) {
              const scale = Math.max(cw / vw, ch / vh);
              const offsetX = (cw - vw * scale) * 0.5;
              const offsetY = (ch - vh * scale) * 0.5;
              const m = markers[0];

              octx.strokeStyle = '#f59e0b';
              octx.lineWidth = 3;
              octx.beginPath();
              m.corners.forEach((c, idx) => {
                const sx = (c.x / targetW) * vw * scale + offsetX;
                const sy = (c.y / targetH) * vh * scale + offsetY;
                if (idx === 0) octx.moveTo(sx, sy);
                else octx.lineTo(sx, sy);
              });
              octx.closePath();
              octx.stroke();

              const labelX = (m.corners[0].x / targetW) * vw * scale + offsetX;
              const labelY = (m.corners[0].y / targetH) * vh * scale + offsetY - 10;
              octx.font = '600 12px "JetBrains Mono", monospace';
              const tag = `ID #${m.id}`;
              const tw = octx.measureText(tag).width + 12;
              octx.fillStyle = 'rgba(20, 23, 28, 0.9)';
              octx.fillRect(labelX - 2, labelY - 15, tw, 20);
              octx.fillStyle = '#fcd34d';
              octx.fillText(tag, labelX + 4, labelY - 1);
            }
          }
        }

        if (markers.length > 0) {
          missedFrames = 0;
          const m = markers[0];
          const pose = estimateArucoMarkerPose(
            m.corners,
            targetW,
            targetH,
            stateRef.current.markerWidthCm / 100,
            60,
          );
          if (pose) {
            if (!smoothedPose) {
              smoothedPose = { x: pose.x, y: pose.y, z: pose.z };
            } else {
              const alpha = 0.3;
              smoothedPose = {
                x: smoothedPose.x + (pose.x - smoothedPose.x) * alpha,
                y: smoothedPose.y + (pose.y - smoothedPose.y) * alpha,
                z: smoothedPose.z + (pose.z - smoothedPose.z) * alpha,
              };
            }
            sceneControlsRef.current?.setLiveArucoPose(smoothedPose);
            if (lastLockedId !== m.id) {
              lastLockedId = m.id;
            }
            stateRef.current.onXrStatusChange(
              `ArUco #${m.id} locked (${pose.distance.toFixed(2)} m) — ${stateRef.current.config.dimensions.length.toFixed(2)} m bar anchored toward camera`,
            );
          }
        } else {
          missedFrames += 1;
          if (missedFrames >= 6 && smoothedPose) {
            smoothedPose = null;
            lastLockedId = null;
            sceneControlsRef.current?.setLiveArucoPose(null);
            stateRef.current.onXrStatusChange(
              `Scanning live camera for ArUco (${stateRef.current.arucoDict.replace('ARUCO_', '')})…`,
            );
          }
        }
      }

      timerId = window.setTimeout(tick, 85);
    };

    timerId = window.setTimeout(tick, 180);

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
      sceneControlsRef.current?.setLiveArucoPose(null);
      if (overlay) {
        const ctx = overlay.getContext('2d');
        ctx?.clearRect(0, 0, overlay.width, overlay.height);
      }
    };
  }, [cameraEnabled, arucoDict]);

  // Mount Three.js WebGL scene once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const isMobile = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    const fastMode = isSoftwareGl || isMobile;

    const renderer = new THREE.WebGLRenderer({
      antialias: !fastMode,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    // Cap pixel ratio aggressively on phones so high-DPI screens stay at 60 FPS
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : isMobile ? Math.min(window.devicePixelRatio, 1.25) : Math.min(window.devicePixelRatio, 2),
    );
    renderer.shadowMap.enabled = !fastMode;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setClearColor(0x181b20, 1);
    renderer.setSize(container.clientWidth || 1, container.clientHeight || 1);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.background = 'transparent';
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => {
      setContextLost(false);
      requestRender();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const scene = new THREE.Scene();
    const studioBg = new THREE.Color('#181b20');
    scene.background = studioBg;
    scene.fog = new THREE.FogExp2('#181b20', 0.04);

    // Procedural HDRI studio environment map for crisp metallic reflections
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    const maxAnisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const textures: ProceduralTextureSet = createProceduralTextures(maxAnisotropy);

    const camera = new THREE.PerspectiveCamera(
      42,
      (container.clientWidth || 1) / (container.clientHeight || 1),
      0.02,
      80,
    );
    camera.position.set(...CAMERA_PRESETS.hero.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...CAMERA_PRESETS.hero.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.065;
    controls.maxPolarAngle = Math.PI / 2 - 0.045;
    controls.minPolarAngle = 0.08;
    controls.minDistance = 0.35;
    controls.maxDistance = 24;
    controls.enablePan = true;
    controls.update();

    // Balanced three-point studio lighting rig
    const hemiLight = new THREE.HemisphereLight(0xcdd8e8, 0x262930, 0.95);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff2de, 2.35);
    keyLight.position.set(2.4, 3.6, 2.2);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 12;
    const shadowBound = 2.6;
    keyLight.shadow.camera.left = -shadowBound;
    keyLight.shadow.camera.right = shadowBound;
    keyLight.shadow.camera.top = shadowBound;
    keyLight.shadow.camera.bottom = -shadowBound;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.015;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xb8d4f5, 1.05);
    rimLight.position.set(-2.6, 1.9, -2.5);
    scene.add(rimLight);

    const fillLight = new THREE.DirectionalLight(0xe4e9f2, 0.55);
    fillLight.position.set(-2.2, 1.1, 2.1);
    scene.add(fillLight);

    // Architectural polished concrete studio floor
    const floorGeo = new THREE.PlaneGeometry(36, 36);
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = new THREE.MeshStandardMaterial({
      map: textures.floorColor,
      roughnessMap: textures.floorRoughness,
      roughness: 0.78,
      metalness: 0.08,
      envMapIntensity: 0.6,
    });
    const studioFloor = new THREE.Mesh(floorGeo, floorMat);
    studioFloor.receiveShadow = true;
    scene.add(studioFloor);

    // Transparent shadow-catcher floor used only when real webcam feed is active
    const shadowFloorMat = new THREE.ShadowMaterial({ opacity: 0.36 });
    const shadowCatcherFloor = new THREE.Mesh(floorGeo, shadowFloorMat);
    shadowCatcherFloor.receiveShadow = true;
    shadowCatcherFloor.visible = false;
    scene.add(shadowCatcherFloor);

    // Crisp GPU-safe amber AR floor grid overlay (10 m x 10 m, 25 cm squares, 1.0 m major lines)
    const planeGrid = createFloorGridMesh(10.0);
    scene.add(planeGrid);

    // Line-only reverse-parking car path guide (default R = 5.3 m, 90° turn)
    let halfCircleObj: HalfCircleGuideObject | null = null;
    let currentArcKey = '';

    function ensureHalfCircle(
      radiusM: number,
      direction: 'left' | 'right',
      carWidthM: number,
      wheelbaseM: number,
      facing: 'front' | 'rear',
    ) {
      const nextKey = `${radiusM.toFixed(2)}|${direction}|${carWidthM.toFixed(2)}|${wheelbaseM.toFixed(2)}|${facing}`;
      if (halfCircleObj && currentArcKey === nextKey) return;
      const prevPos = halfCircleObj?.group.position.clone() ?? new THREE.Vector3(0, 0, 0);
      const prevRotY = halfCircleObj?.group.rotation.y ?? 0;
      if (halfCircleObj) {
        scene.remove(halfCircleObj.group);
        halfCircleObj.dispose();
      }
      halfCircleObj = buildHalfCircleGuide(radiusM, direction, carWidthM, 90, wheelbaseM, facing);
      halfCircleObj.group.position.copy(prevPos);
      halfCircleObj.group.rotation.y = prevRotY;
      currentArcKey = nextKey;
      scene.add(halfCircleObj.group);
    }
    ensureHalfCircle(
      stateRef.current.config.arcRadiusM,
      stateRef.current.config.arcDirection,
      stateRef.current.config.carWidthM,
      stateRef.current.config.wheelbaseM,
      stateRef.current.config.arcFacing,
    );

    // Sparse ARCore tracking feature point cloud
    const pointCount = 140;
    const ptPositions = new Float32Array(pointCount * 3);
    let seed = 918273;
    const nextRand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < pointCount; i++) {
      const r = 0.28 + Math.sqrt(nextRand()) * 2.15;
      const theta = nextRand() * Math.PI * 2;
      ptPositions[i * 3] = Math.cos(theta) * r;
      ptPositions[i * 3 + 1] = 0.006 + nextRand() * 0.012;
      ptPositions[i * 3 + 2] = Math.sin(theta) * r;
    }
    const ptsGeo = new THREE.BufferGeometry();
    ptsGeo.setAttribute('position', new THREE.BufferAttribute(ptPositions, 3));
    const ptsMat = new THREE.PointsMaterial({
      color: 0xfcd34d,
      size: 0.022,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
    });
    const featurePoints = new THREE.Points(ptsGeo, ptsMat);
    scene.add(featurePoints);

    // ARCore hit-test placement reticle
    const reticleGeo = new THREE.PlaneGeometry(0.19, 0.19);
    reticleGeo.rotateX(-Math.PI / 2);
    const reticleMat = new THREE.MeshBasicMaterial({
      map: textures.reticleTexture,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const reticle = new THREE.Mesh(reticleGeo, reticleMat);
    reticle.position.y = 0.0025;
    reticle.visible = false;
    reticle.renderOrder = 3;
    scene.add(reticle);

    // Ghost bar preview under cursor in Place mode
    const ghostGroup = new THREE.Group();
    ghostGroup.visible = false;
    scene.add(ghostGroup);
    let ghostMesh: THREE.Mesh | null = null;
    let ghostEdge: THREE.LineSegments | null = null;

    function rebuildGhost() {
      if (ghostMesh) {
        ghostGroup.remove(ghostMesh);
        ghostMesh.geometry.dispose();
        (ghostMesh.material as THREE.Material).dispose();
      }
      if (ghostEdge) {
        ghostGroup.remove(ghostEdge);
        ghostEdge.geometry.dispose();
        (ghostEdge.material as THREE.Material).dispose();
      }
      const { dimensions, alloyId } = stateRef.current.config;
      const alloy = ALLOY_MAP[alloyId];
      const geo = new THREE.BoxGeometry(dimensions.length, dimensions.height, dimensions.width);
      geo.translate(0, dimensions.height / 2, 0);
      const mat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(alloy.color),
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
      });
      ghostMesh = new THREE.Mesh(geo, mat);
      ghostGroup.add(ghostMesh);

      const edgeGeo = new THREE.EdgesGeometry(geo);
      const edgeMat = new THREE.LineBasicMaterial({
        color: 0xf59e0b,
        transparent: true,
        opacity: 0.72,
      });
      ghostEdge = new THREE.LineSegments(edgeGeo, edgeMat);
      ghostGroup.add(ghostEdge);

      ghostGroup.rotation.y = THREE.MathUtils.degToRad(stateRef.current.nextRotationDeg);
    }
    rebuildGhost();

    // Container group for all placed metal bars with incremental signature sync
    const barsGroup = new THREE.Group();
    scene.add(barsGroup);
    const barObjects = new Map<string, { obj: MetalBarObject; sig: string }>();

    // Realistic 3D Hyundai Creta car — animated along the guide path
    const car = buildCretaCar(config.carWidthM, config.wheelbaseM, fastMode);
    carRef.current = car;
    scene.add(car.group);
    car.group.visible = false;

    // Track active WebXR start timestamp so desktop studio preview bar doesn't float at eye level
    let xrStartTime = 0;

    function syncBars() {
      const { bars: currentBars, selectedBarId: selId, config: cfg } = stateRef.current;
      const keepIds = new Set<string>();

      for (const bar of currentBars) {
        // Hide studio preview bars placed before the WebXR session began
        if (xrStartTime > 0 && bar.placedAt < xrStartTime) {
          continue;
        }
        keepIds.add(bar.id);
        const isSelected = xrStartTime === 0 && bar.id === selId && stateRef.current.mode === 'move';
        const sig = `${bar.alloyId}|${bar.dimensions.length.toFixed(3)}|${bar.dimensions.width.toFixed(3)}|${bar.dimensions.height.toFixed(3)}|${bar.roughness.toFixed(2)}|${cfg.showContactShadow}|${isSelected}`;
        const existing = barObjects.get(bar.id);

        if (existing && existing.sig === sig) {
          // Fast path: only update transform without rebuilding geometry or materials
          existing.obj.group.position.set(bar.x, bar.y ?? 0, bar.z);
          existing.obj.group.rotation.y = bar.rotationY;
          continue;
        }

        if (existing) {
          barsGroup.remove(existing.obj.group);
          existing.obj.dispose();
        }

        const obj = buildMetalBarGroup(
          bar.id,
          bar.alloyId,
          bar.dimensions,
          bar.roughness,
          cfg.showContactShadow,
          isSelected,
          textures,
          fastMode,
        );
        obj.group.position.set(bar.x, bar.y ?? 0, bar.z);
        obj.group.rotation.y = bar.rotationY;
        barsGroup.add(obj.group);
        barObjects.set(bar.id, { obj, sig });
      }

      // Dispose removed bars only
      barObjects.forEach((entry, id) => {
        if (!keepIds.has(id)) {
          barsGroup.remove(entry.obj.group);
          entry.obj.dispose();
          barObjects.delete(id);
        }
      });

      requestRender();
    }

    function syncVisualFlags() {
      const { config: cfg } = stateRef.current;
      ensureHalfCircle(
        cfg.arcRadiusM,
        cfg.arcDirection,
        cfg.carWidthM,
        cfg.wheelbaseM,
        cfg.arcFacing,
      );
      if (!liveCamActive && !activeXrSession) {
        planeGrid.position.set(0, 0.002, 0);
        featurePoints.position.set(0, 0, 0);
        planeGrid.visible = cfg.showPlaneGrid;
        featurePoints.visible = cfg.showFeaturePoints;
        if (halfCircleObj) {
          halfCircleObj.group.rotation.y = 0;
          halfCircleObj.group.visible = cfg.showHalfCircle;
        }
      } else if (activeXrSession) {
        // Respect toggle without moving the world-locked anchor
        planeGrid.visible = xrFloorLocked && cfg.showPlaneGrid;
        featurePoints.visible = xrFloorLocked && cfg.showFeaturePoints;
        if (halfCircleObj) {
          halfCircleObj.group.rotation.y = xrGuideBaseYaw;
          halfCircleObj.group.visible = xrGuidePlaced && cfg.showHalfCircle;
        }
      } else {
        // Live Camera (non-WebXR) only shows grid & arc when anchored to a detected ArUco marker
        const hasMarker = Boolean(liveArucoBarObj?.group.visible);
        planeGrid.visible = hasMarker && cfg.showPlaneGrid;
        if (halfCircleObj) {
          halfCircleObj.group.visible = hasMarker && cfg.showHalfCircle;
        }
        featurePoints.visible = false;
      }
      if (stateRef.current.mode !== 'place' && !activeXrSession) {
        reticle.visible = false;
        ghostGroup.visible = false;
      }
      // Hyundai Creta on guide path
      const sign = cfg.arcDirection === 'right' ? 1 : -1;
      const zDir = cfg.arcFacing === 'rear' ? 1 : -1;
      const radius = Math.max(2.5, cfg.arcRadiusM);
      const cx = sign * radius;
      const sweepRad = THREE.MathUtils.degToRad(90);
      carRef.current?.setPathParams({ cx, sign, zDir, radius, sweepRad });
      carRef.current?.setProgress(carProgressRef.current);
      car.group.visible = cfg.showHalfCircle && carPlayingRef.current;
      if (carPlayingRef.current) {
        const pathLength = sweepRad * radius;
        carProgressRef.current = (carProgressRef.current + (carSpeedRef.current / pathLength) * 0.016) % 1.0;
        carRef.current?.setProgress(carProgressRef.current);
      }
      requestRender();
    }

    let savedCamPos: THREE.Vector3 | null = null;
    let savedControlsTarget: THREE.Vector3 | null = null;
    let savedFov: number | null = null;
    let liveCamActive = false;
    let liveArucoBarObj: MetalBarObject | null = null;

    function ensureLiveArucoBar() {
      const cfg = stateRef.current.config;
      if (liveArucoBarObj) {
        scene.remove(liveArucoBarObj.group);
        liveArucoBarObj.dispose();
        liveArucoBarObj = null;
      }
      liveArucoBarObj = buildMetalBarGroup(
        'live-aruco-bar',
        cfg.alloyId,
        cfg.dimensions,
        cfg.roughness,
        cfg.showContactShadow,
        false,
        textures,
        fastMode,
      );
      liveArucoBarObj.group.visible = false;
      scene.add(liveArucoBarObj.group);
    }

    function setLiveArucoPose(pose: { x: number; y: number; z: number } | null) {
      if (!liveCamActive || !pose) {
        if (liveArucoBarObj) liveArucoBarObj.group.visible = false;
        if (liveCamActive) {
          // Do not draw a camera-stuck grid or arc when no marker is locked
          planeGrid.visible = false;
          if (halfCircleObj) halfCircleObj.group.visible = false;
        }
        requestRender();
        return;
      }
      if (!liveArucoBarObj) ensureLiveArucoBar();
      if (!liveArucoBarObj) return;

      // Camera sits at origin looking straight down -Z during Live Camera ArUco mode
      const farX = pose.x;
      const farY = pose.y;
      const farZ = pose.z;
      const toCam = new THREE.Vector2(-farX, -farZ);
      if (toCam.lengthSq() < 0.0001) toCam.set(0, 1);
      else toCam.normalize();

      const halfLen = stateRef.current.config.dimensions.length * 0.5;
      const cx = farX + toCam.x * halfLen;
      const cz = farZ + toCam.y * halfLen;
      liveArucoBarObj.group.position.set(cx, farY, cz);
      liveArucoBarObj.group.rotation.y = Math.atan2(-toCam.y, toCam.x);
      liveArucoBarObj.group.visible = true;

      // Anchor grid & half-circle directly onto the detected ArUco marker center
      planeGrid.position.set(farX, farY - 0.002, farZ);
      planeGrid.visible = stateRef.current.config.showPlaneGrid;
      if (halfCircleObj) {
        halfCircleObj.group.position.set(farX, farY, farZ);
        halfCircleObj.group.rotation.y = Math.atan2(toCam.x, toCam.y);
        halfCircleObj.group.visible = stateRef.current.config.showHalfCircle;
      }

      barsGroup.visible = false;
      requestRender();
    }

    function setCameraBgMode(active: boolean) {
      if (active) {
        if (!liveCamActive && !activeXrSession) {
          savedCamPos = camera.position.clone();
          savedControlsTarget = controls.target.clone();
          savedFov = camera.fov;
          liveCamActive = true;
          camera.position.set(0, 0, 0);
          camera.lookAt(0, 0, -1);
          camera.fov = 60;
          camera.updateProjectionMatrix();
          controls.enabled = false;
          // Keep grid & arc hidden until locked to a real ArUco marker so they don't move with phone
          planeGrid.visible = false;
          if (halfCircleObj) halfCircleObj.group.visible = false;
          featurePoints.visible = false;
          ghostGroup.visible = false;
          reticle.visible = false;
          barsGroup.visible = false;
          ensureLiveArucoBar();
        }
        scene.background = null;
        scene.fog = null;
        studioFloor.visible = false;
        // Skip fullscreen shadow-catcher pass on fastMode/WebXR where contact shadow quads already ground bars
        shadowCatcherFloor.visible = !fastMode && !liveCamActive && renderer.shadowMap.enabled;
        renderer.setClearColor(0x000000, 0);
        renderer.setClearAlpha(0);
      } else {
        if (liveCamActive) {
          liveCamActive = false;
          controls.enabled = true;
          if (savedCamPos) camera.position.copy(savedCamPos);
          if (savedControlsTarget) controls.target.copy(savedControlsTarget);
          if (savedFov !== null) {
            camera.fov = savedFov;
            camera.updateProjectionMatrix();
          }
          controls.update();
          if (liveArucoBarObj) liveArucoBarObj.group.visible = false;
          barsGroup.visible = true;
          syncVisualFlags();
        }
        scene.background = studioBg;
        scene.fog = new THREE.FogExp2('#181b20', 0.04);
        studioFloor.visible = true;
        shadowCatcherFloor.visible = false;
        renderer.setClearColor(0x181b20, 1);
        renderer.setClearAlpha(1);
      }
      requestRender();
    }

    // Smooth camera preset transition state
    let transitionActive = false;
    let lastTimestamp = performance.now();

    function triggerCameraPreset(preset: CameraPreset) {
      const spec = CAMERA_PRESETS[preset];
      _desiredPos.set(...spec.pos);
      _desiredTarget.set(...spec.target);
      transitionActive = true;
      lastTimestamp = performance.now();
      requestRender();
    }

    controls.addEventListener('start', () => {
      transitionActive = false;
    });

    // On-demand render scheduler (with software WebGL GPU-fence pacing)
    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let disposed = false;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } else {
        frameId = window.setTimeout(cb, 80);
      }
    }

    function requestRender() {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        if (disposed) return;
        renderDirty = false;

        const now = performance.now();
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTimestamp) / 1000));
        lastTimestamp = now;

        if (transitionActive) {
          camera.position.x = THREE.MathUtils.damp(camera.position.x, _desiredPos.x, 7.5, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, _desiredPos.y, 7.5, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, _desiredPos.z, 7.5, dt);
          controls.target.x = THREE.MathUtils.damp(controls.target.x, _desiredTarget.x, 7.5, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, _desiredTarget.y, 7.5, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, _desiredTarget.z, 7.5, dt);

          const distPos = camera.position.distanceTo(_desiredPos);
          const distTarget = controls.target.distanceTo(_desiredTarget);
          if (distPos < 0.004 && distTarget < 0.004) {
            camera.position.copy(_desiredPos);
            controls.target.copy(_desiredTarget);
            transitionActive = false;
          } else {
            renderDirty = true;
          }
        }

        const changed = controls.update();
        if (changed && !isSoftwareGl) {
          renderDirty = true;
        }
        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (renderDirty && !disposed) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    controls.addEventListener('change', requestRender);

    // Pointer interaction for AR floor hit-testing, placing, selecting, and dragging
    let pointerDownPos = { x: 0, y: 0 };
    let draggingBarId: string | null = null;
    const dragOffset = new THREE.Vector3();

    function updateNdc(event: PointerEvent) {
      const rect = renderer.domElement.getBoundingClientRect();
      _ndc.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      _ndc.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    }

    function intersectFloor(event: PointerEvent): THREE.Vector3 | null {
      updateNdc(event);
      _raycaster.setFromCamera(_ndc, camera);
      const hit = _raycaster.ray.intersectPlane(_floorPlane, _hitPoint);
      if (!hit) return null;
      if (hit.length() > 3.2) return null;
      return hit;
    }

    function pickBarId(event: PointerEvent): string | null {
      updateNdc(event);
      _raycaster.setFromCamera(_ndc, camera);
      const hits = _raycaster.intersectObjects(barsGroup.children, true);
      for (const h of hits) {
        const id = h.object.userData?.barId;
        if (typeof id === 'string') return id;
      }
      return null;
    }

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      pointerDownPos = { x: e.clientX, y: e.clientY };

      if (stateRef.current.mode === 'move') {
        const hitId = pickBarId(e);
        if (hitId) {
          const hitFloor = intersectFloor(e);
          const entry = barObjects.get(hitId);
          if (hitFloor && entry) {
            draggingBarId = hitId;
            controls.enabled = false;
            dragOffset.set(
              entry.obj.group.position.x - hitFloor.x,
              0,
              entry.obj.group.position.z - hitFloor.z,
            );
            stateRef.current.onSelectBar(hitId);
            renderer.domElement.style.cursor = 'grabbing';
          }
        }
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (draggingBarId) {
        const hitFloor = intersectFloor(e);
        const entry = barObjects.get(draggingBarId);
        if (hitFloor && entry) {
          const nx = THREE.MathUtils.clamp(hitFloor.x + dragOffset.x, -2.5, 2.5);
          const nz = THREE.MathUtils.clamp(hitFloor.z + dragOffset.z, -2.5, 2.5);
          entry.obj.group.position.set(nx, entry.obj.group.position.y, nz);
          requestRender();
        }
        return;
      }

      if (stateRef.current.mode === 'place') {
        const hit = intersectFloor(e);
        if (hit) {
          reticle.position.set(hit.x, 0.0025, hit.z);
          reticle.visible = true;
          ghostGroup.position.set(hit.x, 0, hit.z);
          ghostGroup.rotation.y = THREE.MathUtils.degToRad(stateRef.current.nextRotationDeg);
          ghostGroup.visible = true;
          renderer.domElement.style.cursor = 'crosshair';
        } else {
          reticle.visible = false;
          ghostGroup.visible = false;
          renderer.domElement.style.cursor = 'grab';
        }
        requestRender();
      } else {
        const hoveredId = pickBarId(e);
        renderer.domElement.style.cursor = hoveredId ? 'grab' : 'default';
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (draggingBarId) {
        const entry = barObjects.get(draggingBarId);
        if (entry) {
          stateRef.current.onMoveBar(
            draggingBarId,
            Number(entry.obj.group.position.x.toFixed(3)),
            Number(entry.obj.group.position.z.toFixed(3)),
          );
        }
        draggingBarId = null;
        controls.enabled = true;
        renderer.domElement.style.cursor = 'grab';
        return;
      }

      const dx = e.clientX - pointerDownPos.x;
      const dy = e.clientY - pointerDownPos.y;
      // Only treat as a deliberate tap/click (not an orbit drag)
      if (Math.hypot(dx, dy) > 6) return;

      if (stateRef.current.mode === 'place') {
        const hit = intersectFloor(e);
        if (hit) {
          stateRef.current.onPlaceBar(Number(hit.x.toFixed(3)), Number(hit.z.toFixed(3)));
        }
      } else {
        const hitId = pickBarId(e);
        stateRef.current.onSelectBar(hitId);
      }
    };

    const onPointerLeave = () => {
      reticle.visible = false;
      ghostGroup.visible = false;
      requestRender();
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointerleave', onPointerLeave);

    // ResizeObserver for crisp full-viewport fit
    const resizeObserver = new ResizeObserver(() => {
      const w = container.clientWidth || 1;
      const h = container.clientHeight || 1;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    });
    resizeObserver.observe(container);

    // WebXR immersive-ar hit-test controller & session lifecycle
    let activeXrSession: XRSession | null = null;
    let xrHitTestSource: XRHitTestSource | null = null;
    let xrHitTestRequested = false;
    let xrFirstHitTime = 0;
    let xrAutoPlaced = false;
    let xrFloorLocked = false;
    let xrGuidePlaced = false;
    let xrGuideBaseYaw = 0;
    // XRAnchor keeps grid locked to a real-world floor point even when the
    // 'local' reference space drifts (common on higher-end ARCore phones).
    let xrAnchor: XRAnchor | null = null;
    let xrAnchorRequested = false;

    // Plane detection for faster outdoor floor acquisition
    let xrPlaneDetected = false;
    let xrPlaneRetryCount = 0;
    let xrPlaneRetryTimer: number | null = null;

    function lockXrFloorOnce(x: number, y: number, z: number) {
      if (xrFloorLocked) return;
      xrFloorLocked = true;
      planeGrid.position.set(x, y + 0.002, z);
      featurePoints.position.set(x, y + 0.006, z);
      planeGrid.visible = stateRef.current.config.showPlaneGrid;
      featurePoints.visible = stateRef.current.config.showFeaturePoints;
    }

    // Create a WebXR anchor from a real-world pose so the grid stays glued to
    // the floor even if the 'local' reference space drifts.
    function ensureXrAnchor(transform: XRRigidTransform) {
      if (xrAnchor || xrAnchorRequested || !activeXrSession) return;
      xrAnchorRequested = true;
      (activeXrSession as any)
        .requestAnchor(transform)
        .then((anchor: XRAnchor) => {
          xrAnchor = anchor;
          xrAnchorRequested = false;
        })
        .catch(() => {
          xrAnchorRequested = false;
        });
    }

    // Each frame, pull the stabilized anchor pose and apply it to the grid so
    // it never slides as ARCore refines the reference space.
    function updateGridFromAnchor(xrFrame: XRFrame, refSpace: XRReferenceSpace) {
      if (!xrAnchor || !refSpace) return;
      const anchorPose = xrFrame.getPose(xrAnchor.anchorSpace, refSpace);
      if (!anchorPose) return;
      xrFloorLocked = true;
      const ap = anchorPose.transform.position;
      planeGrid.position.set(ap.x, ap.y + 0.002, ap.z);
      featurePoints.position.set(ap.x, ap.y + 0.006, ap.z);
      planeGrid.visible = stateRef.current.config.showPlaneGrid;
      featurePoints.visible = stateRef.current.config.showFeaturePoints;
    }

    // Persist the last locked floor so the next outdoor session can show the
    // grid immediately instead of re-scanning the whole environment.
    const FLOOR_STORAGE_KEY = 'ar_metal_bar_floor_v1';
    interface SavedFloor { x: number; y: number; z: number; yaw: number; ts: number }

    function saveFloorToStorage(x: number, y: number, z: number, yaw: number) {
      try {
        const saved: SavedFloor = { x, y, z, yaw, ts: Date.now() };
        localStorage.setItem(FLOOR_STORAGE_KEY, JSON.stringify(saved));
      } catch { /* localStorage may be blocked */ }
    }

    function loadFloorFromStorage(): SavedFloor | null {
      try {
        const raw = localStorage.getItem(FLOOR_STORAGE_KEY);
        if (!raw) return null;
        const saved = JSON.parse(raw) as SavedFloor;
        if (Date.now() - saved.ts > 30 * 24 * 60 * 60 * 1000) return null;
        return saved;
      } catch { return null; }
    }

    function placeGuideAt(x: number, y: number, z: number) {
      // Immediate fallback if no anchor exists yet; anchor takes over next frame.
      if (!xrAnchor) lockXrFloorOnce(x, y, z);
      xrFloorLocked = true;
      xrGuidePlaced = true;
      const xrCam = renderer.xr.getCamera();
      xrCam.getWorldPosition(_xrCamPos);
      xrGuideBaseYaw = Math.atan2(_xrCamPos.x - x, _xrCamPos.z - z);
      saveFloorToStorage(x, y, z, xrGuideBaseYaw);

      ensureHalfCircle(
        stateRef.current.config.arcRadiusM,
        stateRef.current.config.arcDirection,
        stateRef.current.config.carWidthM,
        stateRef.current.config.wheelbaseM,
        stateRef.current.config.arcFacing,
      );
      if (halfCircleObj) {
        halfCircleObj.group.position.set(x, y, z);
        halfCircleObj.group.rotation.y = xrGuideBaseYaw;
        halfCircleObj.group.visible = stateRef.current.config.showHalfCircle;
      }
      stateRef.current.onXrStatusChange(
        'Guide circle placed — tap floor anytime to move it',
      );
    }

    const xrNav = navigator as Navigator & {
      xr?: {
        isSessionSupported: (mode: string) => Promise<boolean>;
        requestSession: (mode: string, opts?: Record<string, unknown>) => Promise<XRSession>;
      };
    };

    if (xrNav.xr) {
      xrNav.xr
        .isSessionSupported('immersive-ar')
        .then((supported) => onXrSupportChange(supported))
        .catch(() => onXrSupportChange(false));
    } else {
      onXrSupportChange(false);
    }

    /**
     * Computes center position & yaw so the bar's FAR edge touches (farX, farY, farZ)
     * and its NEAR edge extends straight toward the phone camera along the floor.
     */
    function computeBarFromEdgeTowardCamera(farX: number, farY: number, farZ: number) {
      const xrCam = renderer.xr.getCamera();
      xrCam.getWorldPosition(_xrCamPos);
      _xrToCam.set(_xrCamPos.x - farX, 0, _xrCamPos.z - farZ);
      if (_xrToCam.lengthSq() < 0.0001) {
        _xrToCam.set(0, 0, 1);
      } else {
        _xrToCam.normalize();
      }
      const halfLen = stateRef.current.config.dimensions.length * 0.5;
      return {
        cx: farX + _xrToCam.x * halfLen,
        cy: farY,
        cz: farZ + _xrToCam.z * halfLen,
        yawRad: Math.atan2(-_xrToCam.z, _xrToCam.x),
      };
    }

    function placeBarAtReticle() {
      const placement = computeBarFromEdgeTowardCamera(
        reticle.position.x,
        reticle.position.y,
        reticle.position.z,
      );
      stateRef.current.onPlaceBar(
        Number(placement.cx.toFixed(3)),
        Number(placement.cz.toFixed(3)),
        Number(placement.cy.toFixed(3)),
        placement.yawRad,
      );
    }

    const xrController = renderer.xr.getController(0);
    xrController.addEventListener('select', () => {
      if (!activeXrSession || !reticle.visible) return;
      placeGuideAt(reticle.position.x, reticle.position.y, reticle.position.z);
      if (!xrAutoPlaced) {
        xrAutoPlaced = true;
        placeBarAtReticle();
      }
    });
    scene.add(xrController);

    // Real-time tracked image bar (moved directly per XR frame with zero React re-renders)
    let trackedBarObj: MetalBarObject | null = null;
    let imageTrackingActive = false;
    let markerWasLocked = false;
    let activeTrackedBitmap: ImageBitmap | null = null;

    function ensureTrackedBar() {
      const cfg = stateRef.current.config;
      if (trackedBarObj) {
        scene.remove(trackedBarObj.group);
        trackedBarObj.dispose();
        trackedBarObj = null;
      }
      trackedBarObj = buildMetalBarGroup(
        'xr-tracked-bar',
        cfg.alloyId,
        cfg.dimensions,
        cfg.roughness,
        cfg.showContactShadow,
        false,
        textures,
        fastMode,
      );
      trackedBarObj.group.visible = false;
      scene.add(trackedBarObj.group);
    }

    async function toggleXrSession() {
      if (activeXrSession) {
        await activeXrSession.end().catch(() => undefined);
        return;
      }
      if (!xrNav.xr) {
        onCameraError('WebXR is unavailable in this browser. Open on Android Chrome over HTTPS for live floor AR.');
        return;
      }
      try {
        const supported = await xrNav.xr.isSessionSupported('immersive-ar');
        if (!supported) {
          onCameraError('WebXR floor AR requires an ARCore-compatible phone over HTTPS. Use the studio floor simulator here.');
          return;
        }
        onCameraError(null);
        // Release any active getUserMedia stream so WebXR gets exclusive camera access
        const videoEl = videoRef.current;
        if (videoEl && videoEl.srcObject instanceof MediaStream) {
          videoEl.srcObject.getTracks().forEach((t) => t.stop());
          videoEl.srcObject = null;
          await new Promise((r) => window.setTimeout(r, 200));
        }

        // Prepare reference target marker bitmap for WebXR image-tracking
        if (activeTrackedBitmap) {
          activeTrackedBitmap.close?.();
          activeTrackedBitmap = null;
        }
        activeTrackedBitmap = await dataUrlToImageBitmap(stateRef.current.markerSrc);

        let session: XRSession;
        imageTrackingActive = false;
        markerWasLocked = false;

        if (activeTrackedBitmap) {
          try {
            session = await xrNav.xr.requestSession('immersive-ar', {
              requiredFeatures: ['hit-test'],
              optionalFeatures: ['image-tracking', 'plane-detection'],
              trackedImages: [
                {
                  image: activeTrackedBitmap,
                  widthInMeters: Math.max(0.05, stateRef.current.markerWidthCm / 100),
                },
              ],
            });
            const extSession = session as XRSession & {
              enabledFeatures?: Set<string>;
              getTrackedImageScores?: () => Promise<Array<'untrackable' | 'trackable'>>;
            };
            const actuallyEnabled = Boolean(extSession.enabledFeatures?.has?.('image-tracking'));
            if (actuallyEnabled) {
              let trackable = true;
              if (typeof extSession.getTrackedImageScores === 'function') {
                try {
                  const scores = await extSession.getTrackedImageScores();
                  if (scores.length > 0 && scores[0] === 'untrackable') {
                    trackable = false;
                  }
                } catch {
                  // Ignore score query failure
                }
              }
              if (trackable) {
                imageTrackingActive = true;
                stateRef.current.onXrStatusChange(
                  'WebXR image tracking active — point camera at marker or floor',
                );
              } else {
                imageTrackingActive = false;
                stateRef.current.onXrStatusChange(
                  'Marker scored untrackable by ARCore — using floor hit-test (use Live Camera for ArUco)',
                );
              }
            } else {
              imageTrackingActive = false;
              stateRef.current.onXrStatusChange(
                'WebXR image-tracking off in Chrome — using floor hit-test (use Live Camera for ArUco)',
              );
            }
          } catch {
            // Browser rejected trackedImages — fall back cleanly to floor hit-test
            session = await xrNav.xr.requestSession('immersive-ar', {
              requiredFeatures: ['hit-test'],
              optionalFeatures: ['plane-detection'],
            });
            stateRef.current.onXrStatusChange(
              'Using floor hit-test (use Live Camera for ArUco or enable #webxr-incubations)',
            );
          }
        } else {
          session = await xrNav.xr.requestSession('immersive-ar', {
            requiredFeatures: ['hit-test'],
            optionalFeatures: ['plane-detection'],
          });
          stateRef.current.onXrStatusChange(
            'Aim camera at floor, moving slowly — detecting plane...',
          );
        }

        activeXrSession = session;
        xrStartTime = Date.now();
        xrFirstHitTime = 0;
        xrAutoPlaced = false;
        xrFloorLocked = false;
        xrGuidePlaced = false;
        xrAnchor = null;
        xrAnchorRequested = false;
        renderer.xr.enabled = true;
        if (typeof renderer.xr.setFramebufferScaleFactor === 'function') {
          renderer.xr.setFramebufferScaleFactor(0.75);
        }
        renderer.shadowMap.autoUpdate = false;
        renderer.xr.setReferenceSpaceType('local');

        // Restore the previously saved floor position so outdoor users don't
        // have to re-scan the whole environment every session. Real detection
        // overrides this as soon as a floor/marker is locked.
        const savedFloor = loadFloorFromStorage();
        if (savedFloor) {
          lockXrFloorOnce(savedFloor.x, savedFloor.y, savedFloor.z);
          xrFloorLocked = true;
          xrGuideBaseYaw = savedFloor.yaw;
          if (halfCircleObj) {
            halfCircleObj.group.position.set(savedFloor.x, savedFloor.y, savedFloor.z);
            halfCircleObj.group.rotation.y = savedFloor.yaw;
            halfCircleObj.group.visible = stateRef.current.config.showHalfCircle;
          }
          stateRef.current.onXrStatusChange(
            'Previous floor restored — aim camera to refine',
          );
        }

        setCameraBgMode(true);
        planeGrid.visible = false; // locked ONCE to real floor on first WebXR hit/marker pose
        featurePoints.visible = false;
        if (halfCircleObj) halfCircleObj.group.visible = false;
        ghostGroup.visible = false;
        reticle.visible = false;
        ensureTrackedBar();
        syncBars();
        onXrActiveChange(true);

        // Plane detection: listen for detected planes (horizontal floor) so
        // outdoor sessions lock instantly without waiting for a manual tap.
        session.addEventListener('planeschange', (event: any) => {
          for (const plane of event.added) {
            if (plane.planeOrientation === 'horizontal') {
              const center = plane.polygon
                ? plane.polygon.reduce(
                    (acc: DOMPointReadOnly, p: DOMPointReadOnly) =>
                      new DOMPointReadOnly(acc.x + p.x, acc.y + p.y, acc.z + p.z),
                    new DOMPointReadOnly(0, 0, 0),
                  )
                : null;
              if (center) {
                const cx = center.x / plane.polygon.length;
                const cy = center.y / plane.polygon.length;
                const cz = center.z / plane.polygon.length;
                if (!xrPlaneDetected && !xrFloorLocked) {
                  xrPlaneDetected = true;
                  xrFloorLocked = true;
                  lockXrFloorOnce(cx, cy, cz);
                  xrGuideBaseYaw = 0;
                  if (halfCircleObj) {
                    halfCircleObj.group.position.set(cx, cy, cz);
                    halfCircleObj.group.rotation.y = 0;
                    halfCircleObj.group.visible = stateRef.current.config.showHalfCircle;
                  }
                  saveFloorToStorage(cx, cy, cz, xrGuideBaseYaw);
                  stateRef.current.onXrStatusChange(
                    'Floor plane detected — grid locked (tap to adjust)',
                  );
                }
              }
            }
          }
        });

        // Continuous hit-test retry: if no floor found yet, keep requesting
        // hit-test sources so WebXR keeps scanning until a surface locks.
        function retryHitTest() {
          if (xrFloorLocked || !activeXrSession) return;
          xrPlaneRetryCount++;
          if (xrPlaneRetryCount > 120) return; // stop after ~2 minutes
          activeXrSession
            .requestReferenceSpace('viewer')
            .then((viewerSpace) => activeXrSession?.requestHitTestSource?.({ space: viewerSpace }))
            .then((source) => {
              if (source) {
                xrHitTestSource = source;
                xrHitTestRequested = true;
              }
            })
            .catch(() => undefined);
          xrPlaneRetryTimer = window.setTimeout(retryHitTest, 1000);
        }
        if (!xrFloorLocked) {
          xrPlaneRetryTimer = window.setTimeout(retryHitTest, 1000);
        }

        session.addEventListener('end', () => {
          activeXrSession = null;
          xrStartTime = 0;
          xrFirstHitTime = 0;
          xrAutoPlaced = false;
          xrFloorLocked = false;
          xrGuidePlaced = false;
          xrPlaneDetected = false;
          xrPlaneRetryCount = 0;
          if (xrPlaneRetryTimer) {
            window.clearTimeout(xrPlaneRetryTimer);
            xrPlaneRetryTimer = null;
          }
          xrAnchor = null;
          xrAnchorRequested = false;
          imageTrackingActive = false;
          markerWasLocked = false;
          xrHitTestSource = null;
          xrHitTestRequested = false;
          if (trackedBarObj) {
            trackedBarObj.group.visible = false;
          }
          if (activeTrackedBitmap) {
            activeTrackedBitmap.close?.();
            activeTrackedBitmap = null;
          }
          renderer.setAnimationLoop(null);
          renderer.xr.enabled = false;
          renderer.shadowMap.autoUpdate = !fastMode;
          if (halfCircleObj) {
            halfCircleObj.group.position.set(0, 0, 0);
            halfCircleObj.group.rotation.y = 0;
          }
          onXrActiveChange(false);
          stateRef.current.onXrStatusChange(null);
          setCameraBgMode(stateRef.current.cameraEnabled);
          syncVisualFlags();
          syncBars();
          requestRender();
        });

        await renderer.xr.setSession(session);
        renderer.setAnimationLoop((time, xrFrame) => {
          if (xrFrame && activeXrSession) {
            const refSpace = renderer.xr.getReferenceSpace();
            let markerLockedThisFrame = false;

            // 1. WebXR Image Tracking (when supported & enabled by phone Chrome)
            if (imageTrackingActive && refSpace) {
              const imgFrame = xrFrame as XRFrame & {
                getImageTrackingResults?: () => Array<{
                  index: number;
                  trackingState: 'tracked' | 'emulated';
                  imageSpace: XRSpace;
                }>;
              };
              const results = imgFrame.getImageTrackingResults?.();
              if (results && results.length > 0) {
                const match = results.find((r) => r.trackingState === 'tracked') ?? results[0];
                if (match && match.trackingState === 'tracked') {
                  const pose = xrFrame.getPose(match.imageSpace, refSpace);
                  if (pose && trackedBarObj) {
                    markerLockedThisFrame = true;
                    const p = pose.transform.position;
                    const aligned = computeBarFromEdgeTowardCamera(p.x, p.y, p.z);
                    trackedBarObj.group.visible = true;
                    trackedBarObj.group.position.set(aligned.cx, aligned.cy, aligned.cz);
                    trackedBarObj.group.rotation.y = aligned.yawRad;
                    // Anchor grid to marker pose via WebXR anchor so it never
                    // slides when the local reference space drifts.
                    ensureXrAnchor(pose.transform);
                    updateGridFromAnchor(xrFrame, refSpace);
                    saveFloorToStorage(p.x, p.y, p.z, xrGuideBaseYaw);
                    reticle.visible = false;
                    ghostGroup.visible = false;
                    if (!markerWasLocked) {
                      markerWasLocked = true;
                      stateRef.current.onXrStatusChange(
                        `Marker locked — ${stateRef.current.config.dimensions.length.toFixed(2)} m bar aligned toward camera`,
                      );
                    }
                  }
                }
              }
            }

            // 2. Fallback / companion Floor Hit-Test
            if (!markerLockedThisFrame) {
              if (!xrHitTestRequested) {
                activeXrSession
                  .requestReferenceSpace('viewer')
                  .then((viewerSpace) => activeXrSession?.requestHitTestSource?.({ space: viewerSpace }))
                  .then((source) => {
                    if (source) xrHitTestSource = source;
                  })
                  .catch(() => undefined);
                xrHitTestRequested = true;
              }
              if (xrHitTestSource && refSpace) {
                const hits = xrFrame.getHitTestResults(xrHitTestSource);
                if (hits.length > 0) {
                  const pose = hits[0].getPose(refSpace);
                  if (pose) {
                    reticle.visible = true;
                    reticle.position.set(
                      pose.transform.position.x,
                      pose.transform.position.y,
                      pose.transform.position.z,
                    );

                    // Anchor grid to floor hit via WebXR anchor so it never
                    // slides when the local reference space drifts.
                    ensureXrAnchor(pose.transform);
                    updateGridFromAnchor(xrFrame, refSpace);
                    saveFloorToStorage(
                      pose.transform.position.x,
                      pose.transform.position.y,
                      pose.transform.position.z,
                      xrGuideBaseYaw,
                    );
                    if (xrPlaneRetryTimer) {
                      window.clearTimeout(xrPlaneRetryTimer);
                      xrPlaneRetryTimer = null;
                    }

                    const preview = computeBarFromEdgeTowardCamera(
                      reticle.position.x,
                      reticle.position.y,
                      reticle.position.z,
                    );
                    ghostGroup.visible = !xrGuidePlaced;
                    ghostGroup.position.set(preview.cx, preview.cy, preview.cz);
                    ghostGroup.rotation.y = preview.yawRad;

                    if (!xrGuidePlaced && xrFirstHitTime === 0) {
                      xrFirstHitTime = time;
                      stateRef.current.onXrStatusChange(
                        'Floor locked — tap screen to place the guide circle & path',
                      );
                    }
                  }
                } else {
                  reticle.visible = false;
                  ghostGroup.visible = false;
                  xrFirstHitTime = 0;
                }
              }
            }
          }
          renderer.render(scene, camera);
        });
      } catch {
        onCameraError('Could not start WebXR AR session. Check camera permissions or use the simulator.');
        onXrActiveChange(false);
        stateRef.current.onXrStatusChange(null);
      }
    }

    sceneControlsRef.current = {
      syncBars,
      syncVisualFlags,
      syncGhost: () => {
        rebuildGhost();
        if (liveCamActive) ensureLiveArucoBar();
        requestRender();
      },
      triggerCameraPreset,
      setCameraBgMode,
      setLiveArucoPose,
      toggleXrSession,
      setCarPathParams: (p) => { carRef.current?.setPathParams(p); },
      setCarProgress: (p) => { carRef.current?.setProgress(p); carProgressRef.current = p; },
      setCarSpeed: (mps) => { carRef.current?.setSpeed(mps); carSpeedRef.current = mps; },
      toggleCarAnimation: () => { carRef.current?.toggleAnimation(); carPlayingRef.current = carRef.current?.isAnimating() ?? false; },
      isCarAnimating: () => carRef.current?.isAnimating() ?? false,
    };

    // Initial sync & warm-up
    syncBars();
    syncVisualFlags();
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }
    requestRender();

    return () => {
      disposed = true;
      if (activeXrSession) {
        activeXrSession.end().catch(() => undefined);
        activeXrSession = null;
      }
      renderer.setAnimationLoop(null);
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointerleave', onPointerLeave);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);

      barObjects.forEach((entry) => entry.obj.dispose());
      barObjects.clear();
      if (carRef.current) {
        scene.remove(carRef.current.group);
        carRef.current.dispose();
        carRef.current = null;
      }
      if (trackedBarObj) {
        scene.remove(trackedBarObj.group);
        trackedBarObj.dispose();
        trackedBarObj = null;
      }
      if (liveArucoBarObj) {
        scene.remove(liveArucoBarObj.group);
        liveArucoBarObj.dispose();
        liveArucoBarObj = null;
      }
      if (activeTrackedBitmap) {
        activeTrackedBitmap.close?.();
        activeTrackedBitmap = null;
      }
      if (ghostMesh) {
        ghostMesh.geometry.dispose();
        (ghostMesh.material as THREE.Material).dispose();
      }
      if (ghostEdge) {
        ghostEdge.geometry.dispose();
        (ghostEdge.material as THREE.Material).dispose();
      }
      floorGeo.dispose();
      floorMat.dispose();
      shadowFloorMat.dispose();
      const gridMat = planeGrid.material as THREE.MeshBasicMaterial;
      gridMat.map?.dispose();
      gridMat.dispose();
      planeGrid.geometry.dispose();
      if (halfCircleObj) {
        scene.remove(halfCircleObj.group);
        halfCircleObj.dispose();
        halfCircleObj = null;
      }
      ptsGeo.dispose();
      ptsMat.dispose();
      reticleGeo.dispose();
      reticleMat.dispose();
      envTarget.dispose();
      textures.dispose();
      controls.dispose();
      renderer.dispose();
      sceneControlsRef.current = null;
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Sync placed bars & selection outline when React state changes
  useEffect(() => {
    sceneControlsRef.current?.syncBars();
  }, [bars, selectedBarId, config.showContactShadow, mode]);

  // Sync grid / feature points / parking path / mode visibility flags
  useEffect(() => {
    sceneControlsRef.current?.syncVisualFlags();
  }, [
    config.showPlaneGrid,
    config.showFeaturePoints,
    config.showHalfCircle,
    config.arcRadiusM,
    config.arcDirection,
    config.arcFacing,
    config.carWidthM,
    config.wheelbaseM,
    mode,
  ]);

  // Sync ghost preview shape/color/rotation
  useEffect(() => {
    sceneControlsRef.current?.syncGhost();
  }, [config.dimensions.length, config.dimensions.width, config.dimensions.height, config.alloyId, nextRotationDeg]);

  // Smooth camera preset triggers
  useEffect(() => {
    if (cameraPresetNonce === 0) return;
    sceneControlsRef.current?.triggerCameraPreset(cameraPreset);
  }, [cameraPreset, cameraPresetNonce]);

  // Toggle WebXR immersive-ar session when user clicks Enter AR / Exit AR
  useEffect(() => {
    if (xrToggleNonce === 0) return;
    void sceneControlsRef.current?.toggleXrSession();
  }, [xrToggleNonce]);

  // Sync car animation props from React state to refs
  useEffect(() => {
    carSpeedRef.current = carSpeed;
    if (carRef.current) {
      carRef.current.setSpeed(carSpeed);
      const isAnim = carRef.current.isAnimating();
      if (carPlaying && !isAnim) {
        carRef.current.toggleAnimation();
      } else if (!carPlaying && isAnim) {
        carRef.current.toggleAnimation();
      }
      carPlayingRef.current = carPlaying;
    }
  }, [carPlaying, carSpeed]);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#181b20]">
      {/* Live camera passthrough behind transparent WebGL canvas when enabled */}
      <video
        ref={videoRef}
        playsInline
        muted
        autoPlay
        className={`absolute inset-0 z-0 h-full w-full object-cover transition-opacity duration-200 ${
          cameraEnabled ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      />

      {/* Dedicated Three.js mount container (explicitly above video) */}
      <div ref={mountRef} className="absolute inset-0 z-10 h-full w-full" />

      {/* 2D ArUco marker outline overlay above video/WebGL when Live Camera is active */}
      <canvas
        ref={overlayCanvasRef}
        className={`pointer-events-none absolute inset-0 z-[15] h-full w-full ${
          cameraEnabled ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {contextLost && (
        <div className="pointer-events-auto absolute inset-0 z-20 flex items-center justify-center bg-[#181b20]/95 p-6 text-center">
          <div className="max-w-sm border border-white/10 bg-[#1f232a] p-6">
            <h2 className="text-base font-semibold text-zinc-100">3D viewport paused</h2>
            <p className="mt-2 text-sm text-zinc-400">
              WebGL context was interrupted. Reload the page to restore the AR floor simulator.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
