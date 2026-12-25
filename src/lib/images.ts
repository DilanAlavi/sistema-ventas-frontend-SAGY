/** Preparación de fotos en el navegador: así ocupan poco espacio en Supabase */
const MAX_SIDE = 1200;
const THUMB_SIDE = 320;
const MAX_BYTES = 290 * 1024;
const PDF_MAX = 3 * 1024 * 1024;

export interface PreparedFile {
  file: Blob;
  thumb: Blob | null;
  name: string;
}

function toJpeg(canvas: HTMLCanvasElement, quality: number) {
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('No se pudo preparar la foto'))), 'image/jpeg', quality),
  );
}

function draw(image: ImageBitmap, side: number) {
  const scale = Math.min(1, side / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const ctx = canvas.getContext('2d')!;
  // JPG no tiene transparencia: el fondo de un PNG queda blanco, no negro
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/** Foto → JPG de máximo 1200 px y menos de 300 KB, más una miniatura. El PDF va como está */
export async function prepareFile(file: File, allowPdf: boolean): Promise<PreparedFile> {
  if (file.type === 'application/pdf') {
    if (!allowPdf) throw new Error('Aquí solo se suben fotos (JPG o PNG)');
    if (file.size > PDF_MAX) throw new Error(`${file.name} pesa más de 3 MB. Redúcelo o súbelo como foto`);
    return { file, thumb: null, name: file.name };
  }
  let image: ImageBitmap;
  try {
    image = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error(`No se pudo abrir ${file.name}. Usa una foto JPG o PNG${allowPdf ? ', o un PDF' : ''}`);
  }
  try {
    let side = MAX_SIDE;
    let quality = 0.82;
    let blob = await toJpeg(draw(image, side), quality);
    while (blob.size > MAX_BYTES && side > 400) {
      if (quality > 0.55) quality -= 0.12;
      else side = Math.round(side * 0.8);
      blob = await toJpeg(draw(image, side), quality);
    }
    const thumb = await toJpeg(draw(image, THUMB_SIDE), 0.75);
    return { file: blob, thumb, name: `${file.name.replace(/\.[^.]+$/, '')}.jpg` };
  } finally {
    image.close();
  }
}
