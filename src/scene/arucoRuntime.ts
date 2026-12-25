// Vite raw imports execute js-aruco2 UMD/CommonJS scripts inside an isolated scope
import cvSource from 'js-aruco2/src/cv.js?raw';
import svdSource from 'js-aruco2/src/svd.js?raw';
import arucoSource from 'js-aruco2/src/aruco.js?raw';
import positSource from 'js-aruco2/src/posit1.js?raw';
import dict4x4Source from 'js-aruco2/src/dictionaries/aruco_4x4_1000.js?raw';
import dict5x5Source from 'js-aruco2/src/dictionaries/aruco_5x5_1000.js?raw';
import dict6x6Source from 'js-aruco2/src/dictionaries/aruco_6x6_1000.js?raw';

export type ArucoDictId =
  | 'ARUCO_4X4_1000'
  | 'ARUCO_5X5_1000'
  | 'ARUCO_6X6_1000'
  | 'ARUCO'
  | 'ARUCO_MIP_36h12';

export interface ArucoDictOption {
  id: ArucoDictId;
  label: string;
  shortLabel: string;
  maxHammingDistance: number;
}

export const ARUCO_DICT_OPTIONS: ArucoDictOption[] = [
  { id: 'ARUCO_4X4_1000', label: 'OpenCV 4×4 (DICT_4X4_50/1000)', shortLabel: '4×4', maxHammingDistance: 2 },
  { id: 'ARUCO_5X5_1000', label: 'OpenCV 5×5 (DICT_5X5_50/1000)', shortLabel: '5×5', maxHammingDistance: 3 },
  { id: 'ARUCO_6X6_1000', label: 'OpenCV 6×6 (DICT_6X6_50/1000)', shortLabel: '6×6', maxHammingDistance: 4 },
  { id: 'ARUCO', label: 'Classic ArUco 5×5', shortLabel: 'Classic', maxHammingDistance: 3 },
  { id: 'ARUCO_MIP_36h12', label: 'ArUco MIP 36h12 (6×6)', shortLabel: 'MIP', maxHammingDistance: 8 },
];

export interface ArucoCorner {
  x: number;
  y: number;
}

export interface DetectedArucoMarker {
  id: number;
  corners: [ArucoCorner, ArucoCorner, ArucoCorner, ArucoCorner];
  hammingDistance: number;
}

export interface ArucoCameraPose {
  /** Marker center in Three.js camera-local coordinates (+X right, +Y up, -Z forward). */
  x: number;
  y: number;
  z: number;
  /** Straight-line distance in meters from camera to marker center. */
  distance: number;
}

interface InternalAR {
  DICTIONARIES: Record<string, { nBits: number; tau: number | null; codeList: unknown[] }>;
  Dictionary: new (name: string) => {
    codeList: string[];
    markSize: number;
    dicName: string;
    tau: number;
  };
  Detector: new (cfg: { dictionaryName: string; maxHammingDistance?: number }) => {
    detect: (img: ImageData) => DetectedArucoMarker[];
  };
}

interface InternalPOS {
  Posit: new (modelSize: number, focalLength: number) => {
    pose: (pts: Array<{ x: number; y: number }>) => {
      bestTranslation: [number, number, number];
      bestRotation: number[][];
      bestError: number;
    };
  };
}

interface ArucoEngine {
  AR: InternalAR;
  POS: InternalPOS;
}

let cachedEngine: ArucoEngine | null = null;
const detectorCache = new Map<ArucoDictId, InstanceType<InternalAR['Detector']>>();
const dictCache = new Map<ArucoDictId, InstanceType<InternalAR['Dictionary']>>();

function evalInScope(code: string, scope: Record<string, unknown>, req: (id: string) => unknown) {
  const fn = new Function('require', code);
  fn.call(scope, req);
}

function getEngine(): ArucoEngine {
  if (cachedEngine) return cachedEngine;

  const scope: Record<string, unknown> = {};
  const req = (id: string) => {
    if (id === './cv') return { CV: scope.CV };
    if (id === './svd') return { SVD: scope.SVD };
    if (id === './aruco' || id === '../aruco') return { AR: scope.AR };
    throw new Error(`Unexpected js-aruco2 require: ${id}`);
  };

  evalInScope(cvSource, scope, req);
  evalInScope(svdSource, scope, req);
  evalInScope(arucoSource, scope, req);
  evalInScope(positSource, scope, req);
  evalInScope(dict4x4Source, scope, req);
  evalInScope(dict5x5Source, scope, req);
  evalInScope(dict6x6Source, scope, req);

  const AR = scope.AR as InternalAR;
  const POS = scope.POS as InternalPOS;

  // Set explicit tau so js-aruco2 skips the slow O(N^2) tau calculation on mobile CPUs
  if (AR.DICTIONARIES.ARUCO_4X4_1000) AR.DICTIONARIES.ARUCO_4X4_1000.tau = 2;
  if (AR.DICTIONARIES.ARUCO_5X5_1000) AR.DICTIONARIES.ARUCO_5X5_1000.tau = 3;
  if (AR.DICTIONARIES.ARUCO_6X6_1000) AR.DICTIONARIES.ARUCO_6X6_1000.tau = 4;

  cachedEngine = { AR, POS };
  return cachedEngine;
}

