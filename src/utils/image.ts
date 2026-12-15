export function validateImageFile(file: File, maxMb = 5): { valid: boolean; error?: string } {
  const allowed = ['image/jpeg', 'image/png', 'image/webp'];
  if (!allowed.includes(file.type)) {
    return { valid: false, error: 'Please select a JPG, PNG, or WebP image.' };
  }
  if (file.size > maxMb * 1024 * 1024) {
    return { valid: false, error: `Image must be under ${maxMb} MB.` };
  }
  return { valid: true };
}

export async function compressImageToWebp(file: File, maxDimension = 1080): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return file;

  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  return new Promise((resolve) => {
    canvas.toBlob(
      (blob) => resolve(blob ?? file),
      'image/webp',
      0.82
    );
  });
}
