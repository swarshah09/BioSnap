// Client-side photo quality HINTS (not AI): brightness and blur are estimated from a small greyscale copy.
// They only tell the user to retake a poor photo; they never change an analysis result.
export interface QualityHint {
  dark: boolean;
  blurry: boolean;
  brightness: number;
  sharpness: number;
}

export function photoQuality(img: CanvasImageSource, w: number, h: number): QualityHint {
  const W = 160;
  const H = Math.max(1, Math.round((h / w) * W));
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) return { dark: false, blurry: false, brightness: 0, sharpness: 0 };
  ctx.drawImage(img, 0, 0, W, H);
  const { data } = ctx.getImageData(0, 0, W, H);
  const g = new Float32Array(W * H);
  let sum = 0;
  for (let i = 0; i < W * H; i++) {
    g[i] = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
    sum += g[i];
  }
  const brightness = sum / (W * H);
  // variance of the Laplacian: low value => few sharp edges => likely blurry
  let acc = 0,
    accSq = 0,
    n = 0;
  for (let y = 1; y < H - 1; y++)
    for (let x = 1; x < W - 1; x++) {
      const i = y * W + x;
      const lap = 4 * g[i] - g[i - 1] - g[i + 1] - g[i - W] - g[i + W];
      acc += lap;
      accSq += lap * lap;
      n++;
    }
  const sharpness = accSq / n - (acc / n) ** 2;
  return {
    dark: brightness < 55,
    blurry: sharpness < 40,
    brightness: Math.round(brightness),
    sharpness: Math.round(sharpness),
  };
}

/** Downscale to <=1600px and re-encode as JPEG so uploads stay small (the API re-compresses and strips metadata too). */
export async function compress(source: CanvasImageSource, w: number, h: number): Promise<Blob> {
  const scale = Math.min(1, 1600 / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.round(w * scale);
  c.height = Math.round(h * scale);
  c.getContext('2d')!.drawImage(source, 0, 0, c.width, c.height);
  return new Promise((res, rej) =>
    c.toBlob((b) => (b ? res(b) : rej(new Error('encode'))), 'image/jpeg', 0.85),
  );
}

export async function fileToBitmap(file: File): Promise<{ bmp: ImageBitmap; w: number; h: number }> {
  const bmp = await createImageBitmap(file);
  return { bmp, w: bmp.width, h: bmp.height };
}
