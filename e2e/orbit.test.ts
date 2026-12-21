/**
 * Rotazione del sistema col dito o col mouse (capitolo 2, a riproduzione ferma), nel browser vero.
 *  - un trascinamento sullo sfondo ruota il sistema attorno al Sole (il Sole resta fermo, i pianeti si muovono);
 *  - un tocco senza movimento sul pianeta apre ancora il pannello; un trascinamento che parte DA un pianeta ruota e non lo apre;
 *  - «Riporta la vista» ritorna esattamente all'inquadratura del percorso;
 *  - funziona anche col pianeta in primo piano, e con un dito vero (eventi touch).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { chromium, type Browser, type Page } from 'playwright-core';
import { it as strings } from '../src/i18n/it';
import { findChromium, GL_ARGS, startPreview } from './support';

const chromePath = findChromium();
let browser: Browser | null = null;
let stop = (): void => undefined;
let url = '';

beforeAll(async () => {
  if (!chromePath) return;
  const srv = await startPreview(4183);
  url = srv.url; stop = srv.stop;
  browser = await chromium.launch({ executablePath: chromePath, args: GL_ARGS });
});
afterAll(async () => { await browser?.close(); stop(); });

type Pt = { x: number; y: number };
const hits = (page: Page): Promise<Record<string, Pt>> =>
  page.locator('.hit').evaluateAll((els) => Object.fromEntries(els.map((e) => { const r = e.getBoundingClientRect(); return [e.getAttribute('aria-label')!, { x: r.x + r.width / 2, y: r.y + r.height / 2 }]; })));
const dist = (a: Pt, b: Pt): number => Math.hypot(a.x - b.x, a.y - b.y);

/** Il pianeta più avanti, verso l'osservatore (non il più in basso sullo schermo: il disco è inclinato e ruotato): nome del bersaglio. */
async function nearestPlanet(page: Page): Promise<string> {
  const id: string = await page.evaluate(() => {
    const c = (window as any).__dive, sc = c.scene, d = c.dive, years = d.yearsAt(c.s);
    const rel = sc.camera.position.clone().sub(sc.uC), ax = sc.rotBasis[2];
    const rp = rel.clone().addScaledVector(ax, -rel.dot(ax)).normalize();
    let best = '', bd = -Infinity;
    d.cfg.solar.config.planets.forEach((p: any, i: number) => {
      const v = sc.bodyWorld(d, i, years).clone().sub(sc.uC).dot(rp);
      if (v > bd) { bd = v; best = p.id; }
    });
    return best;
  });
  return (strings.bodies as Record<string, { name: string }>)[id].name;
}

/** aspetta che i bersagli smettano di muoversi (inerzia finita, ritorno completato) */
async function settled(page: Page): Promise<Record<string, Pt>> {
  let prev = await hits(page);
  for (let i = 0; i < 80; i++) {
    await page.waitForTimeout(250);
    const cur = await hits(page);
    if (Object.keys(cur).every((k) => prev[k] && dist(cur[k], prev[k]) < 0.5)) return cur;
    prev = cur;
  }
  throw new Error('la vista non si ferma');
}

