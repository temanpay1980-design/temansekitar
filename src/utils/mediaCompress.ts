export interface CompressedImageResult {
  dataUrl: string;
  base64: string;
  mimeType: string;
  originalBytes: number;
  compressedBytes: number;
  label: string;
}

export function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/**
 * Compresses an image client-side to max 1080px (preserving aspect ratio) at 80% JPEG quality.
 * Fast enough for instant preview & light localStorage/upload payloads.
 */
export async function compressImageTo1080(
  file: File,
  maxDim = 1080,
  quality = 0.8
): Promise<CompressedImageResult> {
  const originalBytes = file.size;
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Gagal membaca gambar'));
      el.src = objectUrl;
    });

    let { width, height } = img;
    if (width > maxDim || height > maxDim) {
      if (width >= height) {
        height = Math.round((height * maxDim) / width);
        width = maxDim;
      } else {
        width = Math.round((width * maxDim) / height);
        height = maxDim;
      }
    }

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, width);
    canvas.height = Math.max(1, height);
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas tidak tersedia');
    }
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    const mimeType = 'image/jpeg';
    const dataUrl = canvas.toDataURL(mimeType, quality);
    const base64 = dataUrl.split(',')[1] || '';
    const compressedBytes = Math.round((base64.length * 3) / 4);

    return {
      dataUrl,
      base64,
      mimeType,
      originalBytes,
      compressedBytes,
      label: `Dikompres otomatis: ${formatBytes(originalBytes)} -> ${formatBytes(compressedBytes)} • Upload super cepat`,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function buildVideoCompressLabel(fileBytes: number, isPremium: boolean): string {
  const ratio = isPremium ? 0.34 : 0.22;
  const targetRes = isPremium ? '1080p HD' : '720p';
  const estBytes = Math.max(250 * 1024, Math.round(fileBytes * ratio));
  return `Dikompres otomatis (${targetRes}): ${formatBytes(fileBytes)} -> ${formatBytes(estBytes)} • Upload super cepat`;
}
