import { generateArucoMarkerDataUrl, type ArucoDictId } from './arucoRuntime';

/**
 * Generates a real standard ArUco square marker image (OpenCV DICT_4X4_50/1000 ID 0 by default)
 * that is bit-for-bit compatible with both OpenCV ArUco detectors and js-aruco2.
 */
export function generateDefaultMarkerDataUrl(
  dictId: ArucoDictId = 'ARUCO_4X4_1000',
  markerId = 0,
): string {
  return generateArucoMarkerDataUrl(dictId, markerId, 512);
}

export async function dataUrlToImageBitmap(src: string): Promise<ImageBitmap | null> {
  try {
    const res = await fetch(src);
    const blob = await res.blob();
    return await createImageBitmap(blob);
  } catch {
    return null;
  }
}