async function open(v: { width: number; height: number; dpr: number; touch?: boolean }): Promise<{ page: Page; close: () => Promise<void>; errors: string[] }> {
  const ctx = await browser!.newContext({ viewport: { width: v.width, height: v.height }, deviceScaleFactor: v.dpr, hasTouch: !!v.touch, isMobile: !!v.touch });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${url}?test=1&tier=low`);
  await page.waitForFunction(() => (window as any).__dive?.viewer && (window as any).__dive.ready, null, { timeout: 60_000 });
  await page.evaluate(() => (window as any).__dive.selectDot('testa-pilastro'));
  await page.evaluate(() => (window as any).__dive.pause());
  await page.waitForFunction(() => (window as any).__dive.sceneReady(), null, { timeout: 90_000 });
  const last: number = await page.evaluate(() => { const st = (window as any).__dive.dive.stops; return st[st.length - 1].s; });
  await page.evaluate((s) => { (window as any).__dive.pause(); (window as any).__dive.setS(s); }, last);
  await page.waitForSelector('.hit', { timeout: 30_000 });
  return { page, close: () => ctx.close(), errors };
}

/** un punto dello sfondo, lontano da bersagli, pannello e testi */
async function empty(page: Page): Promise<Pt> {
  const h = await hits(page);
  const vp = page.viewportSize()!;
  let best: Pt = { x: 60, y: vp.height * 0.3 }, bestD = 0;
  // né in alto (etichetta, «Riporta la vista», «i») né in basso (didascalia e comandi)
  for (const x of [0.2, 0.5, 0.8]) for (const y of [0.25, 0.35, 0.45]) {
    const p = { x: vp.width * x, y: vp.height * y };
    const d = Math.min(...Object.values(h).map((q) => dist(p, q)));
    if (d > bestD) { bestD = d; best = p; }
  }
  return best;
}

async function drag(page: Page, from: Pt, dx: number, dy: number, steps = 12): Promise<void> {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  for (let i = 1; i <= steps; i++) { await page.mouse.move(from.x + (dx * i) / steps, from.y + (dy * i) / steps); await page.waitForTimeout(30); }
  await page.waitForTimeout(250);                                  // fermo prima del rilascio: nessuna inerzia
  await page.mouse.up();
}

describe.skipIf(!chromePath)('rotazione del sistema', () => {
  it('portatile: trascinare ruota i pianeti attorno al Sole; tocco apre il pannello; trascinare da un pianeta non lo apre; «Riporta la vista» ripristina', async () => {
    const { page, close, errors } = await open({ width: 1280, height: 720, dpr: 1 });
    expect(await page.locator('.reset').count()).toBe(0);
    expect(await page.evaluate(() => document.querySelector('.app')!.classList.contains('is-orbit'))).toBe(true);
    const home = await settled(page);

    // 1. trascinamento sullo sfondo, verso destra: il Sole non si muove, il pianeta più vicino all'osservatore va a destra (come un mappamondo)
    const front = await nearestPlanet(page);
    await drag(page, await empty(page), 160, 0);
    await page.waitForSelector('.reset');
    const turned = await settled(page);
    expect(dist(turned['Il Sole'], home['Il Sole'])).toBeLessThan(1.5);
    expect(turned[front].x).toBeGreaterThan(home[front].x + 10);
    const moved = Object.keys(home).filter((k) => k !== 'Il Sole' && dist(home[k], turned[k]) > 8);
    expect(moved.length).toBeGreaterThanOrEqual(4);
    expect(await page.locator('.panel').count()).toBe(0);

    // 2. un trascinamento verticale inclina il piano (cambia la quota della camera): i pianeti cambiano ancora
    await drag(page, await empty(page), 0, 90);
    const tilted = await settled(page);
    expect(Object.keys(turned).some((k) => k !== 'Il Sole' && dist(turned[k], tilted[k]) > 8)).toBe(true);
    expect(await page.locator('.panel').count()).toBe(0);

    // 3. un trascinamento che PARTE da un pianeta ruota e non apre il pannello
    const mars = tilted['Marte'];
    await drag(page, mars, -80, 0);
    expect(await page.locator('.panel').count()).toBe(0);
    const after = await settled(page);
    expect(dist(after['Il Sole'], tilted['Il Sole'])).toBeLessThan(1.5);
    expect(Object.keys(after).some((k) => k !== 'Il Sole' && dist(after[k], tilted[k]) > 8)).toBe(true);

    // 4. «Riporta la vista»: torna all'inquadratura iniziale, e il pulsante sparisce
    await page.locator('.reset').click();
    await page.waitForSelector('.reset', { state: 'detached', timeout: 30_000 });
    const back = await settled(page);
    for (const k of Object.keys(home)) expect(dist(back[k], home[k])).toBeLessThan(1.5);

    // 5. un tocco (nessun movimento) sul pianeta apre ancora il pannello
    await page.getByRole('button', { name: 'Marte' }).click();
    await page.waitForSelector('.panel', { timeout: 30_000 });
    expect(await page.locator('.panel__title').textContent()).toBe('Marte');
    expect(await page.locator('.panel .photo__img').count()).toBe(1);

    // 6. col pianeta in primo piano si può ruotare: la vista cambia e compare «Riporta la vista»; il pannello resta
    await page.waitForFunction(() => document.querySelector('.is-focus') && (window as any).__dive.focusK > 0.99, null, { timeout: 30_000 }).catch(() => undefined);
    await page.waitForTimeout(1500);
    const clip = { x: 0, y: 0, width: 760, height: 720 };               // la parte non coperta dal pannello
    const shot0 = await page.screenshot({ clip });
    await drag(page, { x: 200, y: 400 }, 140, -40);
    await page.waitForSelector('.reset');
    await page.waitForTimeout(1500);
    expect(await page.locator('.panel').count()).toBe(1);
    expect(Buffer.compare(shot0, await page.screenshot({ clip }))).not.toBe(0);   // l'immagine del corpo è cambiata
    await page.locator('.reset').click();
    await page.waitForSelector('.reset', { state: 'detached', timeout: 30_000 });
    await page.keyboard.press('Escape');
    await page.waitForSelector('.panel', { state: 'detached' });

    expect(errors).toEqual([]);
    await close();
  });

  it('telefono: un dito che trascina ruota il sistema (eventi touch veri); un tocco apre il pannello', async () => {
    const { page, close, errors } = await open({ width: 390, height: 800, dpr: 2, touch: true });
    const home = await settled(page);
    const cdp = await page.context().newCDPSession(page);
    const p0 = await empty(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x?: number, y?: number) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: x!, y: y! }] });
    await touch('touchStart', p0.x, p0.y);
    for (let i = 1; i <= 10; i++) { await touch('touchMove', p0.x + 12 * i, p0.y + 2 * i); await page.waitForTimeout(30); }
    await page.waitForTimeout(250);
    await touch('touchEnd');
    await page.waitForSelector('.reset', { timeout: 30_000 });
    const turned = await settled(page);
    expect(dist(turned['Il Sole'], home['Il Sole'])).toBeLessThan(1.5);
    expect(Object.keys(home).filter((k) => k !== 'Il Sole' && dist(home[k], turned[k]) > 6).length).toBeGreaterThanOrEqual(4);
    expect(await page.locator('.panel').count()).toBe(0);

    // tocco semplice sulla Terra
    const earth = turned['La Terra'];
    await touch('touchStart', earth.x, earth.y);
    await touch('touchEnd');
    await page.waitForSelector('.panel', { timeout: 30_000 });
    expect(await page.locator('.panel__title').textContent()).toBe('La Terra');
    expect(errors).toEqual([]);
    await close();
  });
});
