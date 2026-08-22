export async function resizePng(file) {
  if (!file || file.type !== 'image/png') throw new Error('Choose a PNG image.');
  if (file.size > 12 * 1024 * 1024) throw new Error('Choose a PNG smaller than 12 MB.');
  const bitmap = await createImageBitmap(file), size = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement('canvas'); canvas.width=320;canvas.height=320;
  const context=canvas.getContext('2d');context.drawImage(bitmap,(bitmap.width-size)/2,(bitmap.height-size)/2,size,size,0,0,320,320);bitmap.close?.();
  return canvas.toDataURL('image/png');
}
