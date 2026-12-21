/**
 * Nessuno scatto nei punti di giunzione del percorso: transizione (s = morph.from), inizio della simulazione
 * (s = sim.from, t = 0), passaggio dal capitolo 1 al capitolo 2 (s = sim.to: tempo lineare → logaritmico, spazio lineare → logaritmico). Si confrontano fotogrammi a s − δ, s e s + δ con δ pari a un passo di animazione a 60 fps:
 * la differenza attraverso il confine non deve superare quella fra fotogrammi vicini dello stesso tratto.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { chromium, type Browser, type Page } from 'playwright-core';
import sharp from 'sharp';
import { findChromium, GL_ARGS, startPreview } from './support';

const chromePath = findChromium();
let browser: Browser | null = null;
let stop = (): void => undefined;
let url = '';

beforeAll(async () => {
  if (!chromePath) return;
  const srv = await startPreview(4180);
  url = srv.url; stop = srv.stop;
  browser = await chromium.launch({ executablePath: chromePath, args: GL_ARGS });
});
afterAll(async () => { await browser?.close(); stop(); });

async function raw(page: Page): Promise<Buffer> {
  return sharp(await page.screenshot({ type: 'png' })).removeAlpha().raw().toBuffer();
}
const mad = (a: Buffer, b: Buffer): number => {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += Math.abs(a[i] - b[i]);
  return sum / a.length;
};

const VIEWS = [
  { name: 'portatile 1280x720 @1', width: 1280, height: 720, dpr: 1 },
  { name: 'telefono verticale 390x800 @2', width: 390, height: 800, dpr: 2 },
];

describe.skipIf(!chromePath)('percorso: nessuno scatto alle giunzioni (transizione, inizio simulazione, capitolo 2)', () => {
  for (const v of VIEWS) {
    it(`${v.name}: morph.from, sim.from e sim.to sono continui`, async () => {
      const ctx = await browser!.newContext({ viewport: { width: v.width, height: v.height }, deviceScaleFactor: v.dpr });
      const page = await ctx.newPage();
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.goto(`${url}?test=1&tier=mid`);
      await page.waitForFunction(() => (window as any).__dive?.viewer && (window as any).__dive.ready, null, { timeout: 60_000 });
      await page.addStyleTag({ content: '.hud, .sheet, .dot { visibility: hidden !important; }' });
      await page.evaluate(() => (window as any).__dive.selectDot('testa-pilastro'));
      await page.evaluate(() => (window as any).__dive.pause());
      await page.waitForFunction(() => (window as any).__dive.sceneReady(), null, { timeout: 90_000 });
      const { morphFrom, simFrom, simTo } = await page.evaluate(() => {
        const c = (window as any).__dive.dive.cfg;
        return { morphFrom: c.morph.from as number, simFrom: c.sim.from as number, simTo: c.sim.to as number };
      });
      const at = async (s: number): Promise<Buffer> => {
        await page.evaluate((x) => (window as any).__dive.setS(x), s);
        await page.waitForTimeout(250);
        return raw(page);
      };
      const d = 0.34 / 60; // un fotogramma a 60 fps
      for (const [name, sb] of [['transizione', morphFrom], ['inizio simulazione', simFrom], ['dal capitolo 1 al capitolo 2', simTo]] as const) {
        const f = [await at(sb - 2 * d), await at(sb - d), await at(sb + d), await at(sb + 2 * d)];
        const before = mad(f[0], f[1]), after = mad(f[2], f[3]), across = mad(f[1], f[2]);
        console.log(`[${v.name}] ${name}: prima ${before.toFixed(3)}  attraverso ${across.toFixed(3)}  dopo ${after.toFixed(3)}`);
        // attraversare il confine costa due passi: l'atteso è ~2× la differenza di un passo; uno scatto la supererebbe di molto
        expect(across).toBeLessThan(2.5 * Math.max(before, after) + 0.3);
      }
      expect(errors).toEqual([]);
      await ctx.close();
    });
  }
});
