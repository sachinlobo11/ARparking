import * as THREE from 'three';

export interface ProceduralTextureSet {
  metalBump: THREE.CanvasTexture;
  metalRoughness: THREE.CanvasTexture;
  floorColor: THREE.CanvasTexture;
  floorRoughness: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  reticleTexture: THREE.CanvasTexture;
  dispose: () => void;
}

function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  const rand = seededRandom(42071);

  // 1. Brushed metal linear grain bump map
  const metalBumpCanvas = document.createElement('canvas');
  metalBumpCanvas.width = 512;
  metalBumpCanvas.height = 512;
  const mbCtx = metalBumpCanvas.getContext('2d')!;
  mbCtx.fillStyle = '#808080';
  mbCtx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y++) {
    const base = 112 + Math.floor((rand() - 0.5) * 44);
    mbCtx.fillStyle = `rgb(${base},${base},${base})`;
    mbCtx.fillRect(0, y, 512, 1);
  }
  for (let i = 0; i < 1600; i++) {
    const y = Math.floor(rand() * 512);
    const x = Math.floor(rand() * 512);
    const w = 40 + Math.floor(rand() * 220);
    const v = 90 + Math.floor(rand() * 90);
    mbCtx.fillStyle = `rgba(${v},${v},${v},0.35)`;
    mbCtx.fillRect(x, y, w, 1);
    if (x + w > 512) {
      mbCtx.fillRect(0, y, x + w - 512, 1);
    }
  }
  const metalBump = new THREE.CanvasTexture(metalBumpCanvas);
  metalBump.wrapS = THREE.RepeatWrapping;
  metalBump.wrapT = THREE.RepeatWrapping;
  metalBump.colorSpace = THREE.NoColorSpace;
  metalBump.anisotropy = maxAnisotropy;

  // 2. Brushed metal roughness variation map
  const metalRoughCanvas = document.createElement('canvas');
  metalRoughCanvas.width = 512;
  metalRoughCanvas.height = 512;
  const mrCtx = metalRoughCanvas.getContext('2d')!;
  mrCtx.fillStyle = '#d8d8d8';
  mrCtx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y++) {
    const v = 195 + Math.floor((rand() - 0.5) * 58);
    mrCtx.fillStyle = `rgb(${v},${v},${v})`;
    mrCtx.fillRect(0, y, 512, 1);
  }
  const metalRoughness = new THREE.CanvasTexture(metalRoughCanvas);
  metalRoughness.wrapS = THREE.RepeatWrapping;
  metalRoughness.wrapT = THREE.RepeatWrapping;
  metalRoughness.colorSpace = THREE.NoColorSpace;
  metalRoughness.anisotropy = maxAnisotropy;

  // 3. Architectural concrete floor color map (1 tile = 2m x 2m)
  const floorCanvas = document.createElement('canvas');
  floorCanvas.width = 1024;
  floorCanvas.height = 1024;
  const fCtx = floorCanvas.getContext('2d')!;
  fCtx.fillStyle = '#262930';
  fCtx.fillRect(0, 0, 1024, 1024);

  // Subtle mineral mottling
  for (let i = 0; i < 6500; i++) {
    const x = rand() * 1024;
    const y = rand() * 1024;
    const r = 4 + rand() * 28;
    const shade = 30 + Math.floor(rand() * 20);
    fCtx.fillStyle = `rgba(${shade},${shade + 2},${shade + 6},0.06)`;
    fCtx.beginPath();
    fCtx.arc(x, y, r, 0, Math.PI * 2);
    fCtx.fill();
  }

  // Fine aggregate speckles
  for (let i = 0; i < 9000; i++) {
    const x = rand() * 1024;
    const y = rand() * 1024;
    const size = 1 + rand() * 1.5;
    const shade = rand() > 0.5 ? 58 : 22;
    fCtx.fillStyle = `rgba(${shade},${shade + 2},${shade + 5},0.18)`;
    fCtx.fillRect(x, y, size, size);
  }

  // Crisp architectural expansion joints (every 1m)
  fCtx.strokeStyle = 'rgba(12, 13, 16, 0.55)';
  fCtx.lineWidth = 3;
  for (const pos of [0, 512]) {
    fCtx.beginPath();
    fCtx.moveTo(pos, 0);
    fCtx.lineTo(pos, 1024);
    fCtx.stroke();
    fCtx.beginPath();
    fCtx.moveTo(0, pos);
    fCtx.lineTo(1024, pos);
    fCtx.stroke();
  }
  // Subtle highlight bevel beside joints
  fCtx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
  fCtx.lineWidth = 1;
  for (const pos of [3, 515]) {
    fCtx.beginPath();
    fCtx.moveTo(pos, 0);
    fCtx.lineTo(pos, 1024);
    fCtx.stroke();
    fCtx.beginPath();
    fCtx.moveTo(0, pos);
    fCtx.lineTo(1024, pos);
    fCtx.stroke();
  }

  const floorColor = new THREE.CanvasTexture(floorCanvas);
  floorColor.wrapS = THREE.RepeatWrapping;
  floorColor.wrapT = THREE.RepeatWrapping;
  floorColor.repeat.set(9, 9);
  floorColor.colorSpace = THREE.SRGBColorSpace;
  floorColor.anisotropy = maxAnisotropy;

  // 4. Concrete floor roughness map
  const fRoughCanvas = document.createElement('canvas');
  fRoughCanvas.width = 512;
  fRoughCanvas.height = 512;
  const frCtx = fRoughCanvas.getContext('2d')!;
  frCtx.fillStyle = '#c4c4c4';
  frCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 3200; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 3 + rand() * 20;
    const v = 165 + Math.floor(rand() * 65);
    frCtx.fillStyle = `rgba(${v},${v},${v},0.1)`;
    frCtx.beginPath();
    frCtx.arc(x, y, r, 0, Math.PI * 2);
    frCtx.fill();
  }
  const floorRoughness = new THREE.CanvasTexture(fRoughCanvas);
  floorRoughness.wrapS = THREE.RepeatWrapping;
  floorRoughness.wrapT = THREE.RepeatWrapping;
  floorRoughness.repeat.set(9, 9);
  floorRoughness.colorSpace = THREE.NoColorSpace;
  floorRoughness.anisotropy = maxAnisotropy;

  // 5. Soft rounded-rect contact shadow texture
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 256;
  shadowCanvas.height = 128;
  const sCtx = shadowCanvas.getContext('2d')!;
  sCtx.clearRect(0, 0, 256, 128);
  const grad = sCtx.createRadialGradient(128, 64, 10, 128, 64, 120);
  grad.addColorStop(0, 'rgba(0,0,0,0.68)');
  grad.addColorStop(0.5, 'rgba(0,0,0,0.34)');
  grad.addColorStop(0.85, 'rgba(0,0,0,0.08)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  sCtx.save();
  sCtx.scale(1, 0.56);
  sCtx.fillStyle = grad;
  sCtx.fillRect(0, 0, 256, 228);
  sCtx.restore();
  const contactShadow = new THREE.CanvasTexture(shadowCanvas);
  contactShadow.colorSpace = THREE.SRGBColorSpace;

  // 6. ARCore floor hit-test reticle ring texture
  const retCanvas = document.createElement('canvas');
  retCanvas.width = 256;
  retCanvas.height = 256;
  const rCtx = retCanvas.getContext('2d')!;
  rCtx.clearRect(0, 0, 256, 256);

  // Outer corner arcs
  rCtx.strokeStyle = 'rgba(245, 158, 11, 0.92)';
  rCtx.lineWidth = 7;
  rCtx.lineCap = 'round';
  for (let i = 0; i < 4; i++) {
    const start = i * (Math.PI / 2) + 0.34;
    const end = (i + 1) * (Math.PI / 2) - 0.34;
    rCtx.beginPath();
    rCtx.arc(128, 128, 96, start, end);
    rCtx.stroke();
  }

  // Subtle inner ring
  rCtx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
  rCtx.lineWidth = 2.5;
  rCtx.beginPath();
  rCtx.arc(128, 128, 66, 0, Math.PI * 2);
  rCtx.stroke();

  // Center crosshair dot
  rCtx.fillStyle = 'rgba(245, 158, 11, 0.95)';
  rCtx.beginPath();
  rCtx.arc(128, 128, 7, 0, Math.PI * 2);
  rCtx.fill();

  const reticleTexture = new THREE.CanvasTexture(retCanvas);
  reticleTexture.colorSpace = THREE.SRGBColorSpace;
  reticleTexture.anisotropy = maxAnisotropy;

  return {
    metalBump,
    metalRoughness,
    floorColor,
    floorRoughness,
    contactShadow,
    reticleTexture,
    dispose: () => {
      metalBump.dispose();
      metalRoughness.dispose();
      floorColor.dispose();
      floorRoughness.dispose();
      contactShadow.dispose();
      reticleTexture.dispose();
    },
  };
}

