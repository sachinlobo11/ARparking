import * as THREE from 'three';

export type TurnDirection = 'left' | 'right';

export interface HalfCircleGuideObject {
  group: THREE.Group;
  dispose: () => void;
}

function createPathLabelTexture(text: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 112;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = 'rgba(20, 23, 28, 0.9)';
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.9)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(24, 14, 464, 84, 14);
  ctx.fill();
  ctx.stroke();

  ctx.font = '700 40px "JetBrains Mono", monospace';
  ctx.fillStyle = '#fcd34d';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 57);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Builds a flat ribbon mesh curving along a circle centered at (cx, 0, 0)
 * in the XZ floor plane, starting at (cx - sign * radius, 0, 0).
 * zDir = -1 extends forward along -Z; zDir = +1 reverses along +Z.
 */
function buildArcRibbonGeometry(
  cx: number,
  sign: number,
  zDir: number,
  radius: number,
  width: number,
  startRad: number,
  endRad: number,
  segments = 72,
): THREE.BufferGeometry {
  const halfW = width * 0.5;
  const rInner = Math.max(0.05, radius - halfW);
  const rOuter = radius + halfW;
  const positions: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const theta = startRad + (endRad - startRad) * t;
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);

    const xi = cx - sign * rInner * cosT;
    const zi = zDir * rInner * sinT;
    const xo = cx - sign * rOuter * cosT;
    const zo = zDir * rOuter * sinT;

    positions.push(xi, 0, zi, xo, 0, zo);

    if (i < segments) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds crisp, line-only reverse-parking car path trajectories anchored at
 * the rear axle center (0, 0, 0).
 * - facing 'front' (Ahead): rear & front paths curve forward along -Z.
 * - facing 'rear' (Rear Side): rear path reverses along +Z while front wheels
 *   correctly start ahead of the rear axle at z = -wheelbase (never flipped behind you).
 */
