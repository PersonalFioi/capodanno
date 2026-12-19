// Ridimensiona e comprime le foto nel browser prima del caricamento:
// così 1 GB di spazio basta per qualche migliaio di foto.

async function decode(file) {
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.decoding = 'async';
      img.src = url;
      await img.decode();
      return img;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

function toBlob(canvas, quality, type = 'image/jpeg') {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Compressione non riuscita'))), type, quality));
}

async function draw(src, w0, h0, scale, quality, type) {
  const w = Math.max(1, Math.round(w0 * scale));
  const h = Math.max(1, Math.round(h0 * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, 0, 0, w, h);
  return { blob: await toBlob(canvas, quality, type), w, h };
}

// Restituisce la foto grande (lato lungo max `max` px) e la miniatura (lato corto ~420 px).
// Con `png: true` (icone e loghi piccoli) tiene la trasparenza invece di passare a JPG.
export async function prepareImage(file, { max = 2048, quality = 0.82, thumbShort = 420, thumbQuality = 0.74, png = false } = {}) {
  if (!/^image\//.test(file.type) && !/\.(jpe?g|png|webp|heic|heif)$/i.test(file.name)) {
    throw new Error(`${file.name}: non è un'immagine`);
  }
  let src;
  try {
    src = await decode(file);
  } catch {
    throw new Error(`${file.name}: formato non leggibile da questo browser (prova a salvarla come JPG)`);
  }
  const w0 = src.width, h0 = src.height;
  const type = png ? 'image/png' : 'image/jpeg';
  const full = await draw(src, w0, h0, Math.min(1, max / Math.max(w0, h0)), quality, type);
  const thumb = await draw(src, w0, h0, Math.min(1, thumbShort / Math.min(w0, h0)), thumbQuality, type);
  src.close?.();
  return { full: full.blob, thumb: thumb.blob, width: full.w, height: full.h, size: full.blob.size + thumb.blob.size };
}
