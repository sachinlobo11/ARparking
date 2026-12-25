import { ALLOY_MAP } from '../data/alloys';
import type { BarConfig, KotlinProjectFile } from '../types/ar';

export function generateWebXrProject(
  config: BarConfig,
  rotationDeg = 0,
  markerWidthCm = 12,
): KotlinProjectFile[] {
  const alloy = ALLOY_MAP[config.alloyId];
  const len = config.dimensions.length.toFixed(3);
  const wid = config.dimensions.width.toFixed(3);
  const hgt = config.dimensions.height.toFixed(3);
  const roughness = config.roughness.toFixed(2);
  const metalness = alloy.metalness.toFixed(2);
  const bevel = Math.min(0.0085, Math.min(config.dimensions.width, config.dimensions.height) * 0.16).toFixed(4);
  const markerWidthMeters = (markerWidthCm / 100).toFixed(3);

  const indexHtml = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, user-scalable=no" />
    <title>Metal Bar AR — Three.js + WebXR</title>
    <script type="importmap">
      {
        "imports": {
          "three": "https://cdn.jsdelivr.net/npm/three@0.172.0/build/three.module.js",
          "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.172.0/examples/jsm/"
        }
      }
    </script>
    <style>
      html, body {
        margin: 0;
        padding: 0;
        width: 100%;
        height: 100%;
        overflow: hidden;
        background: #181b20;
        color: #f4f5f7;
        font-family: system-ui, -apple-system, sans-serif;
      }
      #hud {
        position: fixed;
        inset: 0;
        pointer-events: none;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        padding: 20px;
        box-sizing: border-box;
      }
      #hint {
        align-self: center;
        background: rgba(20, 23, 28, 0.85);
        border: 1px solid rgba(255, 255, 255, 0.12);
        padding: 8px 14px;
        border-radius: 6px;
        font-size: 13px;
        text-align: center;
      }
      #controls {
        align-self: center;
        display: flex;
        gap: 10px;
        pointer-events: auto;
      }
      button {
        height: 40px;
        padding: 0 18px;
        border-radius: 6px;
        border: 1px solid rgba(255, 255, 255, 0.16);
        background: rgba(20, 23, 28, 0.9);
        color: #f4f5f7;
        font-size: 13px;
        font-weight: 600;
        cursor: pointer;
      }
      button.primary {
        background: #f59e0b;
        color: #14161a;
        border-color: #f59e0b;
      }
      button:disabled {
        opacity: 0.45;
        cursor: not-allowed;
      }
    </style>
  </head>
  <body>
    <div id="hud">
      <div id="hint">Enter AR and point at the marker at the extinguisher base (or scan the floor)</div>
      <div id="controls">
        <button id="arButton" class="primary">Enter AR</button>
        <button id="markerBtn">Marker PNG</button>
        <button id="rotateBtn" hidden>Rotate 45°</button>
        <button id="clearBtn" hidden>Clear</button>
      </div>
    </div>
    <script type="module" src="./main.js"></script>
  </body>
</html>
`;

  const mainJs = `import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createMetalBarGroup } from './metalBar.js';
import { generateMarkerDataUrl, dataUrlToImageBitmap } from './marker.js';

// Synced from ARCore Metal Bar Studio
const BAR_CONFIG = {
  length: ${len},
  width: ${wid},
  height: ${hgt},
  bevel: ${bevel},
  color: '${alloy.color}',
  edgeColor: '${alloy.edgeColor}',
  roughness: ${roughness},
  metalness: ${metalness},
  anisotropy: ${alloy.anisotropy.toFixed(2)},
  initialRotationDeg: ${rotationDeg.toFixed(1)},
  showContactShadow: ${config.showContactShadow},
  markerWidthMeters: ${markerWidthMeters},
};

const arButton = document.getElementById('arButton');
const markerBtn = document.getElementById('markerBtn');
const rotateBtn = document.getElementById('rotateBtn');
const clearBtn = document.getElementById('clearBtn');
const hint = document.getElementById('hint');

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(65, window.innerWidth / window.innerHeight, 0.01, 20);

const renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.25));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.shadowMap.enabled = false;
renderer.xr.enabled = true;
if (typeof renderer.xr.setFramebufferScaleFactor === 'function') {
  renderer.xr.setFramebufferScaleFactor(0.8);
}
document.body.appendChild(renderer.domElement);

