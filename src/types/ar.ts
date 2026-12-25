export type AlloyId = 'steel' | 'aluminum' | 'titanium' | 'brass' | 'copper';

export interface AlloySpec {
  id: AlloyId;
  name: string;
  grade: string;
  color: string;
  edgeColor: string;
  stampColor: string;
  rgbFloat: [number, number, number];
  metalness: number;
  defaultRoughness: number;
  anisotropy: number;
  densityGcm3: number;
  swatchGradient: string;
}

export interface BarDimensions {
  /** Length along local X axis in meters (default 0.60 m = 60 cm) */
  length: number;
  /** Width along local Z axis in meters (default 0.10 m = 10 cm) */
  width: number;
  /** Thickness/height along local Y axis in meters (default 0.05 m = 5 cm) */
  height: number;
}

export interface BarConfig {
  alloyId: AlloyId;
  dimensions: BarDimensions;
  roughness: number;
  showPlaneGrid: boolean;
  showFeaturePoints: boolean;
  showContactShadow: boolean;
  showHalfCircle: boolean;
  arcRadiusM: number;
  arcDirection: 'left' | 'right';
  arcFacing: 'front' | 'rear';
  carWidthM: number;
  wheelbaseM: number;
  maxAnchors: number;
}

export interface PlacedBar {
  id: string;
  label: string;
  x: number;
  y?: number;
  z: number;
  rotationY: number; // radians
  alloyId: AlloyId;
  dimensions: BarDimensions;
  roughness: number;
  placedAt: number;
}

export type InteractionMode = 'place' | 'move';

export type CameraPreset = 'hero' | 'top' | 'low' | 'orbit';

export interface KotlinProjectFile {
  path: string;
  name: string;
  language: 'kotlin' | 'javascript' | 'html' | 'xml' | 'gradle' | 'properties' | 'markdown';
  content: string;
  description: string;
}
