import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Download, RotateCcw } from 'lucide-react';
import {
  buildHalfCircleGuide,
  type HalfCircleGuideObject,
} from '../scene/halfCircleGuide';
import { buildMetalBarGroup, type MetalBarObject } from '../scene/metalBarGeometry';
import {
  createFloorGridMesh,
  createProceduralTextures,
  type ProceduralTextureSet,
} from '../scene/textures';
import type { BarConfig } from '../types/ar';

interface PhotoArPreviewProps {
  imageSrc: string;
  config: BarConfig;
  yawOffsetDeg: number;
  onYawOffsetChange: (deg: number) => void;
}

/**
 * Calibrated perspective constants matched to the 480x640 vertical photo:
 * - Red fire extinguisher floor contact sits at normalized image coords (0.562, 0.391)
 * - 62° vertical FOV, camera height 1.28 m, pitch downward 38.4°
 * - Distance from camera to extinguisher base ≈ 2.14 m (matches ~32 cm cylinder body)
 */
const PHOTO_ASPECT = 480 / 640;
const CAM_FOV_DEG = 62;
const CAM_HEIGHT_M = 1.28;
const CAM_PITCH_RAD = THREE.MathUtils.degToRad(-38.4);
const DEFAULT_ANCHOR_U = 0.562;
const DEFAULT_ANCHOR_V = 0.391;

const _raycaster = new THREE.Raycaster();
const _ndc = new THREE.Vector2();
const _floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const _hitPt = new THREE.Vector3();

function projectUvToFloor(
  u: number,
  v: number,
  camera: THREE.PerspectiveCamera,
  target: THREE.Vector3,
): THREE.Vector3 | null {
  _ndc.set(u * 2 - 1, -(v * 2 - 1));
  _raycaster.setFromCamera(_ndc, camera);
  return _raycaster.ray.intersectPlane(_floorPlane, target);
}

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