const stampTextureCache = new Map<string, THREE.CanvasTexture>();

export function createBarStampTexture(
  lengthCm: number,
  gradeLabel: string,
  inkColor: string,
): THREE.CanvasTexture {
  const key = `${lengthCm.toFixed(1)}|${gradeLabel}|${inkColor}`;
  const cached = stampTextureCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 96);

  ctx.strokeStyle = inkColor;
  ctx.fillStyle = inkColor;
  ctx.globalAlpha = 0.58;

  // Fine hairline border inside top face
  ctx.lineWidth = 1.5;
  ctx.strokeRect(13, 12, 486, 72);

  // Subtle metric tick ruler along front edge
  const majorTicks = Math.max(2, Math.round(lengthCm / 10));
  const startX = 32;
  const spanX = 448;
  for (let i = 0; i <= majorTicks; i++) {
    const x = startX + (spanX * i) / majorTicks;
    ctx.beginPath();
    ctx.moveTo(x, 84);
    ctx.lineTo(x, 70);
    ctx.stroke();

    if (i < majorTicks) {
      const midX = x + spanX / (majorTicks * 2);
      ctx.beginPath();
      ctx.moveTo(midX, 84);
      ctx.lineTo(midX, 76);
      ctx.stroke();
    }
  }

  // Etched grade text
  ctx.font = '600 14px "JetBrains Mono", monospace';
  ctx.textBaseline = 'middle';
  ctx.fillText(gradeLabel.toUpperCase(), 32, 41);

  ctx.textAlign = 'right';
  ctx.font = '500 12px "JetBrains Mono", monospace';
  ctx.fillText(`${lengthCm.toFixed(0)} CM`, 480, 41);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  stampTextureCache.set(key, tex);
  return tex;
}

