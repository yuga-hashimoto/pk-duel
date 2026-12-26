import { PHOTO } from '../core/social';

/** The middle of the picture as a small square JPEG, in base64. Re-drawing it also drops where and when it was taken. */
export async function squarePhoto(file: Blob): Promise<string> {
  const img = await createImageBitmap(file);
  try {
    const side = Math.min(img.width, img.height), canvas = document.createElement('canvas'); canvas.width = canvas.height = PHOTO.side;
    const g = canvas.getContext('2d')!; g.fillStyle = '#070b14'; g.fillRect(0, 0, PHOTO.side, PHOTO.side); g.imageSmoothingQuality = 'high';
    g.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, PHOTO.side, PHOTO.side);
    for (const quality of [0.85, 0.7, 0.55, 0.4]) { const data = canvas.toDataURL('image/jpeg', quality).split(',')[1]!; if ((data.length * 3) / 4 <= PHOTO.maxBytes) return data; }
    throw new Error('photo too large');
  } finally { img.close(); }
}
