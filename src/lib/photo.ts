/**
 * Réduit une photo (appareil photo ou galerie) à 480 × 360, recadrée au centre,
 * en JPEG d'environ 30 à 60 Ko : assez léger pour être rangé dans Firestore (gratuit).
 */
export async function compressPhoto(file: Blob, width = 480, height = 360): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.max(width / bitmap.width, height / bitmap.height);
  const sw = width / scale;
  const sh = height / scale;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Photo illisible sur cet appareil.');
  ctx.drawImage(bitmap, (bitmap.width - sw) / 2, (bitmap.height - sh) / 2, sw, sh, 0, 0, width, height);
  bitmap.close();
  let quality = 0.8;
  let url = canvas.toDataURL('image/jpeg', quality);
  while (url.length > 90_000 && quality > 0.45) {
    quality -= 0.1;
    url = canvas.toDataURL('image/jpeg', quality);
  }
  return url;
}

/** Octets d'une photo enregistrée (data URL), pour la sauvegarde. */
export function photoBytes(dataUrl: string): Uint8Array | null {
  const m = dataUrl.match(/^data:image\/[a-z]+;base64,(.+)$/);
  if (!m) return null;
  const bin = atob(m[1]);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
