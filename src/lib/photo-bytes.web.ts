/** Web: the camera gives a data/blob URL. Re-encode as JPEG (the photo bucket accepts only JPEG). */
export async function photoBytes(uri: string): Promise<ArrayBuffer> {
  const blob = await (await fetch(uri)).blob();
  if (blob.type === 'image/jpeg') return blob.arrayBuffer();

  const img = await createImageBitmap(blob);
  const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(img.width * scale);
  canvas.height = Math.round(img.height * scale);
  canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
  const jpeg = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('jpeg encode failed'))), 'image/jpeg', 0.7),
  );
  return jpeg.arrayBuffer();
}
