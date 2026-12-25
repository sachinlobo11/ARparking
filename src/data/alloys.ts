import type { AlloyId, AlloySpec } from '../types/ar';

export const ALLOYS: AlloySpec[] = [
  {
    id: 'steel',
    name: 'Brushed Steel',
    grade: '316L Stainless',
    color: '#c8ced6',
    edgeColor: '#e2e7ee',
    stampColor: '#5c6470',
    rgbFloat: [0.78, 0.81, 0.84],
    metalness: 0.96,
    defaultRoughness: 0.24,
    anisotropy: 0.72,
    densityGcm3: 8.0,
    swatchGradient: 'linear-gradient(135deg, #dfe4ea 0%, #98a2ad 52%, #d2d8e0 100%)',
  },
  {
    id: 'aluminum',
    name: 'Raw Aluminum',
    grade: '6061-T6 Billet',
    color: '#d8dee4',
    edgeColor: '#eef2f6',
    stampColor: '#6d7785',
    rgbFloat: [0.85, 0.87, 0.9],
    metalness: 0.94,
    defaultRoughness: 0.19,
    anisotropy: 0.65,
    densityGcm3: 2.7,
    swatchGradient: 'linear-gradient(135deg, #eef2f5 0%, #b4bec8 50%, #dce2e8 100%)',
  },
  {
    id: 'titanium',
    name: 'Titanium',
    grade: 'Grade 5 Ti-6Al-4V',
    color: '#93969a',
    edgeColor: '#bcbec2',
    stampColor: '#484a4f',
    rgbFloat: [0.58, 0.59, 0.6],
    metalness: 0.93,
    defaultRoughness: 0.3,
    anisotropy: 0.78,
    densityGcm3: 4.43,
    swatchGradient: 'linear-gradient(135deg, #b5b8bc 0%, #6d7176 52%, #9a9da2 100%)',
  },
  {
    id: 'brass',
    name: 'Brushed Brass',
    grade: 'C36000 Free-Cut',
    color: '#d4af5e',
    edgeColor: '#eccf89',
    stampColor: '#6c5627',
    rgbFloat: [0.83, 0.69, 0.37],
    metalness: 0.96,
    defaultRoughness: 0.23,
    anisotropy: 0.7,
    densityGcm3: 8.5,
    swatchGradient: 'linear-gradient(135deg, #ecd08c 0%, #a88332 52%, #d8b464 100%)',
  },
  {
    id: 'copper',
    name: 'Copper',
    grade: 'C11000 ETP',
    color: '#c97e5d',
    edgeColor: '#e4a486',
    stampColor: '#693b28',
    rgbFloat: [0.79, 0.49, 0.36],
    metalness: 0.96,
    defaultRoughness: 0.22,
    anisotropy: 0.68,
    densityGcm3: 8.96,
    swatchGradient: 'linear-gradient(135deg, #e5a587 0%, #995234 52%, #cb8160 100%)',
  },
];

export const ALLOY_MAP: Record<AlloyId, AlloySpec> = ALLOYS.reduce(
  (acc, alloy) => {
    acc[alloy.id] = alloy;
    return acc;
  },
  {} as Record<AlloyId, AlloySpec>,
);

export function computeBarMassKg(
  dimensions: { length: number; width: number; height: number },
  alloyId: AlloyId,
): number {
  const alloy = ALLOY_MAP[alloyId];
  const volumeCm3 =
    dimensions.length * 100 * (dimensions.width * 100) * (dimensions.height * 100);
  // Small deduction (~1.8%) for chamfered bevels
  return (volumeCm3 * 0.982 * alloy.densityGcm3) / 1000;
}
