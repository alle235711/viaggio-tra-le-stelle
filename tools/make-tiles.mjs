#!/usr/bin/env node
/**
 * Genera i tasselli deep-zoom (DZI, WebP) di una foto grande.
 *
 *   node tools/make-tiles.mjs <immagine.tif> <cartella-uscita> [nome=pilastri] [qualità=74] [lato-tassello=512]
 *
 * Il lato del tassello non cambia i pixel, solo il numero di file: 512 per il repository (caricamento
 * progressivo fine), 1024 per un'anteprima caricata come pochi file.
 *
 * L'immagine sorgente (weic2216b.tif, 163 MB) NON sta nel repository: si scarica da
 * https://esawebb.org/images/weic2216b/ (vedi SOURCES.md). I tasselli generati, invece, sì.
 */
import sharp from 'sharp';
import { mkdirSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const [src, outDir, name = 'pilastri', q = '74', ts = '512'] = process.argv.slice(2);
if (!src || !outDir) {
  console.error('uso: node tools/make-tiles.mjs <immagine> <cartella-uscita> [nome] [qualità] [lato-tassello]');
  process.exit(1);
}
mkdirSync(outDir, { recursive: true });
rmSync(join(outDir, `${name}.dzi`), { force: true });
rmSync(join(outDir, `${name}.xml`), { force: true });
rmSync(join(outDir, `${name}_files`), { recursive: true, force: true });

sharp.cache(false);
const t0 = Date.now();
const info = await sharp(src, { limitInputPixels: false, sequentialRead: true })
  .webp({ quality: Number(q), effort: 5, smartSubsample: true })
  // overlap 1: evita le cuciture fra tasselli quando OpenSeadragon li ridimensiona.
  .tile({ size: Number(ts), overlap: 1, layout: 'dz', depth: undefined })
  .toFile(join(outDir, `${name}.dz`));
console.log('fatto in', ((Date.now() - t0) / 1000).toFixed(0), 's', info);
// Il descrittore si chiama .xml (la specifica DZI lo ammette): l'hosting degli artefatti risponde 415 a .dzi.
renameSync(join(outDir, `${name}.dzi`), join(outDir, `${name}.xml`));
rmSync(join(outDir, `${name}_files`, 'vips-properties.xml'), { force: true });
