/* Shrinks photos in the browser before upload. Redrawing them as JPEG also
   drops the hidden data phones add, such as where the photo was taken. */

const FULL_PX = 1200;
const THUMB_PX = 480;

function draw(source, maxSide, quality) {
  const scale = Math.min(1, maxSide / Math.max(source.width, source.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(source.width * scale));
  canvas.height = Math.max(1, Math.round(source.height * scale));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('This photo could not be prepared.'))), 'image/jpeg', quality);
  });
}

export async function preparePhoto(file) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error('This browser cannot open that photo. Try a JPEG or PNG.');
  }
  try {
    return { full: await draw(bitmap, FULL_PX, 0.85), thumb: await draw(bitmap, THUMB_PX, 0.8) };
  } finally {
    bitmap.close();
  }
}
