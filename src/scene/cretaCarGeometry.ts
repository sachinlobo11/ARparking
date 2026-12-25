import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export interface CretaCarObject {
  group: THREE.Group;
  dispose: () => void;
  setPathParams: (p: PathParams) => void;
  setProgress: (p: number) => void;
  getProgress: () => number;
  setSpeed: (mps: number) => void;
  toggleAnimation: () => void;
  isAnimating: () => boolean;
}

export interface PathParams {
  cx: number;
  sign: number;
  zDir: number;
  radius: number;
  sweepRad: number;
}

/**
 * Realistic Hyundai Creta GLB model loaded from /assets/models/creta.glb.
 * Falls back to a simple box if the GLB fails to load (offline/dev).
 */
export function buildCretaCar(
  carWidthM: number,
  wheelbaseM: number,
  fastMode: boolean,
): CretaCarObject {
  const scale = carWidthM / 1.79;
  const length = 4.305 * scale;
  const width = 1.79 * scale;
  const height = 1.63 * scale;
  const wheelRadius = 0.335 * scale;

  const group = new THREE.Group();
  group.name = 'creta-car-glb';
  const disposables: Array<{ dispose: () => void }> = [];

  // Fallback box (used until GLB loads, or if GLB is missing)
  const fallbackGeo = new THREE.BoxGeometry(length * 0.9, height * 0.9, width * 0.9);
  fallbackGeo.translate(0, height * 0.45, 0);
  const fallbackMat = new THREE.MeshStandardMaterial({ color: 0xe3e3e3, metalness: 0.35, roughness: 0.45, envMapIntensity: 1.0 });
  const fallbackMesh = new THREE.Mesh(fallbackGeo, fallbackMat);
  fallbackMesh.castShadow = true;
  fallbackMesh.receiveShadow = true;
  group.add(fallbackMesh);
  disposables.push({ dispose: () => { fallbackGeo.dispose(); fallbackMat.dispose(); } });

  const loader = new GLTFLoader();
  let glbGroup: THREE.Group | null = null;
  let glbDisposables: Array<{ dispose: () => void }> = [];
  let loaded = false;

  loader.load(
    '/assets/models/creta.glb',
    (gltf) => {
      glbGroup = gltf.scene.clone();

      // Normalize scale: Creta ~1.79m wide → scale to carWidthM
      const modelBox = new THREE.Box3().setFromObject(glbGroup);
      const modelSize = new THREE.Vector3();
      modelBox.getSize(modelSize);
      const scaleFactor = width / Math.max(modelSize.x, modelSize.y, modelSize.z);
      glbGroup.scale.setScalar(scaleFactor);

      // Recompute box after scaling, then center & lift so wheels sit on y=0
      modelBox.setFromObject(glbGroup);
      modelBox.getCenter(glbGroup.position).negate();
      glbGroup.position.y = wheelRadius;

      glbGroup.castShadow = true;
      glbGroup.receiveShadow = true;
      glbGroup.traverse((child: THREE.Object3D) => {
        const mesh = child as THREE.Mesh;
        if (mesh.isMesh) {
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          if (!fastMode && mesh.material) {
            const mat = mesh.material as THREE.MeshStandardMaterial;
            mat.envMapIntensity = 1.1;
            mat.roughness = Math.min(mat.roughness ?? 0.4, 0.4);
          }
          // Collect geometries/materials for disposal
          if (mesh.geometry) {
            glbDisposables.push({ dispose: () => mesh.geometry!.dispose() });
          }
          if (mesh.material) {
            const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            for (const m of mats) {
              glbDisposables.push({ dispose: () => m.dispose() });
            }
          }
        }
      });

      group.add(glbGroup);
      loaded = true;
      fallbackMesh.visible = false;
    },
    undefined,
    (err) => {
      console.warn('Creta GLB failed to load, using fallback box:', err);
    },
  );

  // Animation state
  let progress = 0;
  let speed = 1.0;
  let playing = false;
  let pathParams: PathParams | null = null;
  let wheelAngle = 0;

  const setPathParams = (p: PathParams) => {
    pathParams = p;
  };

  const setProgress = (p: number) => {
    progress = p;
    updateCarTransform();
  };

  const getProgress = () => progress;

  const setSpeed = (mps: number) => { speed = mps; };

  const toggleAnimation = () => { playing = !playing; };

  const isAnimating = () => playing;

  const wheelCircumference = 2 * Math.PI * wheelRadius;

  const updateCarTransform = () => {
    if (!pathParams || !group) return;
    const { cx, sign, zDir, radius, sweepRad } = pathParams;
    const theta = progress * sweepRad;

    const x = cx - sign * radius * Math.cos(theta);
    const z = zDir * radius * Math.sin(theta);

    const fx = sign * Math.sin(theta);
    const fz = zDir * Math.cos(theta);
    const rotY = Math.atan2(fz, fx);

    group.position.set(x, wheelRadius + 0.01, z);
    group.rotation.y = rotY;

    const dist = progress * sweepRad * radius;
    wheelAngle = (dist / wheelCircumference) * 2 * Math.PI;
  };

  return {
    group,
    dispose: () => {
      for (const d of disposables) d.dispose();
      for (const d of glbDisposables) d.dispose();
      group.clear();
    },
    setPathParams,
    setProgress,
    getProgress,
    setSpeed,
    toggleAnimation,
    isAnimating,
  };
}