// Studio HDR environment so brushed metal reflects realistically
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
pmrem.dispose();

// Lightweight lighting rig (contact shadow plane grounds each bar with zero shadow-map pass)
scene.add(new THREE.HemisphereLight(0xd8e2f0, 0x262930, 1.05));
const keyLight = new THREE.DirectionalLight(0xfff4e2, 2.1);
keyLight.position.set(1.5, 3.0, 1.5);
scene.add(keyLight);

// Transparent shadow-catcher floor aligned at y = 0
const placedBars = [];
let currentRotationRad = THREE.MathUtils.degToRad(BAR_CONFIG.initialRotationDeg);

// Floor hit-test reticle
const reticle = new THREE.Mesh(
  new THREE.RingGeometry(0.065, 0.088, 40).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({ color: 0xf59e0b, side: THREE.DoubleSide }),
);
reticle.matrixAutoUpdate = false;
reticle.visible = false;
scene.add(reticle);

// Desktop fallback bar preview when not in an AR session
const previewBar = createMetalBarGroup(BAR_CONFIG);
previewBar.rotation.y = currentRotationRad;
scene.add(previewBar);
camera.position.set(0.85, 0.48, 0.9);
camera.lookAt(0, 0.03, 0);

// Downloadable marker image matching the tracked target
const markerDataUrl = generateMarkerDataUrl();
markerBtn.addEventListener('click', () => {
  const a = document.createElement('a');
  a.href = markerDataUrl;
  a.download = 'extinguisher-ar-marker.png';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
});

// Helper to orient a bar so its far edge sits at farPoint and near edge points toward the phone camera
const _camPos = new THREE.Vector3();
const _toCam = new THREE.Vector3();
const _markerPos = new THREE.Vector3();
let autoPlaced = false;
let firstHitTime = 0;

function alignBarFromEdgeTowardCamera(bar, farPoint) {
  const xrCam = renderer.xr.getCamera();
  xrCam.getWorldPosition(_camPos);
  _toCam.set(_camPos.x - farPoint.x, 0, _camPos.z - farPoint.z);
  if (_toCam.lengthSq() < 0.0001) _toCam.set(0, 0, 1);
  else _toCam.normalize();

  const halfLen = BAR_CONFIG.length * 0.5;
  bar.position.set(
    farPoint.x + _toCam.x * halfLen,
    farPoint.y,
    farPoint.z + _toCam.z * halfLen,
  );
  bar.rotation.y = Math.atan2(-_toCam.z, _toCam.x);
}

// Live bar locked onto the tracked AR image marker
const trackedBar = createMetalBarGroup(BAR_CONFIG);
trackedBar.visible = false;
scene.add(trackedBar);