export function buildHalfCircleGuide(
  radiusM = 5.3,
  direction: TurnDirection = 'right',
  carWidthM = 1.79,
  sweepDeg = 90,
  wheelbaseM = 2.61,
  facing: 'front' | 'rear' = 'front',
): HalfCircleGuideObject {
  const r = Math.max(2.5, radiusM);
  const halfCar = Math.max(0.5, carWidthM * 0.5);
  const wb = Math.max(1.2, Math.min(4.0, wheelbaseM));
  const sign = direction === 'right' ? 1 : -1;
  const zDir = facing === 'rear' ? 1 : -1;
  const cx = sign * r;
  const sweepRad = THREE.MathUtils.degToRad(Math.max(25, Math.min(180, sweepDeg)));

  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // 1. Left & right rear wheel path lines (crisp solid amber ribbons)
  const wheelMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );

  const innerGeo = trackGeo(
    buildArcRibbonGeometry(cx, sign, zDir, r - halfCar, 0.075, 0, sweepRad, 80),
  );
  const innerLine = new THREE.Mesh(innerGeo, wheelMat);
  innerLine.position.y = 0.008;
  innerLine.renderOrder = 4;
  group.add(innerLine);

  const outerGeo = trackGeo(
    buildArcRibbonGeometry(cx, sign, zDir, r + halfCar, 0.075, 0, sweepRad, 80),
  );
  const outerLine = new THREE.Mesh(outerGeo, wheelMat);
  outerLine.position.y = 0.008;
  outerLine.renderOrder = 4;
  group.add(outerLine);

  // 2. Dashed centerline showing the exact rear-axle turning radius R
  const centerMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xfef3c7,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );

  const totalArcLen = r * sweepRad;
  const dashLen = 0.36;
  const gapLen = 0.24;
  const stride = dashLen + gapLen;
  for (let s = 0; s < totalArcLen; s += stride) {
    const a0 = s / r;
    const a1 = Math.min(sweepRad, (s + dashLen) / r);
    if (a1 <= a0) continue;
    const dashGeo = trackGeo(buildArcRibbonGeometry(cx, sign, zDir, r, 0.04, a0, a1, 8));
    const dash = new THREE.Mesh(dashGeo, centerMat);
    dash.position.y = 0.009;
    dash.renderOrder = 5;
    group.add(dash);
  }

  // 2a. Front wheel Ackermann outline in light blue dotted lines (#7dd3fc)
  const frontMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.94,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );

  const addDottedArc = (
    radius: number,
    width: number,
    startAngle: number,
    endAngle: number,
    dotLen = 0.16,
    gapLen = 0.18,
  ) => {
    const arcLen = radius * Math.max(0, endAngle - startAngle);
    const step = dotLen + gapLen;
    for (let s = 0; s < arcLen; s += step) {
      const a0 = startAngle + s / radius;
      const a1 = Math.min(endAngle, startAngle + (s + dotLen) / radius);
      if (a1 <= a0) continue;
      const geo = trackGeo(buildArcRibbonGeometry(cx, sign, zDir, radius, width, a0, a1, 5));
      const seg = new THREE.Mesh(geo, frontMat);
      seg.position.y = 0.0085;
      seg.renderOrder = 5;
      group.add(seg);
    }
  };

  const addDottedSegment = (
    x0: number,
    z0: number,
    x1: number,
    z1: number,
    width = 0.042,
    dotLen = 0.14,
    gapLen = 0.14,
  ) => {
    const dx = x1 - x0;
    const dz = z1 - z0;
    const len = Math.hypot(dx, dz);
    if (len < 0.02) return;
    const angle = Math.atan2(dx, dz);
    const step = dotLen + gapLen;
    for (let s = 0; s < len; s += step) {
      const segEnd = Math.min(len, s + dotLen);
      const segLen = segEnd - s;
      if (segLen <= 0.01) continue;
      const mid = (s + segEnd) * 0.5;
      const geo = trackGeo(new THREE.PlaneGeometry(width, segLen));
      geo.rotateX(-Math.PI / 2);
      const seg = new THREE.Mesh(geo, frontMat);
      seg.position.set(x0 + (dx / len) * mid, 0.009, z0 + (dz / len) * mid);
      seg.rotation.y = angle;
      seg.renderOrder = 5;
      group.add(seg);
    }
  };

  const rRearInner = Math.max(0.5, r - halfCar);
  const rRearOuter = r + halfCar;
  const rFrontInner = Math.hypot(rRearInner, wb);
  const rFrontOuter = Math.hypot(rRearOuter, wb);
  const alphaInner = Math.atan2(wb, rRearInner);
  const alphaOuter = Math.atan2(wb, rRearOuter);

  // In 'front' (driving forward along -Z), front wheels start at +alpha (z = -wb).
  // In 'rear' (reversing along +Z), front wheels STILL start on the car's front side at -alpha (z = -wb)!
  const phaseSign = facing === 'rear' ? -1 : 1;
  const startIn = phaseSign * alphaInner;
  const startOut = phaseSign * alphaOuter;

  // Light blue dotted inner & outer front wheel arcs (true Ackermann off-tracking)
  addDottedArc(rFrontOuter, 0.058, startOut, startOut + sweepRad);
  addDottedArc(rFrontInner, 0.05, startIn, startIn + sweepRad);

  // Dotted front axle line at start (always z = -wb on car's front side) & end of 90° turn
  const fStartInX = cx - sign * rFrontInner * Math.cos(startIn);
  const fStartInZ = zDir * rFrontInner * Math.sin(startIn);
  const fStartOutX = cx - sign * rFrontOuter * Math.cos(startOut);
  const fStartOutZ = zDir * rFrontOuter * Math.sin(startOut);
  addDottedSegment(fStartInX, fStartInZ, fStartOutX, fStartOutZ, 0.044);

  const endInTheta = startIn + sweepRad;
  const endOutTheta = startOut + sweepRad;
  const fEndInX = cx - sign * rFrontInner * Math.cos(endInTheta);
  const fEndInZ = zDir * rFrontInner * Math.sin(endInTheta);
  const fEndOutX = cx - sign * rFrontOuter * Math.cos(endOutTheta);
  const fEndOutZ = zDir * rFrontOuter * Math.sin(endOutTheta);
  addDottedSegment(fEndInX, fEndInZ, fEndOutX, fEndOutZ, 0.044);

  // 2b. Crisp guide circle ring & center dot marking exact rear-axle touch point (0, 0, 0)
  const anchorRingGeo = trackGeo(new THREE.RingGeometry(0.17, 0.225, 48));
  anchorRingGeo.rotateX(-Math.PI / 2);
  const anchorRing = new THREE.Mesh(anchorRingGeo, wheelMat);
  anchorRing.position.set(0, 0.01, 0);
  anchorRing.renderOrder = 6;
  group.add(anchorRing);

  const anchorDotGeo = trackGeo(new THREE.CircleGeometry(0.038, 24));
  anchorDotGeo.rotateX(-Math.PI / 2);
  const anchorDotMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const anchorDot = new THREE.Mesh(anchorDotGeo, anchorDotMat);
  anchorDot.position.set(0, 0.011, 0);
  anchorDot.renderOrder = 7;
  group.add(anchorDot);

  // 3. Clean start bar (0 m) & end bar (at full sweep) + subtle 1 m distance bars along path
  const crossbarMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xfcd34d,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const dangerMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );

  const barWidth = carWidthM + 0.075;
  const addCrossbar = (distM: number, thickness: number, mat: THREE.Material) => {
    const theta = distM / r;
    if (theta > sweepRad + 0.001) return;
    const px = cx - sign * r * Math.cos(theta);
    const pz = zDir * r * Math.sin(theta);
    const barGeo = trackGeo(new THREE.PlaneGeometry(barWidth, thickness));
    barGeo.rotateX(-Math.PI / 2);
    const bar = new THREE.Mesh(barGeo, mat);
    bar.position.set(px, 0.009, pz);
    // Align perpendicular to the curve tangent
    bar.rotation.y = zDir * sign * theta;
    bar.renderOrder = 5;
    group.add(bar);
  };

  addCrossbar(0, 0.055, dangerMat); // Rear axle / start reference line
  addCrossbar(1.0, 0.032, crossbarMat);
  addCrossbar(2.0, 0.032, crossbarMat);
  addCrossbar(3.0, 0.032, crossbarMat);
  addCrossbar(totalArcLen, 0.055, crossbarMat); // End of turning path

  // 4. Crisp floor label positioned cleanly along the path
  const labelDist = Math.min(totalArcLen * 0.42, 2.2);
  const labelTheta = labelDist / r;
  const lx = cx - sign * r * Math.cos(labelTheta);
  const lz = zDir * r * Math.sin(labelTheta);

  const labelTex = createPathLabelTexture(`R = ${r.toFixed(1)} m`);
  textures.push(labelTex);
  const labelGeo = trackGeo(new THREE.PlaneGeometry(1.05, 0.23));
  labelGeo.rotateX(-Math.PI / 2);
  const labelMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: labelTex,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const labelMesh = new THREE.Mesh(labelGeo, labelMat);
  labelMesh.position.set(lx, 0.012, lz);
  labelMesh.rotation.y = zDir * sign * labelTheta;
  labelMesh.renderOrder = 6;
  group.add(labelMesh);

  return {
    group,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
