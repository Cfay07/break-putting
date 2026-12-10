const SIZE = 160;
const QUALITY = 0.82;

/**
 * Opens a picked photo so it can be cropped. The image keeps its blob URL so the crop view can
 * show it; whoever is done with it calls `releaseImage`.
 */
export function loadImage(file: File): Promise<HTMLImageElement> {
  if (!file.type.startsWith('image/')) {
    return Promise.reject(new Error('Pick a photo file (JPG, PNG, or WebP).'));
  }
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      if (!img.naturalWidth || !img.naturalHeight) {
        URL.revokeObjectURL(url);
        reject(new Error('Could not read that photo.'));
      }
      else resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not read that photo.'));
    };
    img.src = url;
  });
}

export function releaseImage(img: HTMLImageElement): void {
  if (img.src.startsWith('blob:')) URL.revokeObjectURL(img.src);
}

/**
 * The square of the photo you framed, shrunk to a small JPEG data URL (about 8 to 14 KB) so it
 * works offline and rides along with account settings to every device.
 */
export function cropAvatar(img: HTMLImageElement, sx: number, sy: number, side: number): string {
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not process that photo.');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, side, side, 0, 0, SIZE, SIZE);
  return canvas.toDataURL('image/jpeg', QUALITY);
}