export function PhotoArPreview({
  imageSrc,
  config,
  yawOffsetDeg,
  onYawOffsetChange,
}: PhotoArPreviewProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const canvasMountRef = useRef<HTMLDivElement | null>(null);

  // Normalized extinguisher base point on the photo (user can click to nudge if needed)
  const [anchorUv, setAnchorUv] = useState<{ u: number; v: number }>({
    u: DEFAULT_ANCHOR_U,
    v: DEFAULT_ANCHOR_V,
  });
  const [showMeasureGuide, setShowMeasureGuide] = useState(true);
  const [endLabels, setEndLabels] = useState<{
    far: { x: number; y: number };
    near: { x: number; y: number };
  } | null>(null);
  const [imgLoaded, setImgLoaded] = useState(false);

  const stateRef = useRef({
    config,
    anchorUv,
    yawOffsetDeg,
  });
  stateRef.current = { config, anchorUv, yawOffsetDeg };

  const sceneApiRef = useRef<{
    syncBar: () => void;
    exportComposite: () => void;
  } | null>(null);

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const isSoftwareGl = detectSoftwareGl();
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: true,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.96;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(0x000000, 0);
    renderer.setClearAlpha(0);
    renderer.shadowMap.enabled = false;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.background = 'transparent';
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    // Studio HDRI reflections dimmed slightly to match indoor kitchen ambient lighting
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.06);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmrem.dispose();

    const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const textures: ProceduralTextureSet = createProceduralTextures(maxAniso);

    // Calibrated portrait camera matching the real photo's floor perspective
    const camera = new THREE.PerspectiveCamera(CAM_FOV_DEG, PHOTO_ASPECT, 0.05, 45);
    camera.position.set(0, CAM_HEIGHT_M, 0);
    camera.rotation.order = 'YXZ';
    camera.rotation.set(CAM_PITCH_RAD, 0, 0);
    camera.updateMatrixWorld(true);

    // Indoor lighting matched to the photo: neutral ceiling key, warm brown floor bounce, subtle red extinguisher tint
    const hemi = new THREE.HemisphereLight(0xeef2f6, 0x4b2f26, 0.85);
    scene.add(hemi);

    const ceilingKey = new THREE.DirectionalLight(0xf6f3ee, 1.55);
    ceilingKey.position.set(0.9, 2.8, -1.2);
    scene.add(ceilingKey);

    const extinguisherBounce = new THREE.PointLight(0xff4238, 1.15, 1.4, 2);
    scene.add(extinguisherBounce);

    const floorFill = new THREE.DirectionalLight(0x8e6958, 0.45);
    floorFill.position.set(-1.2, 0.5, 0.4);
    scene.add(floorFill);

    // Crisp amber floor grid anchored to the extinguisher floor plane
    const floorGrid = createFloorGridMesh(10.0);
    floorGrid.visible = stateRef.current.config.showPlaneGrid;
    scene.add(floorGrid);

    // 5.3 m radius reverse-parking path lines anchored at extinguisher base facing camera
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
      if (halfCircleObj) {
        scene.remove(halfCircleObj.group);
        halfCircleObj.dispose();
      }
      halfCircleObj = buildHalfCircleGuide(radiusM, direction, carWidthM, 90, wheelbaseM, facing);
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

    // Soft glossy reflection plane under the bar matching the shiny brown floor
    const barHolder = new THREE.Group();
    scene.add(barHolder);
    let currentBar: MetalBarObject | null = null;

    function projectWorldToPct(pt: THREE.Vector3): { x: number; y: number } {
      const p = pt.clone().project(camera);
      return {
        x: (p.x * 0.5 + 0.5) * 100,
        y: (-p.y * 0.5 + 0.5) * 100,
      };
    }

    function syncBar() {
      const { config: cfg, anchorUv: uv, yawOffsetDeg: yawDeg } = stateRef.current;

      if (currentBar) {
        barHolder.remove(currentBar.group);
        currentBar.dispose();
        currentBar = null;
      }

      // Compute 3D point on floor where the red extinguisher base touches
      const farPt = projectUvToFloor(uv.u, uv.v, camera, _hitPt);
      if (!farPt) return;

      // Place subtle red bounce light right at the extinguisher cylinder body just behind the far edge
      extinguisherBounce.position.set(farPt.x, 0.19, farPt.z - 0.08);

      // Build the metal bar with bottom-center at local (0, 0, 0) and length along local X
      const barObj = buildMetalBarGroup(
        'photo-bar',
        cfg.alloyId,
        cfg.dimensions,
        cfg.roughness,
        cfg.showContactShadow,
        false,
        textures,
        isSoftwareGl,
      );

      // Direction along the floor pointing FROM the extinguisher TOWARD the camera (0, 0, 0)
      const toCam = new THREE.Vector3(-farPt.x, 0, -farPt.z).normalize();
      const baseAngle = Math.atan2(toCam.x, toCam.z); // angle in XZ where +Z points toward camera
      const finalAngle = baseAngle + THREE.MathUtils.degToRad(yawDeg);
      const dir = new THREE.Vector3(Math.sin(finalAngle), 0, Math.cos(finalAngle));

      const halfLen = cfg.dimensions.length * 0.5;
      // Place center halfway along dir so the FAR EDGE literally touches the extinguisher base
      const center = new THREE.Vector3().copy(farPt).addScaledVector(dir, halfLen);
      const nearPt = new THREE.Vector3().copy(farPt).addScaledVector(dir, cfg.dimensions.length);

      barObj.group.position.set(center.x, 0, center.z);
      // Local bar length runs along +X, so rotate so local +X aligns with `dir`
      barObj.group.rotation.y = Math.atan2(-dir.z, dir.x);

      floorGrid.position.set(farPt.x, 0.002, farPt.z);
      floorGrid.visible = cfg.showPlaneGrid;

      ensureHalfCircle(
        cfg.arcRadiusM,
        cfg.arcDirection,
        cfg.carWidthM,
        cfg.wheelbaseM,
        cfg.arcFacing,
      );
      if (halfCircleObj) {
        halfCircleObj.group.position.set(farPt.x, 0, farPt.z);
        halfCircleObj.group.rotation.y = Math.atan2(dir.x, dir.z);
        halfCircleObj.group.visible = cfg.showHalfCircle;
      }

      barHolder.add(barObj.group);
      currentBar = barObj;

      // Update faint contact shadow opacity slightly stronger on the dark brown floor
      renderer.render(scene, camera);

      setEndLabels({
        far: projectWorldToPct(farPt),
        near: projectWorldToPct(nearPt),
      });
    }

    function exportComposite() {
      const img = imgRef.current;
      if (!img || !img.complete) return;
      renderer.render(scene, camera);

      const outW = img.naturalWidth || 480;
      const outH = img.naturalHeight || 640;
      const outCanvas = document.createElement('canvas');
      outCanvas.width = outW;
      outCanvas.height = outH;
      const ctx = outCanvas.getContext('2d');
      if (!ctx) return;

      ctx.drawImage(img, 0, 0, outW, outH);
      ctx.drawImage(renderer.domElement, 0, 0, outW, outH);

      const url = outCanvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = url;
      a.download = `metal-bar-${stateRef.current.config.dimensions.length.toFixed(2)}m-extinguisher.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }

    const resizeObserver = new ResizeObserver(() => {
      const w = mount.clientWidth || 1;
      const h = mount.clientHeight || 1;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      syncBar();
    });
    resizeObserver.observe(mount);

    sceneApiRef.current = { syncBar, exportComposite };
    syncBar();

    return () => {
      resizeObserver.disconnect();
      if (currentBar) {
        barHolder.remove(currentBar.group);
        currentBar.dispose();
      }
      const gridMat = floorGrid.material as THREE.MeshBasicMaterial;
      gridMat.map?.dispose();
      gridMat.dispose();
      floorGrid.geometry.dispose();
      if (halfCircleObj) {
        scene.remove(halfCircleObj.group);
        halfCircleObj.dispose();
        halfCircleObj = null;
      }
      envTarget.dispose();
      textures.dispose();
      renderer.dispose();
      sceneApiRef.current = null;
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
    };
  }, []);

  useEffect(() => {
    sceneApiRef.current?.syncBar();
  }, [
    config.alloyId,
    config.dimensions.length,
    config.dimensions.width,
    config.dimensions.height,
    config.roughness,
    config.showContactShadow,
    config.showPlaneGrid,
    config.showHalfCircle,
    config.arcRadiusM,
    config.arcDirection,
    config.arcFacing,
    config.carWidthM,
    config.wheelbaseM,
    anchorUv,
    yawOffsetDeg,
    imgLoaded,
  ]);

  // Allow clicking anywhere on the floor to reposition the far end touching point
  const handleStageClick = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const u = THREE.MathUtils.clamp((e.clientX - rect.left) / rect.width, 0.08, 0.92);
    const v = THREE.MathUtils.clamp((e.clientY - rect.top) / rect.height, 0.22, 0.72);
    setAnchorUv({ u, v });
  }, []);

  const handleResetAnchor = useCallback(() => {
    setAnchorUv({ u: DEFAULT_ANCHOR_U, v: DEFAULT_ANCHOR_V });
    onYawOffsetChange(0);
  }, [onYawOffsetChange]);

  return (
    <div className="relative flex h-full w-full items-center justify-center bg-[#121418] px-4 pt-20 pb-48">
      <div className="flex h-full max-h-full items-center justify-center gap-6">
        {/* Exact 3:4 photo frame matching natural 480x640 aspect ratio */}
        <div
          ref={stageRef}
          onClick={handleStageClick}
          title="Click floor to adjust the extinguisher contact point"
          className="relative h-full max-h-[calc(100vh-270px)] cursor-crosshair overflow-hidden rounded-md border border-white/15 bg-black shadow-2xl"
          style={{ aspectRatio: `${PHOTO_ASPECT}` }}
        >
          <img
            ref={imgRef}
            src={imageSrc}
            alt="Indoor floor with red fire extinguisher"
            onLoad={() => setImgLoaded(true)}
            className="absolute inset-0 z-0 h-full w-full select-none object-cover"
            draggable={false}
          />

          {/* Three.js transparent 3D metal bar layer */}
          <div ref={canvasMountRef} className="pointer-events-none absolute inset-0 z-10" />

          {/* Optional clean end-point dimension labels */}
          {showMeasureGuide && endLabels && (
            <div className="pointer-events-none absolute inset-0 z-20 text-[11px] font-medium">
              <div
                className="absolute -translate-x-1/2 -translate-y-6 rounded bg-[#14171c]/90 px-1.5 py-0.5 text-amber-300 border border-amber-500/40 whitespace-nowrap"
                style={{ left: `${endLabels.far.x}%`, top: `${endLabels.far.y}%` }}
              >
                Extinguisher edge
              </div>
              <div
                className="absolute -translate-x-1/2 translate-y-2 rounded bg-[#14171c]/90 px-1.5 py-0.5 text-zinc-100 border border-white/20 whitespace-nowrap tabular-nums"
                style={{ left: `${endLabels.near.x}%`, top: `${endLabels.near.y}%` }}
              >
                {config.dimensions.length.toFixed(2)} m · Camera edge
              </div>
            </div>
          )}
        </div>

        {/* Minimal side adjustment rail (desktop) */}
        <div className="hidden lg:flex w-56 flex-col gap-4 border border-white/10 bg-[#14171c]/95 p-4 rounded-md text-xs">
          <div>
            <h2 className="font-semibold text-white">Photo Fit Controls</h2>
            <p className="mt-1 text-zinc-400 leading-relaxed">
              Far edge touches the red extinguisher base. Near edge runs toward the camera.
            </p>
          </div>

          <label className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between tabular-nums">
              <span className="text-zinc-400">Aim angle</span>
              <span className="font-mono text-zinc-200">{yawOffsetDeg > 0 ? `+${yawOffsetDeg}°` : `${yawOffsetDeg}°`}</span>
            </div>
            <input
              type="range"
              min={-35}
              max={35}
              step={1}
              value={yawOffsetDeg}
              onChange={(e) => onYawOffsetChange(Number(e.target.value))}
              className="studio-slider"
            />
          </label>

          <button
            type="button"
            onClick={() => setShowMeasureGuide((v) => !v)}
            className={`flex h-9 items-center justify-center rounded border px-3 font-medium transition-colors ${
              showMeasureGuide
                ? 'border-amber-500/70 bg-amber-500/15 text-amber-300'
                : 'border-white/10 bg-white/[0.03] text-zinc-300 hover:text-white'
            }`}
          >
            {showMeasureGuide ? 'Hide Edge Labels' : 'Show Edge Labels'}
          </button>

          <button
            type="button"
            onClick={handleResetAnchor}
            className="flex h-9 items-center justify-center gap-1.5 rounded border border-white/10 bg-white/[0.03] px-3 font-medium text-zinc-200 transition-colors hover:bg-white/[0.08]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Snap to Extinguisher</span>
          </button>

          <button
            type="button"
            onClick={() => sceneApiRef.current?.exportComposite()}
            className="flex h-9 items-center justify-center gap-1.5 rounded bg-amber-500 px-3 font-semibold text-zinc-950 transition-colors hover:bg-amber-400"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Save Photo PNG</span>
          </button>
        </div>
      </div>
    </div>
  );
}
