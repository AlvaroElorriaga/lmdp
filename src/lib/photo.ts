import exifr from 'exifr';

/** Lee sitio y fecha de la foto y la reduce (al volver a dibujarla se borran los datos ocultos). */
export async function readPhoto(file: File) {
  let lat: number | null = null, lng: number | null = null, date: string | null = null;
  try {
    const gps = await exifr.gps(file);
    if (gps && isFinite(gps.latitude) && isFinite(gps.longitude)) { lat = gps.latitude; lng = gps.longitude; }
  } catch { /* sin GPS */ }
  try {
    const ex = await exifr.parse(file, ['DateTimeOriginal', 'CreateDate']);
    const d: Date | undefined = ex?.DateTimeOriginal ?? ex?.CreateDate;
    if (d instanceof Date && !isNaN(+d)) date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  } catch { /* sin fecha */ }
  const photo = await shrink(file, 1280, 0.74);
  return { lat, lng, date, photo };
}

export function shrink(file: File, max: number, q: number): Promise<string> {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k);
      c.height = Math.round(img.height * k);
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      res(c.toDataURL('image/jpeg', q));
    };
    img.onerror = () => rej(new Error('No se ha podido abrir la foto'));
    img.src = url;
  });
}
