/**
 * Tappe a tocco e corpi cliccabili, nel browser vero: la riproduzione si ferma a ogni tappa e aspetta un tocco;
 * a fine percorso Sole e pianeti si aprono con un pannello (filmato, crediti, modifica dichiarata).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { chromium, type Browser } from 'playwright-core';
import { findChromium, GL_ARGS, startPreview } from './support';

const chromePath = findChromium();
let browser: Browser | null = null;
let stop = (): void => undefined;
let url = '';

beforeAll(async () => {
  if (!chromePath) return;
  const srv = await startPreview(4181);
  url = srv.url; stop = srv.stop;
  browser = await chromium.launch({ executablePath: chromePath, args: GL_ARGS });
});
afterAll(async () => { await browser?.close(); stop(); });

describe.skipIf(!chromePath)('tappe a tocco e corpi cliccabili', () => {
  for (const v of [{ name: 'portatile', width: 1280, height: 720, dpr: 1 }, { name: 'telefono verticale', width: 390, height: 800, dpr: 2 }]) {
    it(`${v.name}: si ferma a ogni tappa, riparte al tocco, a fine percorso il Sole e la Terra aprono il pannello`, async () => {
      const ctx = await browser!.newContext({ viewport: { width: v.width, height: v.height }, deviceScaleFactor: v.dpr });
      const page = await ctx.newPage();
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.goto(`${url}?test=1&tier=low`);
      await page.waitForFunction(() => (window as any).__dive?.viewer && (window as any).__dive.ready, null, { timeout: 60_000 });
      await page.evaluate(() => (window as any).__dive.selectDot('testa-pilastro'));
      await page.evaluate(() => (window as any).__dive.pause());
      await page.waitForFunction(() => (window as any).__dive.sceneReady(), null, { timeout: 90_000 });
      const stops: { s: number; key: string }[] = await page.evaluate(() => (window as any).__dive.dive.stops.map((x: any) => ({ s: x.s, key: x.key })));
      const simTo: number = await page.evaluate(() => (window as any).__dive.dive.cfg.sim.to);
      const sNow = (): Promise<number> => page.evaluate(() => (window as any).__dive.s);
      const label = (): Promise<string | null> => page.locator('.tag').getAttribute('data-label');

      // 1. si parte poco prima della fine del capitolo 1 e si lascia andare: si ferma ESATTAMENTE sulla tappa e mostra «Avanti»
      await page.evaluate((s) => { (window as any).__dive.setS(s); (window as any).__dive.play(1); }, simTo - 0.25);
      await page.waitForSelector('.cta', { timeout: 120_000 });
      expect(await sNow()).toBeCloseTo(stops[0].s, 6);
      expect(await label()).toBe('simulation');                  // fino a qui è la simulazione fisica
      expect(await page.locator('.cta').textContent()).toMatch(/pianeti/);
      expect(await page.locator('.player .btn--accent').textContent()).toBe('Avvia');   // in pausa

      // 2. un tocco: riparte, cambia l'etichetta in «modello schematico» e si ferma alla tappa successiva
      await page.locator('.cta').click();
      await page.waitForFunction((s0) => (window as any).__dive.s > s0 + 0.05, stops[0].s, { timeout: 30_000 });
      expect(await label()).toBe('schematic');
      await page.waitForFunction((s1) => Math.abs((window as any).__dive.s - s1) < 1e-6 && document.querySelector('.cta'), stops[1].s, { timeout: 180_000 });
      expect(await page.locator('.cta').textContent()).toMatch(/giganti/);
      // alla tappa della linea del ghiaccio c'è il pulsante del filmato e la scritta sul disegno
      await page.waitForSelector('.ice', { timeout: 10_000 });
      await page.getByRole('button', { name: 'Guarda un disco vero' }).click();
      await page.waitForSelector('.panel video');
      expect(await page.locator('.panel .clip__credit').textContent()).toContain('ALMA (ESO/NAOJ/NRAO)/L. Cieza/M. Kornmesser');
      expect(await page.locator('.panel .clip__badge').textContent()).toMatch(/non una simulazione/);
      expect(await page.locator('.panel .photo').count()).toBe(0);                    // il pannello di una tappa non ha la foto di un corpo
      await page.keyboard.press('Escape');
      await page.waitForSelector('.panel', { state: 'detached' });

      // 3. fine del percorso: nessun bottone sui corpi prima dell'ultima tappa
      expect(await page.locator('.hit').count()).toBe(0);
      await page.evaluate((s) => { (window as any).__dive.pause(); (window as any).__dive.setS(s); }, stops[stops.length - 1].s);
      await page.waitForSelector('.hit', { timeout: 30_000 });
      expect(await page.locator('.hit').count()).toBeGreaterThanOrEqual(9);          // 8 pianeti e il Sole
      // ogni bersaglio è abbastanza grande per un dito (≥ 44 px) e sta nello schermo
      const boxes = await page.locator('.hit').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { w: r.width, h: r.height, x: r.x + r.width / 2, y: r.y + r.height / 2, l: e.getAttribute('aria-label') }; }));
      for (const b of boxes) {
        expect(b.w).toBeGreaterThanOrEqual(44); expect(b.h).toBeGreaterThanOrEqual(44);
        expect(b.x).toBeGreaterThan(0); expect(b.x).toBeLessThan(v.width); expect(b.y).toBeGreaterThan(0); expect(b.y).toBeLessThan(v.height);
      }
      expect(boxes.map((b) => b.l)).toContain('La Terra');
      expect(boxes.map((b) => b.l)).toContain('Il Sole');

      // 4. la Terra: zoom, pannello con testo e filmato, Esc per tornare
      await page.getByRole('button', { name: 'La Terra' }).click();
      await page.waitForSelector('.panel', { timeout: 30_000 });
      expect(await page.locator('.panel__title').textContent()).toBe('La Terra');
      expect(await page.locator('.panel__text').textContent()).toMatch(/Luna/);
      // la fotografia in testa al pannello, con strumento, data e credito; poi due filmati: la visualizzazione della
      // simulazione NASA (distinta dall'illustrazione d'artista ESO) e il pianeta generico
      await page.waitForFunction(() => { const i = document.querySelector<HTMLImageElement>('.panel .photo__img'); return !!i && i.complete && i.naturalWidth > 0; }, null, { timeout: 20_000 });
      expect(await page.locator('.panel .photo figcaption .clip__badge').textContent()).toMatch(/Fotografia reale · equipaggio di Artemis II, 2 aprile 2026/);
      expect(await page.locator('.panel .photo .clip__credit').textContent()).toContain('NASA (equipaggio di Artemis II)');
      expect(await page.locator('.panel .photo figcaption').textContent()).toMatch(/non osserva la Terra/);
      expect(await page.locator('.panel video').count()).toBe(2);
      const badges = await page.locator('.panel .clip .clip__badge').allTextContents();
      expect(badges[0]).toMatch(/simulazione al computer, non una ripresa/);
      expect(badges[1]).toMatch(/non una simulazione scientifica/);
      expect(await page.locator('.panel .clip .clip__credit').first().textContent()).toContain('NASA (Ames Research Center)');
      expect(await page.locator('.panel .clip .clip__credit a').first().getAttribute('href')).toBe('https://science.nasa.gov/moon/formation/');
      // la fotografia si apre a schermo intero; Esc chiude prima lei, poi il pannello
      await page.locator('.panel .photo__open').click();
      await page.waitForSelector('.lightbox');
      expect(await page.locator('.lightbox .clip__credit').textContent()).toContain('NASA (equipaggio di Artemis II)');
      await page.keyboard.press('Escape');
      await page.waitForSelector('.lightbox', { state: 'detached' });
      expect(await page.locator('.panel').count()).toBe(1);
      for (const src of await page.locator('.panel video source').evaluateAll((e) => e.map((x) => x.getAttribute('src')))) {
        const resp = await page.request.get(new URL(src!, url).toString());
        expect(resp.status()).toBe(200);
        expect(resp.headers()['content-type']).toMatch(/video\/mp4/);
      }
      await page.keyboard.press('Escape');
      await page.waitForSelector('.panel', { state: 'detached' });
      await page.waitForSelector('.hit', { timeout: 30_000 });

      // 4b. a fine percorso il pulsante dice «Rivedi» e riporta alla prima tappa (non rimbobina fino alla foto)
      expect(await page.locator('.player .btn--accent').textContent()).toBe('Rivedi');
      await page.locator('.player .btn--accent').click();
      await page.waitForSelector('.cta', { timeout: 10_000 });
      expect(await sNow()).toBeCloseTo(stops[0].s, 6);
      await page.evaluate((s) => (window as any).__dive.setS(s), stops[stops.length - 1].s);
      await page.waitForSelector('.hit', { timeout: 30_000 });

      // 5. il Sole: due filmati
      await page.getByRole('button', { name: 'Il Sole' }).click();
      await page.waitForSelector('.panel', { timeout: 30_000 });
      expect(await page.locator('.panel video').count()).toBe(2);
      expect(await page.locator('.panel .photo figcaption .clip__badge').textContent()).toMatch(/Immagine reale · Solar Dynamics Observatory, 10 settembre 2025/);
      expect(await page.locator('.panel .clip .clip__note').first().textContent()).toMatch(/inglese/);
      expect(errors).toEqual([]);
      await ctx.close();
    });
  }
});
