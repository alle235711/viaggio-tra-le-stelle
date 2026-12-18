/**
 * Ritaglio ad alta risoluzione come texture: si compone dai STESSI tasselli DZI che mostra OpenSeadragon
 * (livello massimo, 1 texel = 1 pixel dell'immagine originale), così il fotogramma coincide pixel per pixel.
 */
export interface DziMeta { width: number; height: number; tileSize: number; overlap: number; format: string; maxLevel: number; filesBase: string }

export async function loadDziMeta(dziUrl: string): Promise<DziMeta> {
  const xml = await (await fetch(dziUrl)).text();
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const img = doc.getElementsByTagName('Image')[0];
  const size = doc.getElementsByTagName('Size')[0];
  const width = Number(size.getAttribute('Width')), height = Number(size.getAttribute('Height'));
  return {
    width, height,
    tileSize: Number(img.getAttribute('TileSize')),
    overlap: Number(img.getAttribute('Overlap')),
    format: img.getAttribute('Format') ?? 'jpg',
    maxLevel: Math.ceil(Math.log2(Math.max(width, height))),
    filesBase: dziUrl.replace(/\.(dzi|xml)$/, '_files'),
  };
}

const loadImage = (url: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const im = new Image();
    im.onload = () => resolve(im);
    im.onerror = () => reject(new Error(`tassello non caricato: ${url}`));
    im.src = url;
  });

/** Compone il quadrato [x0, x0+size) × [y0, y0+size) del livello massimo. */
export async function buildCropCanvas(meta: DziMeta, x0: number, y0: number, size: number): Promise<HTMLCanvasElement> {
  const { tileSize: ts, overlap: ov, maxLevel, filesBase, format } = meta;
  const canvas = document.createElement('canvas');
  canvas.width = size; canvas.height = size;
  const ctx = canvas.getContext('2d', { alpha: false })!;
  ctx.imageSmoothingEnabled = false;
  const c0 = Math.floor(x0 / ts), c1 = Math.floor((x0 + size - 1) / ts);
  const r0 = Math.floor(y0 / ts), r1 = Math.floor((y0 + size - 1) / ts);
  const jobs: Promise<void>[] = [];
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
    jobs.push(loadImage(`${filesBase}/${maxLevel}/${c}_${r}.${format}`).then((im) => {
      // il tassello include `overlap` px del vicino a sinistra/in alto (se esiste)
      const tx = c * ts - (c > 0 ? ov : 0);
      const ty = r * ts - (r > 0 ? ov : 0);
      ctx.drawImage(im, tx - x0, ty - y0);
    }));
  }
  await Promise.all(jobs);
  return canvas;
}
