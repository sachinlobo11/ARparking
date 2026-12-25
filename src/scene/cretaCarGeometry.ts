import * as THREE from 'three';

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

const CAR_LENGTH = 4.305;
const CAR_WIDTH = 1.79;
const CAR_HEIGHT = 1.63;
const WHEELBASE = 2.61;
const WHEEL_RADIUS = 0.335;
const WHEEL_WIDTH = 0.24;

const BODY_COLOR = 0xe3e3e3;
const ROOF_COLOR = 0x2a2a2a;
const GRILLE_COLOR = 0x1a1a1a;
const LIGHT_AMBER = 0xffd54f;
const LIGHT_WHITE = 0xffffff;
const LIGHT_RED = 0xef4444;
const TIRE_COLOR = 0x111111;
const RIM_COLOR = 0x9aa0a6;
const WINDOW_COLOR = 0x0f172a;
const CLADDING_COLOR = 0x1e1e1e;

export function buildCretaCar(carWidthM: number, wheelbaseM: number, fastMode: boolean): CretaCarObject {
  const scale = carWidthM / CAR_WIDTH;
  const length = CAR_LENGTH * scale;
  const width = CAR_WIDTH * scale;
  const height = CAR_HEIGHT * scale;
  const wheelbase = wheelbaseM * scale;
  const wheelRadius = WHEEL_RADIUS * scale;
  const wheelWidth = WHEEL_WIDTH * scale;

  const group = new THREE.Group();
  group.name = 'creta-car';
  const disposables: Array<{ dispose: () => void }> = [];

  const bodyMat = fastMode
    ? new THREE.MeshStandardMaterial({ color: BODY_COLOR, metalness: 0.35, roughness: 0.45, envMapIntensity: 1.0 })
    : new THREE.MeshPhysicalMaterial({ color: BODY_COLOR, metalness: 0.55, roughness: 0.28, clearcoat: 0.35, clearcoatRoughness: 0.22, envMapIntensity: 1.1 });
  const roofMat = fastMode
    ? new THREE.MeshStandardMaterial({ color: ROOF_COLOR, metalness: 0.4, roughness: 0.5, envMapIntensity: 1.0 })
    : new THREE.MeshPhysicalMaterial({ color: ROOF_COLOR, metalness: 0.6, roughness: 0.2, clearcoat: 0.4, clearcoatRoughness: 0.15, envMapIntensity: 1.1 });
  const glassMat = new THREE.MeshStandardMaterial({ color: WINDOW_COLOR, transparent: true, opacity: 0.22, metalness: 0.05, roughness: 0.08, envMapIntensity: 0.5 });
  const grilleMat = new THREE.MeshStandardMaterial({ color: GRILLE_COLOR, metalness: 0.3, roughness: 0.85, envMapIntensity: 0.6 });
  const lightEmissive = (color: number, intensity: number) => new THREE.MeshStandardMaterial({ color: color, emissive: color, emissiveIntensity: intensity, roughness: 0.1, metalness: 0.0 });
  const tireMat = new THREE.MeshStandardMaterial({ color: TIRE_COLOR, roughness: 0.95, metalness: 0.05, envMapIntensity: 0.3 });
  const rimMat = new THREE.MeshStandardMaterial({ color: RIM_COLOR, metalness: 0.7, roughness: 0.3, envMapIntensity: 0.8 });
  const claddingMat = new THREE.MeshStandardMaterial({ color: CLADDING_COLOR, roughness: 0.95, metalness: 0.1, envMapIntensity: 0.4 });
  const bumperMat = new THREE.MeshStandardMaterial({ color: 0xd4d4d4, metalness: 0.25, roughness: 0.55, envMapIntensity: 0.8 });

  const add = (mesh: THREE.Mesh, d?: { dispose: () => void }) => {
    group.add(mesh);
    if (d) disposables.push(d);
  };

  // Main body
  const bodyGeo = new THREE.BoxGeometry(length * 0.62, height * 0.52, width * 0.92);
  bodyGeo.translate(0, height * 0.26, 0);
  const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  add(bodyMesh, { dispose: () => { bodyGeo.dispose(); bodyMat.dispose(); } });

  // Hood / bonnet
  const hoodGeo = new THREE.BoxGeometry(length * 0.28, height * 0.22, width * 0.88);
  hoodGeo.translate(length * 0.22, height * 0.14, 0);
  const hoodMesh = new THREE.Mesh(hoodGeo, bodyMat);
  hoodMesh.castShadow = true;
  hoodMesh.receiveShadow = true;
  add(hoodMesh, { dispose: () => { hoodGeo.dispose(); } });

  // Roof
  const roofGeo = new THREE.BoxGeometry(length * 0.5, height * 0.18, width * 0.8);
  roofGeo.translate(0, height * 0.72, 0);
  const roofMesh = new THREE.Mesh(roofGeo, roofMat);
  roofMesh.castShadow = true;
  add(roofMesh, { dispose: () => { roofGeo.dispose(); roofMat.dispose(); } });

  // Front bumper
  const fBumperGeo = new THREE.BoxGeometry(length * 0.07, height * 0.16, width * 0.9);
  fBumperGeo.translate(length * 0.44, height * 0.08, 0);
  const fBumperMesh = new THREE.Mesh(fBumperGeo, bumperMat);
  fBumperMesh.castShadow = true;
  add(fBumperMesh, { dispose: () => { fBumperGeo.dispose(); } });

  // Rear bumper
  const rBumperGeo = new THREE.BoxGeometry(length * 0.07, height * 0.16, width * 0.9);
  rBumperGeo.translate(-length * 0.44, height * 0.08, 0);
  const rBumperMesh = new THREE.Mesh(rBumperGeo, bumperMat);
  rBumperMesh.castShadow = true;
  add(rBumperMesh, { dispose: () => { rBumperGeo.dispose(); } });

  // Grille (Cascading Creta style)
  const grilleGeo = new THREE.BoxGeometry(0.02, height * 0.2, width * 0.5);
  grilleGeo.translate(length * 0.445, height * 0.32, 0);
  const grilleMesh = new THREE.Mesh(grilleGeo, grilleMat);
  add(grilleMesh, { dispose: () => { grilleGeo.dispose(); grilleMat.dispose(); } });

  const grilleSlatGeo = new THREE.BoxGeometry(0.015, height * 0.04, width * 0.42);
  for (let i = 0; i < 4; i++) {
    const slat = new THREE.Mesh(grilleSlatGeo, grilleMat);
    slat.position.set(length * 0.445, height * 0.32 + (i - 1.5) * height * 0.055, 0);
    add(slat, { dispose: () => { grilleSlatGeo.dispose(); } });
  }

  // Headlights (split)
  const hlUpperGeo = new THREE.BoxGeometry(0.025, height * 0.05, width * 0.16);
  const hlLowerGeo = new THREE.BoxGeometry(0.03, height * 0.035, width * 0.12);
  const hlUpperMat = lightEmissive(LIGHT_WHITE, 2.0);
  const hlLowerMat = lightEmissive(LIGHT_AMBER, 1.5);
  for (const side of [-1, 1]) {
    const hu = new THREE.Mesh(hlUpperGeo, hlUpperMat);
    hu.position.set(length * 0.42, height * 0.28, side * (width * 0.42 - width * 0.08));
    hu.castShadow = true;
    add(hu, { dispose: () => { hlUpperGeo.dispose(); hlUpperMat.dispose(); } });
    const hl = new THREE.Mesh(hlLowerGeo, hlLowerMat);
    hl.position.set(length * 0.435, height * 0.14, side * (width * 0.42 - width * 0.06));
    hl.castShadow = true;
    add(hl, { dispose: () => { hlLowerGeo.dispose(); hlLowerMat.dispose(); } });
  }

  // Taillights (connected bar)
  const tlBarGeo = new THREE.BoxGeometry(0.025, height * 0.14, width * 0.7);
  tlBarGeo.translate(-length * 0.445, height * 0.3, 0);
  const tlBarMat = lightEmissive(LIGHT_RED, 2.0);
  const tlBarMesh = new THREE.Mesh(tlBarGeo, tlBarMat);
  tlBarMesh.castShadow = true;
  add(tlBarMesh, { dispose: () => { tlBarGeo.dispose(); tlBarMat.dispose(); } });

  const tlGeo = new THREE.BoxGeometry(0.03, height * 0.1, width * 0.14);
  const tlMat = lightEmissive(LIGHT_RED, 3.0);
  for (const side of [-1, 1]) {
    const tl = new THREE.Mesh(tlGeo, tlMat);
    tl.position.set(-length * 0.44, height * 0.3, side * (width * 0.33 - width * 0.07));
    tl.castShadow = true;
    add(tl, { dispose: () => { tlGeo.dispose(); tlMat.dispose(); } });
  }

  // Windows
  const windshieldGeo = new THREE.PlaneGeometry(length * 0.34, height * 0.38);
  windshieldGeo.rotateY(Math.PI / 4);
  const windshieldMat = new THREE.MeshStandardMaterial({ color: WINDOW_COLOR, transparent: true, opacity: 0.18, metalness: 0.02, roughness: 0.04, envMapIntensity: 0.4 });
  const windshield = new THREE.Mesh(windshieldGeo, windshieldMat);
  windshield.position.set(length * 0.18, height * 0.55, 0);
  windshield.castShadow = false;
  add(windshield, { dispose: () => { windshieldGeo.dispose(); windshieldMat.dispose(); } });

  const sideWinGeo = new THREE.PlaneGeometry(length * 0.42, height * 0.3);
  sideWinGeo.rotateY(Math.PI / 2);
  const sideWinMat = new THREE.MeshStandardMaterial({ color: WINDOW_COLOR, transparent: true, opacity: 0.2, metalness: 0.02, roughness: 0.04, envMapIntensity: 0.4 });
  for (const side of [-1, 1]) {
    const sw = new THREE.Mesh(sideWinGeo, sideWinMat);
    sw.position.set(0, height * 0.5, side * (width * 0.47));
    add(sw, { dispose: () => { sideWinGeo.dispose(); sideWinMat.dispose(); } });
  }

  const rearWinGeo = new THREE.PlaneGeometry(length * 0.28, height * 0.3);
  rearWinGeo.rotateY(Math.PI);
  const rearWinMat = new THREE.MeshStandardMaterial({ color: WINDOW_COLOR, transparent: true, opacity: 0.18, metalness: 0.02, roughness: 0.04, envMapIntensity: 0.4 });
  const rearWin = new THREE.Mesh(rearWinGeo, rearWinMat);
  rearWin.position.set(-length * 0.38, height * 0.55, 0);
  add(rearWin, { dispose: () => { rearWinGeo.dispose(); rearWinMat.dispose(); } });

  // Wheels
  const wheelGeo = new THREE.CylinderGeometry(wheelRadius, wheelRadius, wheelWidth, 32, 1, false);
  wheelGeo.rotateX(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(wheelRadius * 0.75, wheelRadius * 0.75, wheelWidth * 0.85, 24, 1, false);
  rimGeo.rotateX(Math.PI / 2);

  const wheels: { mesh: THREE.Mesh; rim: THREE.Mesh }[] = [];
  const wheelPositions = [
    { x: length * 0.22, z: width * 0.46 },
    { x: length * 0.22, z: -width * 0.46 },
    { x: -length * 0.22 + wheelbase, z: width * 0.46 },
    { x: -length * 0.22 + wheelbase, z: -width * 0.46 },
  ];

  for (const pos of wheelPositions) {
    const tire = new THREE.Mesh(wheelGeo, tireMat);
    tire.castShadow = true;
    tire.receiveShadow = true;
    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.castShadow = true;
    const wheelGroup = new THREE.Group();
    wheelGroup.position.set(pos.x, wheelRadius, pos.z);
    wheelGroup.add(tire);
    wheelGroup.add(rim);
    group.add(wheelGroup);
    wheels.push({ mesh: tire as THREE.Mesh, rim: rim as THREE.Mesh });
    disposables.push({ dispose: () => { wheelGeo.dispose(); tireMat.dispose(); rimGeo.dispose(); rimMat.dispose(); } });
  }

  // Wheel arch cladding
  const claddingGeo = new THREE.CylinderGeometry(wheelRadius * 1.08, wheelRadius * 1.08, wheelWidth * 1.1, 24, 1, false);
  claddingGeo.rotateX(Math.PI / 2);
  for (const pos of wheelPositions) {
    const cl = new THREE.Mesh(claddingGeo, claddingMat);
    cl.position.set(pos.x, wheelRadius + 0.02, pos.z);
    cl.castShadow = true;
    add(cl, { dispose: () => { claddingGeo.dispose(); claddingMat.dispose(); } });
  }

  // Side mirrors
  const mirrorGeo = new THREE.BoxGeometry(length * 0.02, height * 0.04, width * 0.06);
  for (const side of [-1, 1]) {
    const sm = new THREE.Mesh(mirrorGeo, bodyMat);
    sm.position.set(length * 0.05, height * 0.55, side * (width * 0.5 + width * 0.03));
    add(sm, { dispose: () => { mirrorGeo.dispose(); } });
  }

  // Roof rails
  const railGeo = new THREE.CylinderGeometry(0.012 * scale, 0.012 * scale, length * 0.45, 12);
  railGeo.rotateZ(Math.PI / 2);
  for (const side of [-1, 1]) {
    const rl = new THREE.Mesh(railGeo, claddingMat);
    rl.position.set(0, height * 0.82, side * (width * 0.42));
    rl.castShadow = true;
    add(rl, { dispose: () => { railGeo.dispose(); } });
  }

  // Door handles
  const handleGeo = new THREE.BoxGeometry(length * 0.03, height * 0.012, width * 0.025);
  const handleOffsetX = wheelbase * 0.35;
  const handlePositions = [
    { x: -handleOffsetX, z: width * 0.49 },
    { x: -handleOffsetX, z: -width * 0.49 },
    { x: handleOffsetX, z: width * 0.49 },
    { x: handleOffsetX, z: -width * 0.49 },
  ];
  for (const pos of handlePositions) {
    const dh = new THREE.Mesh(handleGeo, grilleMat);
    dh.position.set(pos.x, height * 0.38, pos.z);
    add(dh, { dispose: () => { handleGeo.dispose(); } });
  }

  // Contact shadow under car
  const shadowGeo = new THREE.PlaneGeometry(length * 1.1, width * 1.1);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.25, depthWrite: false });
  const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
  shadowMesh.position.set(0, 0.006, 0);
  shadowMesh.renderOrder = 1;
  group.add(shadowMesh);
  disposables.push({ dispose: () => { shadowGeo.dispose(); shadowMat.dispose(); } });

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

    for (const w of wheels) {
      w.mesh.rotation.z = wheelAngle;
      w.rim.rotation.z = wheelAngle;
    }
  };

  return {
    group,
    dispose: () => {
      for (const d of disposables) d.dispose();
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
