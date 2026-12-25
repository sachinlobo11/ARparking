import * as THREE from 'three';
import { ALLOY_MAP } from '../data/alloys';
import type { AlloyId, BarDimensions } from '../types/ar';
import { createBarStampTexture, type ProceduralTextureSet } from './textures';

export interface MetalBarObject {
  group: THREE.Group;
  dispose: () => void;
}

/**
 * Builds a precision-machined composite metal bar as a THREE.Group pivoted at
 * bottom-center (y = 0) so it rests flush on the detected floor plane.
 *
 * Sub-components:
 * 1. Primary beveled billet body (ExtrudeGeometry with chamfered edges)
 * 2. Polished chamfer trim collar along the top perimeter (lower roughness for crisp glint)
 * 3. End-face milled relief caps on both ends (+X / -X)
 * 4. Subtle laser-etched grade & metric tick decal on the top surface
 * 5. Soft radial contact shadow plane directly beneath the bar
 * 6. Selection outline frame shown when selected in Move mode
 */
export function buildMetalBarGroup(
  barId: string,
  alloyId: AlloyId,
  dimensions: BarDimensions,
  roughness: number,
  showShadow: boolean,
  isSelected: boolean,
  textures: ProceduralTextureSet,
  fastMode: boolean,
): MetalBarObject {
  const alloy = ALLOY_MAP[alloyId];
  const { length, width, height } = dimensions;
  const group = new THREE.Group();
  group.name = `metal-bar-${barId}`;
  group.userData.barId = barId;

  const disposables: Array<{ dispose: () => void }> = [];

  const bevel = Math.min(0.0085, Math.min(width, height) * 0.16);
  const innerW = Math.max(0.012, width - bevel * 2);
  const innerH = Math.max(0.008, height - bevel * 2);
  const coreLen = Math.max(0.04, length - bevel * 2);

  // Primary extruded profile (in XY cross-section, extruded along Z, then rotated so length is along X)
  const shape = new THREE.Shape();
  const hw = innerW / 2;
  const hh = innerH / 2;
  shape.moveTo(-hw, -hh);
  shape.lineTo(hw, -hh);
  shape.lineTo(hw, hh);
  shape.lineTo(-hw, hh);
  shape.closePath();

  const bodyGeo = new THREE.ExtrudeGeometry(shape, {
    depth: coreLen,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelOffset: 0,
    bevelSegments: fastMode ? 1 : 3,
    curveSegments: 1,
  });
  bodyGeo.translate(0, 0, -coreLen / 2);
  bodyGeo.rotateY(Math.PI / 2);
  // Shift up so the bottom sits flush on y = 0
  bodyGeo.computeBoundingBox();
  if (bodyGeo.boundingBox) {
    bodyGeo.translate(0, -bodyGeo.boundingBox.min.y, 0);
  }
  bodyGeo.computeVertexNormals();
  disposables.push(bodyGeo);

  // Use lightweight MeshStandardMaterial on mobile/WebXR GPUs to maintain smooth 60 FPS
  const bodyMat = fastMode
    ? new THREE.MeshStandardMaterial({
        color: new THREE.Color(alloy.color),
        metalness: alloy.metalness,
        roughness,
        roughnessMap: textures.metalRoughness,
        bumpMap: textures.metalBump,
        bumpScale: 0.0008,
        envMapIntensity: 1.15,
      })
    : new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(alloy.color),
        metalness: alloy.metalness,
        roughness,
        roughnessMap: textures.metalRoughness,
        bumpMap: textures.metalBump,
        bumpScale: 0.0009,
        anisotropy: alloy.anisotropy,
        anisotropyRotation: 0,
        clearcoat: 0.12,
        clearcoatRoughness: 0.35,
        envMapIntensity: 1.15,
      });
  disposables.push(bodyMat);

  const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
  bodyMesh.castShadow = !fastMode;
  bodyMesh.receiveShadow = !fastMode;
  bodyMesh.userData.barId = barId;
  group.add(bodyMesh);

  // Secondary machined chamfer strip on top perimeter (slightly brighter & smoother for crisp highlights)
  const collarMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(alloy.edgeColor),
    metalness: 0.98,
    roughness: Math.max(0.08, roughness - 0.14),
    envMapIntensity: 1.3,
  });
  disposables.push(collarMat);

  const railThickness = Math.max(0.0022, bevel * 0.42);
  const railHeight = 0.0014;
  const railLen = Math.max(0.03, length - bevel * 2.2);
  const railGeoLong = new THREE.BoxGeometry(railLen, railHeight, railThickness);
  disposables.push(railGeoLong);

  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(railGeoLong, collarMat);
    rail.position.set(0, height - railHeight * 0.4, side * (width * 0.5 - bevel - railThickness * 0.3));
    rail.userData.barId = barId;
    group.add(rail);
  }

  // Twin end-face CNC milled relief plates (matte contrasting center)
  const endMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(alloy.color).multiplyScalar(0.84),
    metalness: 0.85,
    roughness: Math.min(0.85, roughness + 0.28),
    envMapIntensity: 0.9,
  });
  disposables.push(endMat);

  const endPlateW = Math.max(0.01, width - bevel * 3.1);
  const endPlateH = Math.max(0.008, height - bevel * 3.1);
  const endPlateGeo = new THREE.BoxGeometry(0.002, endPlateH, endPlateW);
  disposables.push(endPlateGeo);

  for (const side of [-1, 1]) {
    const endCap = new THREE.Mesh(endPlateGeo, endMat);
    endCap.position.set(side * (length * 0.5 - 0.0006), height * 0.5, 0);
    endCap.userData.barId = barId;
    group.add(endCap);
  }

  // Cached laser-etched grade & metric ruler graphic along top face (not disposed per bar)
  const stampTex = createBarStampTexture(length * 100, alloy.grade, alloy.stampColor);

  const stampW = Math.max(0.025, length - bevel * 3.6);
  const stampD = Math.max(0.012, width - bevel * 3.6);
  const stampGeo = new THREE.PlaneGeometry(stampW, stampD);
  stampGeo.rotateX(-Math.PI / 2);
  disposables.push(stampGeo);

  const stampMat = new THREE.MeshBasicMaterial({
    map: stampTex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  disposables.push(stampMat);

  const stampMesh = new THREE.Mesh(stampGeo, stampMat);
  stampMesh.position.set(0, height + 0.0004, 0);
  stampMesh.userData.barId = barId;
  group.add(stampMesh);

  // Invisible slightly padded proxy hit box for easier tapping/selecting
  const hitGeo = new THREE.BoxGeometry(length + 0.03, height + 0.02, width + 0.03);
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  disposables.push(hitGeo, hitMat);
  const hitProxy = new THREE.Mesh(hitGeo, hitMat);
  hitProxy.position.set(0, height * 0.5, 0);
  hitProxy.userData.barId = barId;
  hitProxy.userData.isBarProxy = true;
  group.add(hitProxy);

  // Soft contact shadow directly underneath bar (zero shadow-map pass cost)
  if (showShadow) {
    const shadowGeo = new THREE.PlaneGeometry(length * 1.24, width * 1.85);
    shadowGeo.rotateX(-Math.PI / 2);
    disposables.push(shadowGeo);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    disposables.push(shadowMat);
    const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
    shadowMesh.position.set(0, 0.0012, 0);
    shadowMesh.renderOrder = 1;
    group.add(shadowMesh);
  }

  // Subtle amber selection frame when active
  if (isSelected) {
    const pad = 0.022;
    const fx = length * 0.5 + pad;
    const fz = width * 0.5 + pad;
    const framePts = [
      new THREE.Vector3(-fx, 0.003, -fz),
      new THREE.Vector3(fx, 0.003, -fz),
      new THREE.Vector3(fx, 0.003, fz),
      new THREE.Vector3(-fx, 0.003, fz),
      new THREE.Vector3(-fx, 0.003, -fz),
    ];
    const lineGeo = new THREE.BufferGeometry().setFromPoints(framePts);
    const lineMat = new THREE.LineBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.9,
    });
    disposables.push(lineGeo, lineMat);
    const frameLine = new THREE.Line(lineGeo, lineMat);
    frameLine.renderOrder = 2;
    group.add(frameLine);
  }

  return {
    group,
    dispose: () => {
      for (const d of disposables) {
        d.dispose();
      }
    },
  };
}
