import { BoundingBox } from './types';

/**
 * Deep SORT Appearance Feature Extractor
 * Extracts a 48-dimensional L2-normalized spatial color histogram descriptor
 * (upper half + lower half, 8 bins per RGB channel) directly from the live frame pixels.
 * Enables re-identification after temporary occlusion or rapid crossings.
 */
export function extractAppearanceDescriptor(
  sourceCanvas: HTMLCanvasElement | null,
  bbox: BoundingBox
): Float32Array {
  const vec = new Float32Array(48);
  if (!sourceCanvas || sourceCanvas.width === 0 || sourceCanvas.height === 0) {
    return vec;
  }

  const ctx = sourceCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return vec;

  const sx = Math.max(0, Math.floor(bbox.x));
  const sy = Math.max(0, Math.floor(bbox.y));
  const sw = Math.min(sourceCanvas.width - sx, Math.max(4, Math.floor(bbox.width)));
  const sh = Math.min(sourceCanvas.height - sy, Math.max(4, Math.floor(bbox.height)));

  if (sw <= 1 || sh <= 1) return vec;

  try {
    const imgData = ctx.getImageData(sx, sy, sw, sh).data;
    // Subsample pixels cleanly to keep extraction < 0.3ms per detection
    const stepX = Math.max(1, Math.floor(sw / 16));
    const stepY = Math.max(1, Math.floor(sh / 16));
    const midY = Math.floor(sh / 2);

    for (let y = 0; y < sh; y += stepY) {
      const halfOffset = y < midY ? 0 : 24;
      for (let x = 0; x < sw; x += stepX) {
        const idx = (y * sw + x) * 4;
        const rBin = imgData[idx] >> 5; // 0..7
        const gBin = imgData[idx + 1] >> 5;
        const bBin = imgData[idx + 2] >> 5;
        vec[halfOffset + rBin] += 1;
        vec[halfOffset + 8 + gBin] += 1;
        vec[halfOffset + 16 + bBin] += 1;
      }
    }

    // L2 normalize
    let normSq = 0;
    for (let i = 0; i < vec.length; i++) {
      normSq += vec[i] * vec[i];
    }
    const norm = Math.sqrt(normSq);
    if (norm > 1e-6) {
      for (let i = 0; i < vec.length; i++) {
        vec[i] /= norm;
      }
    }
  } catch {
    // Ignore cross-origin or transient canvas read errors
  }

  return vec;
}

/**
 * Cosine distance in [0, 1] between two L2-normalized appearance descriptors.
 * 0 = identical visual appearance, 1 = completely dissimilar.
 */
export function cosineDistance(a: Float32Array, b: Float32Array): number {
  let dot = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
  }
  return Math.max(0, Math.min(1, 1 - dot));
}

/**
 * Exponential moving average update of a track's appearance gallery vector.
 */
export function blendDescriptors(
  prev: Float32Array,
  next: Float32Array,
  alpha = 0.25
): Float32Array {
  const out = new Float32Array(prev.length);
  let normSq = 0;
  for (let i = 0; i < prev.length; i++) {
    out[i] = prev[i] * (1 - alpha) + next[i] * alpha;
    normSq += out[i] * out[i];
  }
  const norm = Math.sqrt(normSq);
  if (norm > 1e-6) {
    for (let i = 0; i < out.length; i++) {
      out[i] /= norm;
    }
  }
  return out;
}