function placeBarTowardCamera(farPoint) {
  const bar = createMetalBarGroup(BAR_CONFIG);
  alignBarFromEdgeTowardCamera(bar, farPoint);
  scene.add(bar);
  placedBars.push(bar);
  hint.textContent = \`Placed \${placedBars.length} ${alloy.name} bar(s) — far edge at target, near edge toward camera\`;
}

// XR controller tap ("select") places or adds a metal bar anchored at the reticle
const controller = renderer.xr.getController(0);
controller.addEventListener('select', () => {
  if (!reticle.visible) return;
  autoPlaced = true;
  const farPoint = new THREE.Vector3().setFromMatrixPosition(reticle.matrix);
  placeBarTowardCamera(farPoint);
});
scene.add(controller);

rotateBtn.addEventListener('click', () => {
  currentRotationRad += Math.PI / 4;
  if (placedBars.length > 0) {
    placedBars[placedBars.length - 1].rotation.y = currentRotationRad;
  } else {
    previewBar.rotation.y = currentRotationRad;
  }
});

clearBtn.addEventListener('click', () => {
  for (const bar of placedBars) scene.remove(bar);
  placedBars.length = 0;
  autoPlaced = false;
  firstHitTime = 0;
  hint.textContent = 'Point at the marker at the extinguisher base or scan the floor';
});

let hitTestSource = null;
let hitTestSourceRequested = false;
let currentSession = null;
let activeTrackedBitmap = null;
let imageTrackingEnabled = false;
let markerLocked = false;

async function startArSession() {
  if (currentSession) {
    await currentSession.end();
    return;
  }

  let session = null;
  imageTrackingEnabled = false;

  // Try WebXR image-tracking first (optional marker.png overrides built-in marker if present)
  let markerBitmap = null;
  try {
    const customRes = await fetch('./marker.png');
    if (customRes.ok) {
      markerBitmap = await createImageBitmap(await customRes.blob());
    }
  } catch {
    // Fall back to built-in generated marker
  }
  if (!markerBitmap) {
    markerBitmap = await dataUrlToImageBitmap(markerDataUrl);
  }

  if (markerBitmap) {
    try {
      session = await navigator.xr.requestSession('immersive-ar', {
        requiredFeatures: ['hit-test'],
        optionalFeatures: ['image-tracking', 'dom-overlay'],
        trackedImages: [
          { image: markerBitmap, widthInMeters: BAR_CONFIG.markerWidthMeters },
        ],
        domOverlay: { root: document.getElementById('hud') },
      });
      activeTrackedBitmap = markerBitmap;
      imageTrackingEnabled =
        typeof session.getTrackedImageScores === 'function' ||
        Boolean(session.enabledFeatures && session.enabledFeatures.has('image-tracking'));
    } catch {
      markerBitmap.close?.();
      markerBitmap = null;
    }
  }

  if (!session) {
    session = await navigator.xr.requestSession('immersive-ar', {
      requiredFeatures: ['hit-test'],
      optionalFeatures: ['dom-overlay'],
      domOverlay: { root: document.getElementById('hud') },
    });
  }

  currentSession = session;
  autoPlaced = false;
  firstHitTime = 0;
  markerLocked = false;
  trackedBar.visible = false;
  previewBar.visible = false;
  arButton.textContent = 'Exit AR';
  markerBtn.hidden = true;
  rotateBtn.hidden = false;
  clearBtn.hidden = false;
  hint.textContent = imageTrackingEnabled
    ? 'Image tracking active — point camera at marker at extinguisher base'
    : 'Floor hit-test active — aim yellow ring at extinguisher base (enable #webxr-incubations for image tracking)';

  session.addEventListener('end', () => {
    currentSession = null;
    hitTestSource = null;
    hitTestSourceRequested = false;
    autoPlaced = false;
    firstHitTime = 0;
    markerLocked = false;
    imageTrackingEnabled = false;
    if (activeTrackedBitmap) {
      activeTrackedBitmap.close?.();
      activeTrackedBitmap = null;
    }
    trackedBar.visible = false;
    reticle.visible = false;
    previewBar.visible = true;
    arButton.textContent = 'Enter AR';
    markerBtn.hidden = false;
    rotateBtn.hidden = true;
    clearBtn.hidden = true;
    hint.textContent = 'AR session ended';
  });

  renderer.xr.setReferenceSpaceType('local');
  await renderer.xr.setSession(session);
}

if (navigator.xr) {
  navigator.xr.isSessionSupported('immersive-ar').then((supported) => {
    if (supported) {
      arButton.addEventListener('click', startArSession);
    } else {
      arButton.disabled = true;
      arButton.textContent = 'WebXR AR Not Supported';
      hint.textContent = 'Open on Android Chrome over HTTPS for live floor AR';
    }
  });
} else {
  arButton.disabled = true;
  arButton.textContent = 'WebXR Unavailable';
  hint.textContent = 'WebXR requires HTTPS and a supported mobile browser';
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

renderer.setAnimationLoop((timestamp, frame) => {
  if (frame) {
    const referenceSpace = renderer.xr.getReferenceSpace();
    const session = renderer.xr.getSession();

    if (!hitTestSourceRequested && session) {
      session.requestReferenceSpace('viewer').then((viewerSpace) => {
        session.requestHitTestSource({ space: viewerSpace }).then((source) => {
          hitTestSource = source;
        });
      });
      hitTestSourceRequested = true;
    }

    // 1. WebXR Image Tracking: snap far edge onto tracked marker and aim near edge toward camera
    let trackedNow = false;
    if (referenceSpace && typeof frame.getImageTrackingResults === 'function') {
      const results = frame.getImageTrackingResults();
      for (const result of results) {
        if (result.trackingState === 'tracked') {
          const pose = frame.getPose(result.imageSpace, referenceSpace);
          if (pose) {
            const p = pose.transform.position;
            _markerPos.set(p.x, p.y, p.z);
            alignBarFromEdgeTowardCamera(trackedBar, _markerPos);
            trackedBar.visible = true;
            reticle.visible = false;
            trackedNow = true;
            if (!markerLocked) {
              markerLocked = true;
              hint.textContent = 'Marker locked — bar anchored at marker toward camera';
            }
            break;
          }
        }
      }
    }

    // 2. Fallback to floor hit-test when marker is not actively tracked
    if (!trackedNow) {
      trackedBar.visible = false;
      if (markerLocked) {
        markerLocked = false;
        hint.textContent = imageTrackingEnabled
          ? 'Marker lost — move back over marker or aim at floor'
          : 'Aim yellow ring at extinguisher base — auto-places in 1.2s';
      }

      if (hitTestSource && referenceSpace) {
        const hits = frame.getHitTestResults(hitTestSource);
        if (hits.length > 0) {
          const pose = hits[0].getPose(referenceSpace);
          if (pose) {
            reticle.visible = true;
            reticle.matrix.fromArray(pose.transform.matrix);

            if (!autoPlaced && !imageTrackingEnabled) {
              if (firstHitTime === 0) {
                firstHitTime = timestamp;
              } else if (timestamp - firstHitTime >= 1200) {
                autoPlaced = true;
                const farPoint = new THREE.Vector3().setFromMatrixPosition(reticle.matrix);
                placeBarTowardCamera(farPoint);
              }
            }
          }
        } else {
          reticle.visible = false;
          firstHitTime = 0;
        }
      }
    }
  } else {
    previewBar.rotation.y = currentRotationRad + Math.sin(timestamp * 0.0005) * 0.12;
  }

  renderer.render(scene, camera);
});
`;

  const metalBarJs = `import * as THREE from 'three';

function createBrushedBumpTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y++) {
    const shade = 112 + Math.floor(Math.random() * 34);
    ctx.fillStyle = \`rgb(\${shade},\${shade},\${shade})\`;
    ctx.fillRect(0, y, 512, 1);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createContactShadowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(128, 64, 10, 128, 64, 120);
  grad.addColorStop(0, 'rgba(0,0,0,0.62)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.28)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save();
  ctx.scale(1, 0.56);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 228);
  ctx.restore();
  return new THREE.CanvasTexture(canvas);
}

const bumpTex = createBrushedBumpTexture();
const shadowTex = createContactShadowTexture();

/**
 * Builds a beveled machined metal bar pivoted at bottom-center (y = 0)
 * so it sits flush on the floor plane detected by WebXR hit-testing.
 */
export function createMetalBarGroup(cfg) {
  const group = new THREE.Group();
  const { length, width, height, bevel } = cfg;

  const innerW = Math.max(0.012, width - bevel * 2);
  const innerH = Math.max(0.008, height - bevel * 2);
  const coreLen = Math.max(0.04, length - bevel * 2);

  const shape = new THREE.Shape();
  const hw = innerW / 2;
  const hh = innerH / 2;
  shape.moveTo(-hw, -hh);
  shape.lineTo(hw, -hh);
  shape.lineTo(hw, hh);
  shape.lineTo(-hw, hh);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: coreLen,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 1,
  });
  geo.translate(0, 0, -coreLen / 2);
  geo.rotateY(Math.PI / 2);
  geo.computeBoundingBox();
  geo.translate(0, -geo.boundingBox.min.y, 0);

  // Lightweight MeshStandardMaterial stays smooth on mobile Chrome GPUs
  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(cfg.color),
    metalness: cfg.metalness,
    roughness: cfg.roughness,
    bumpMap: bumpTex,
    bumpScale: 0.0007,
    envMapIntensity: 1.15,
  });

  const mesh = new THREE.Mesh(geo, mat);
  group.add(mesh);

  if (cfg.showContactShadow) {
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(length * 1.24, width * 1.85).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      }),
    );
    shadow.position.y = 0.001;
    group.add(shadow);
  }

  return group;
}
`;

  const markerJs = `/**
 * Generates a high-contrast, asymmetric AR-friendly square marker image
 * optimized for WebXR image-tracking feature extraction.
 */
export function generateMarkerDataUrl() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  // Crisp white quiet zone border
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, size, size);

  // Heavy outer dark frame
  ctx.fillStyle = '#111317';
  ctx.fillRect(36, 36, size - 72, size - 72);

  // Inner white field
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(68, 68, size - 136, size - 136);

  // Asymmetric 5x5 fiducial pattern for reliable pose orientation
  const pattern = [
    [1, 1, 0, 1, 1],
    [1, 0, 1, 0, 0],
    [0, 1, 1, 1, 0],
    [1, 1, 0, 1, 0],
    [0, 0, 1, 1, 1],
  ];
  const gridLeft = 106;
  const gridTop = 106;
  const cell = 60;

  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 5; col++) {
      if (pattern[row][col] === 1) {
        ctx.fillStyle = row === 2 && col === 2 ? '#d97706' : '#111317';
        ctx.fillRect(gridLeft + col * cell, gridTop + row * cell, cell, cell);
      }
    }
  }

  // Unique corner orientation triangles
  ctx.fillStyle = '#111317';
  ctx.beginPath();
  ctx.moveTo(68, 68);
  ctx.lineTo(122, 68);
  ctx.lineTo(68, 122);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#d97706';
  ctx.beginPath();
  ctx.moveTo(size - 68, 68);
  ctx.lineTo(size - 110, 68);
  ctx.lineTo(size - 68, 110);
  ctx.closePath();
  ctx.fill();

  return canvas.toDataURL('image/png');
}

export async function dataUrlToImageBitmap(src) {
  try {
    const res = await fetch(src);
    const blob = await res.blob();
    return await createImageBitmap(blob);
  } catch {
    return null;
  }
}
`;

  const readmeMd = `# Metal Bar AR (Three.js + WebXR)

Zero-build web AR app using **Three.js** and the **WebXR Device API** (\`immersive-ar\`, \`image-tracking\`, and \`hit-test\` fallback) to anchor a beveled **${alloy.name}** metal bar with its far edge touching your marker/target and its near edge pointing straight toward the phone camera.

## Current Configured Bar
- **Alloy**: ${alloy.name} (${alloy.grade})
- **Dimensions**: ${(config.dimensions.length * 100).toFixed(1)} cm × ${(config.dimensions.width * 100).toFixed(1)} cm × ${(config.dimensions.height * 100).toFixed(1)} cm
- **Roughness**: ${roughness} · **Metalness**: ${metalness}
- **Marker Width**: ${markerWidthCm.toFixed(1)} cm (\`${markerWidthMeters} m\`)

## How to Run
1. Serve this folder over **HTTPS** (required by WebXR), for example with Vite, Netlify, or \`npx serve\` behind a tunnel.
2. Open the URL in **Chrome on an ARCore-supported Android phone**.
3. **Optional — Enable WebXR Image Tracking:** Open \`chrome://flags/#webxr-incubations\`, enable it, and relaunch Chrome.
4. Tap **Marker PNG** to download and print the high-contrast target (configured at **${markerWidthCm.toFixed(1)} cm** wide), then place it flat on the floor touching the base of the fire extinguisher. To use a custom photo/target, save it alongside \`index.html\` as \`marker.png\`.
5. Tap **Enter AR** and point the camera at the marker. The bar locks its far edge onto the marker and aims toward the camera. If \`image-tracking\` is unavailable or the flag is off, the app automatically falls back to floor **hit-test** (aim the amber ring at the extinguisher base; it auto-places in 1.2s or on tap).
`;

  return [
    {
      path: 'main.js',
      name: 'main.js',
      language: 'javascript',
      description: 'Three.js scene, WebXR immersive-ar session with image-tracking, camera-aligned bar lock, and hit-test fallback.',
      content: mainJs,
    },
    {
      path: 'marker.js',
      name: 'marker.js',
      language: 'javascript',
      description: 'High-contrast asymmetric fiducial marker generator and ImageBitmap loader for WebXR image-tracking.',
      content: markerJs,
    },
    {
      path: 'metalBar.js',
      name: 'metalBar.js',
      language: 'javascript',
      description: 'Procedural beveled metal bar MeshStandardMaterial builder with brushed grain and contact shadow.',
      content: metalBarJs,
    },
    {
      path: 'index.html',
      name: 'index.html',
      language: 'html',
      description: 'Minimal importmap entry point with DOM Overlay HUD for Enter AR, Marker PNG, Rotate, and Clear.',
      content: indexHtml,
    },
    {
      path: 'README.md',
      name: 'README.md',
      language: 'markdown',
      description: 'WebXR image-tracking flag setup, printable marker guide, and mobile Chrome testing instructions.',
      content: readmeMd,
    },
  ];
}