function getDictionary(dictId: ArucoDictId) {
  let dict = dictCache.get(dictId);
  if (!dict) {
    const { AR } = getEngine();
    dict = new AR.Dictionary(dictId);
    dictCache.set(dictId, dict);
  }
  return dict;
}

function getDetector(dictId: ArucoDictId) {
  let detector = detectorCache.get(dictId);
  if (!detector) {
    const { AR } = getEngine();
    const spec = ARUCO_DICT_OPTIONS.find((d) => d.id === dictId);
    detector = new AR.Detector({
      dictionaryName: dictId,
      maxHammingDistance: spec?.maxHammingDistance ?? 2,
    });
    detectorCache.set(dictId, detector);
  }
  return detector;
}

/**
 * Generates a pixel-crisp, standard ArUco PNG data URL using the exact
 * dictionary code bits that the detector decodes.
 */
export function generateArucoMarkerDataUrl(
  dictId: ArucoDictId = 'ARUCO_4X4_1000',
  markerId = 0,
  sizePx = 512,
): string {
  const dict = getDictionary(dictId);
  const safeId = Math.max(0, Math.min(dict.codeList.length - 1, Math.floor(markerId)));
  const bits = dict.codeList[safeId];
  const innerSize = dict.markSize - 2; // e.g. 4 for 4x4
  const totalCells = innerSize + 4; // 1 quiet white + 1 black border + inner + 1 black border + 1 quiet white

  const canvas = document.createElement('canvas');
  canvas.width = sizePx;
  canvas.height = sizePx;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  const cellPx = sizePx / totalCells;

  // Outer pure white quiet zone
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, sizePx, sizePx);

  // Solid black border (innerSize + 2)
  ctx.fillStyle = '#000000';
  ctx.fillRect(
    Math.floor(cellPx),
    Math.floor(cellPx),
    Math.ceil(cellPx * (innerSize + 2)),
    Math.ceil(cellPx * (innerSize + 2)),
  );

  // White data bits ('1' = white, '0' = black per OpenCV & js-aruco2 convention)
  ctx.fillStyle = '#ffffff';
  for (let row = 0; row < innerSize; row++) {
    for (let col = 0; col < innerSize; col++) {
      if (bits[row * innerSize + col] === '1') {
        const x = Math.floor((col + 2) * cellPx);
        const y = Math.floor((row + 2) * cellPx);
        const w = Math.ceil((col + 3) * cellPx) - x;
        const h = Math.ceil((row + 3) * cellPx) - y;
        ctx.fillRect(x, y, w, h);
      }
    }
  }

  return canvas.toDataURL('image/png');
}

/**
 * Runs ArUco detection on an ImageData frame (recommended max width ~480px for 60 FPS mobile UX).
 */
export function detectArucoMarkers(
  imageData: ImageData,
  dictId: ArucoDictId = 'ARUCO_4X4_1000',
): DetectedArucoMarker[] {
  const detector = getDetector(dictId);
  return detector.detect(imageData);
}

/**
 * Estimates 3D marker center position in Three.js camera-local coordinates
 * using POSIT from js-aruco2.
 */
export function estimateArucoMarkerPose(
  corners: [ArucoCorner, ArucoCorner, ArucoCorner, ArucoCorner],
  frameWidth: number,
  frameHeight: number,
  markerWidthMeters: number,
  verticalFovDeg = 60,
): ArucoCameraPose | null {
  const { POS } = getEngine();
  const fovRad = (verticalFovDeg * Math.PI) / 180;
  const focalLengthPx = (frameHeight * 0.5) / Math.tan(fovRad * 0.5);

  const halfW = frameWidth * 0.5;
  const halfH = frameHeight * 0.5;
  const centered = corners.map((c) => ({
    x: c.x - halfW,
    y: halfH - c.y,
  }));

  const posit = new POS.Posit(Math.max(0.03, markerWidthMeters), focalLengthPx);
  const result = posit.pose(centered);
  const t = result?.bestTranslation;
  if (!t || !Number.isFinite(t[0]) || !Number.isFinite(t[1]) || !Number.isFinite(t[2])) {
    return null;
  }

  // POSIT returns +Z pointing away from camera; Three.js camera looks down -Z
  const x = t[0];
  const y = t[1];
  const z = -Math.abs(t[2]);
  const distance = Math.hypot(x, y, z);
  if (distance < 0.08 || distance > 8.0) {
    return null;
  }
  return { x, y, z, distance };
}
