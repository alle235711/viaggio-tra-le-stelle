/** Caricamento della mappa di profondità (PNG RGB) e dei metadati del ritaglio. */
export interface DepthMeta { id: string; cropX0: number; cropY0: number; cropSize: number; depthSize: number; inflateRadius: number; imageWidth: number; imageHeight: number }
export interface DepthMap { meta: DepthMeta; size: number; rgba: Uint8ClampedArray }

export async function loadDepth(pngUrl: string, metaUrl: string): Promise<DepthMap> {
  const [meta, blob] = await Promise.all([
    fetch(metaUrl).then((r) => r.json() as Promise<DepthMeta>),
    fetch(pngUrl).then((r) => r.blob()),
  ]);
  const bmp = await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const c = document.createElement('canvas');
  c.width = bmp.width; c.height = bmp.height;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(bmp, 0, 0);
  const img = ctx.getImageData(0, 0, bmp.width, bmp.height);
  return { meta, size: bmp.width, rgba: img.data };
}
