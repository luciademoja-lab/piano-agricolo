// Prepares a photo before it leaves the phone: at most 1600 px on the long side, saved again as JPEG.
// Saving it again through a canvas also drops the EXIF data, GPS position of the house included.

const MAX_SIDE = 1600;

export async function preparePhoto(file: File): Promise<Blob> {
  if (!/^image\/(jpeg|png|webp|heic|heif)$/i.test(file.type) && !/\.(jpe?g|png|webp|heic|heif)$/i.test(file.name)) {
    throw new Error('Si possono pubblicare solo foto (JPEG, PNG o WebP).');
  }
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error('Non riesco a leggere questa foto. Prova a scattarla di nuovo o a sceglierne un\'altra.');
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(1, Math.round(bitmap.width * scale)), h = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Il browser non riesce a preparare la foto.');
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/jpeg', 0.85));
  if (!blob) throw new Error('Il browser non riesce a preparare la foto.');
  return blob;
}