/**
 * Builds a crisp, GPU-safe amber AR floor grid mesh using a CanvasTexture
 * (avoids GLSL fwidth() derivative quirks on mobile Chrome and software WebGL).
 */
export function createFloorGridMesh(sizeMeters = 10.0): THREE.Mesh {
  const texSize = 1024;
  const cells = 40; // 25 cm per cell at 10 m → 4 squares = 1.00 m bar
  const canvas = document.createElement('canvas');
  canvas.width = texSize;
  canvas.height = texSize;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, texSize, texSize);

  const step = texSize / cells;
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.58)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i <= cells; i++) {
    const pos = Math.round(i * step) + 0.5;
    ctx.beginPath();
    ctx.moveTo(pos, 0);
    ctx.lineTo(pos, texSize);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, pos);
    ctx.lineTo(texSize, pos);
    ctx.stroke();
  }

  // Emphasize major 1.00 m lines every 4 squares for easy real-world distance reading
  ctx.strokeStyle = 'rgba(252, 211, 77, 0.72)';
  ctx.lineWidth = 2.5;
  for (let i = 0; i <= cells; i += 4) {
    const pos = Math.round(i * step) + 0.5;
    ctx.beginPath();
    ctx.moveTo(pos, 0);
    ctx.lineTo(pos, texSize);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, pos);
    ctx.lineTo(texSize, pos);
    ctx.stroke();
  }

  // Crisp dots at cell intersections
  ctx.fillStyle = 'rgba(252, 211, 77, 0.92)';
  for (let y = 0; y <= cells; y++) {
    for (let x = 0; x <= cells; x++) {
      const r = x % 4 === 0 && y % 4 === 0 ? 4 : 2.2;
      ctx.beginPath();
      ctx.arc(x * step, y * step, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Smooth circular radial fade only near the outer perimeter
  ctx.globalCompositeOperation = 'destination-in';
  const fade = ctx.createRadialGradient(
    texSize / 2,
    texSize / 2,
    texSize * 0.28,
    texSize / 2,
    texSize / 2,
    texSize * 0.5,
  );
  fade.addColorStop(0, 'rgba(255,255,255,1)');
  fade.addColorStop(0.75, 'rgba(255,255,255,0.78)');
  fade.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, texSize, texSize);
  ctx.globalCompositeOperation = 'source-over';

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;

  const geo = new THREE.PlaneGeometry(sizeMeters, sizeMeters);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.002;
  mesh.renderOrder = 2;
  return mesh;
}
