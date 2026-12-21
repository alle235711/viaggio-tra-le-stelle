/**
 * Passaggio foto → 3D: l'ultimo fotogramma di OpenSeadragon e il primo di Three.js, allo STESSO s = s1,
 * devono essere lo stesso fotogramma (stessa foto, stessi pixel). Niente dissolvenza da nasconderci dietro:
 * se i due render differiscono, si vede.
 *
 * Si confrontano i pixel dello schermo (screenshot dell'intera pagina con HUD e puntini nascosti) in tre
 * formati: portatile con proiettore, telefono verticale e telefono orizzontale, anche con DPR 3.
 *
 * Soglie: i due motori filtrano la stessa texture ma non bit per bit (OSD usa il canvas 2D, Three il campionatore
 * della GPU): sulle stelle restano scarti di pochi livelli. Si chiede un errore medio piccolo e nessun pixel fuori scala.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { chromium, type Browser } from 'playwright-core';
import sharp from 'sharp';

const PORT = 4179;
const URL_ = `http://127.0.0.1:${PORT}/`;
/** Cerca un Chromium: variabile d'ambiente, poi la headless shell di Playwright, poi i browser di sistema. */
function findChromium(): string | undefined {
  const root = process.env.PLAYWRIGHT_BROWSERS_PATH ?? '/opt/pw-browsers';
  const shells = existsSync(root)
    ? readdirSync(root).filter((d) => d.startsWith('chromium_headless_shell-')).map((d) => `${root}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`)
    : [];
  return [process.env.CHROMIUM_PATH, ...shells, `${root}/chromium`, '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome'].find((p) => p && existsSync(p));
}
const chromePath = findChromium();

const VIEWS = [
  { name: 'portatile 1280x720 @1', width: 1280, height: 720, dpr: 1 },
  { name: 'telefono verticale 390x800 @3', width: 390, height: 800, dpr: 3 },
  { name: 'telefono orizzontale 844x390 @3', width: 844, height: 390, dpr: 3 },
];

let server: ChildProcess | null = null;
let browser: Browser | null = null;

async function waitForServer(): Promise<void> {
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(URL_)).ok) return; } catch { /* non ancora su */ }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('il server di anteprima non risponde');
}

beforeAll(async () => {
  if (!chromePath) return;
  server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort', '--host', '127.0.0.1'], { stdio: 'ignore', detached: true });
  await waitForServer();
  browser = await chromium.launch({
    executablePath: chromePath,
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl', '--no-sandbox'],
  });
});

afterAll(async () => {
  await browser?.close();
  if (server?.pid) { try { process.kill(-server.pid); } catch { /* già chiuso */ } } // tutto il gruppo, non solo npx
});

async function shotRaw(page: import('playwright-core').Page): Promise<{ data: Buffer; w: number; h: number }> {
  const png = await page.screenshot({ type: 'png' });
  const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height };
}

describe.skipIf(!chromePath)('passaggio foto → 3D (pixel)', () => {
  for (const v of VIEWS) {
    it(`${v.name}: ultimo fotogramma OSD = primo fotogramma Three`, async () => {
      const ctx = await browser!.newContext({ viewport: { width: v.width, height: v.height }, deviceScaleFactor: v.dpr });
      const page = await ctx.newPage();
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.goto(`${URL_}?test=1&tier=mid`);
      await page.waitForFunction(() => (window as any).__dive?.viewer && (window as any).__dive.ready, null, { timeout: 60_000 });
      await page.addStyleTag({ content: '.hud, .sheet, .dot { visibility: hidden !important; }' });
      await page.evaluate(() => (window as any).__dive.selectDot('testa-pilastro'));
      await page.evaluate(() => (window as any).__dive.pause());
      await page.waitForFunction(() => (window as any).__dive.sceneReady(), null, { timeout: 90_000 });

      const s1 = await page.evaluate(() => (window as any).__dive.dive.cfg.s1 as number);

      // OSD: portiamo la vista a s1 e aspettiamo che tutti i tasselli ad alta risoluzione siano caricati
      await page.evaluate((s) => (window as any).__dive.setS(s, { force: 'osd' }), s1);
      await page.waitForFunction(() => (window as any).__dive.osdIdle(), null, { timeout: 90_000 });
      await page.waitForTimeout(600);
      const a = await shotRaw(page);

      // Three: stesso s, stessa camera
      await page.evaluate((s) => (window as any).__dive.setS(s, { force: 'three' }), s1);
      await page.waitForTimeout(600);
      const b = await shotRaw(page);

      expect(errors).toEqual([]);
      expect([b.w, b.h]).toEqual([a.w, a.h]);

      // Differenza assoluta media per canale (0..255) e frazione di pixel con scarto > 24.
      // Si esclude l'ultima riga/colonna: a DPR 1 OpenSeadragon lascia 1 px vuoto sul bordo destro e in basso
      // (arrotondamento della dimensione del canvas), mentre Three copre tutto lo schermo. È un pixel sul bordo
      // dello schermo, non nel fotogramma: lo dichiariamo qui invece di nasconderlo nella soglia.
      let sum = 0, big = 0, n = 0;
      for (let y = 0; y < a.h - 1; y++) for (let x = 0; x < a.w - 1; x++) {
        const i = (y * a.w + x) * 3;
        let m = 0;
        for (let c = 0; c < 3; c++) {
          const d = Math.abs(a.data[i + c] - b.data[i + c]);
          sum += d;
          if (d > m) m = d;
        }
        if (m > 24) big++;
        n++;
      }
      const mad = sum / (n * 3);
      const frac = big / n;
      console.log(`[${v.name}] MAD=${mad.toFixed(3)}  pixel>24: ${(frac * 100).toFixed(4)}%`);
      expect(mad).toBeLessThan(1.5);
      expect(frac).toBeLessThan(1e-4);
      await ctx.close();
    });
  }
});

describe.skipIf(!chromePath)('avvio del volo', () => {
  it('REGRESSIONE: il nucleo del puntino ha dimensione e colore visibili (OpenSeadragon impone display:block all\'overlay)', async () => {
    const ctx = await browser!.newContext({ viewport: { width: 390, height: 800 }, deviceScaleFactor: 3 });
    const page = await ctx.newPage();
    await page.goto(`${URL_}?test=1&tier=mid`);
    await page.waitForFunction(() => (window as any).__dive?.viewer && (window as any).__dive.ready, null, { timeout: 60_000 });
    const box = await page.locator('.dot__core').first().boundingBox();
    expect(box?.width).toBeGreaterThanOrEqual(8);
    expect(box?.height).toBeGreaterThanOrEqual(8);
    await ctx.close();
  });

  it('REGRESSIONE: il tocco su un puntino avvia il volo e s avanza (senza pausa manuale)', async () => {
    const ctx = await browser!.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    await page.goto(`${URL_}?test=1&tier=mid`);
    await page.waitForFunction(() => (window as any).__dive?.viewer && (window as any).__dive.ready, null, { timeout: 60_000 });
    await page.waitForTimeout(800);
    await page.locator('.dot').first().click({ force: true });
    await page.waitForFunction(() => {
      const d = (window as any).__dive;
      return d.dive && d.s > d.dive.sStart + 0.1;
    }, null, { timeout: 60_000 });
    expect(await page.evaluate(() => !!(window as any).__dive.dive)).toBe(true);
    await ctx.close();
  });
});
