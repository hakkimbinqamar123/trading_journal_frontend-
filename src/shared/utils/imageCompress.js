export const MAX_TRADE_IMAGES = 3;
export const TARGET_MAX_IMAGE_KB = 60;

export function formatFileSize(bytes) {
  const n = Number(bytes);
  if (!Number.isFinite(n) || n < 0) return '';
  if (n < 1024) return `${n} B`;
  const kb = n / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

function loadBitmapOrImage(file) {
  if (typeof createImageBitmap === 'function') {
    return createImageBitmap(file).then((bitmap) => ({
      width: bitmap.width,
      height: bitmap.height,
      draw: (ctx, w, h) => ctx.drawImage(bitmap, 0, 0, w, h),
      cleanup: () => bitmap.close?.(),
    }));
  }
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      resolve({
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        draw: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
        cleanup: () => URL.revokeObjectURL(url),
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Failed to decode image for compression.'));
    };
    img.src = url;
  });
}

function canvasToBlob(canvas, mimeType, quality) {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

function replaceExt(name, ext) {
  const base = String(name || 'screenshot').replace(/\.[^.]+$/, '');
  return `${base}.${ext}`;
}

/**
 * Compresses an image file in the browser via Canvas down to <= targetKb (default 60 KB)
 * before uploading/saving to the backend.
 */
export async function compressImageToLowKb(
  file,
  { targetKb = TARGET_MAX_IMAGE_KB, maxDimension = 1280, minDimension = 480 } = {}
) {
  if (!file) throw new Error('No image file provided.');
  const targetBytes = Math.max(10, targetKb) * 1024;
  const originalBytes = file.size || 0;

  let decoded;
  try {
    decoded = await loadBitmapOrImage(file);
  } catch {
    return {
      file,
      originalBytes,
      compressedBytes: originalBytes,
    };
  }

  try {
    const srcW = decoded.width || 1280;
    const srcH = decoded.height || 720;
    let scale = Math.min(1, maxDimension / Math.max(srcW, srcH));

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return { file, originalBytes, compressedBytes: originalBytes };
    }

    let bestBlob = null;
    let bestMime = 'image/webp';
    const qualities = [0.74, 0.58, 0.44, 0.32, 0.22];

    for (let pass = 0; pass < 4; pass += 1) {
      const w = Math.max(1, Math.round(srcW * scale));
      const h = Math.max(1, Math.round(srcH * scale));
      canvas.width = w;
      canvas.height = h;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
      decoded.draw(ctx, w, h);

      let activeFormat = 'image/webp';
      for (const q of qualities) {
        let blob = await canvasToBlob(canvas, activeFormat, q);
        if (activeFormat === 'image/webp' && (!blob || blob.type !== 'image/webp')) {
          activeFormat = 'image/jpeg';
          blob = await canvasToBlob(canvas, activeFormat, q);
        }
        if (!blob) continue;
        if (!bestBlob || blob.size < bestBlob.size) {
          bestBlob = blob;
          bestMime = blob.type || activeFormat;
        }
        if (blob.size <= targetBytes) {
          const ext = bestMime === 'image/jpeg' ? 'jpg' : 'webp';
          const outFile = new File([blob], replaceExt(file.name, ext), {
            type: bestMime,
            lastModified: Date.now(),
          });
          return {
            file: outFile,
            originalBytes,
            compressedBytes: outFile.size,
          };
        }
      }

      if (Math.max(w, h) <= minDimension) break;
      scale *= 0.76;
    }

    if (bestBlob && (bestBlob.size < originalBytes || originalBytes > targetBytes)) {
      const ext = bestMime === 'image/jpeg' ? 'jpg' : 'webp';
      const outFile = new File([bestBlob], replaceExt(file.name, ext), {
        type: bestMime,
        lastModified: Date.now(),
      });
      return {
        file: outFile,
        originalBytes,
        compressedBytes: outFile.size,
      };
    }

    return {
      file,
      originalBytes,
      compressedBytes: originalBytes,
    };
  } finally {
    decoded.cleanup?.();
  }
}
