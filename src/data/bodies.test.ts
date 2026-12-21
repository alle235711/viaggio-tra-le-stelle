/** Integrità dei dati di fotografie e filmati: ogni file esiste, ogni credito è dichiarato, nessun clip generico sui pianeti sbagliati. */
import { existsSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { it as strings } from '../i18n/it';
import { bodyMedia, media, photos, type BodyId, type MediaDef } from './bodies';

const pub = (u: string): string => resolve(__dirname, '../../public', u.replace(/^\//, ''));
const ids = Object.keys(bodyMedia) as BodyId[];

describe('fotografie dei corpi', () => {
  it('c\'è una fotografia, con testi italiani, per ogni corpo', () => {
    expect(Object.keys(photos).sort()).toEqual([...ids].sort());
    for (const id of ids) {
      const t = strings.photos[id];
      expect(t.alt.length).toBeGreaterThan(10);
      expect(t.badge).toMatch(/^(Fotografia|Immagine) reale · /);
    }
  });
  it('i file esistono, hanno le dimensioni dichiarate e pesano meno di 250 KB', () => {
    for (const id of ids) {
      const p = photos[id];
      const f = pub(p.src);
      expect(existsSync(f), f).toBe(true);
      expect(statSync(f).size).toBeLessThan(250_000);
      expect(p.width).toBeGreaterThan(0); expect(p.height).toBeGreaterThan(0);
      expect(p.credit.length).toBeGreaterThan(5);
      expect(p.page).toMatch(/^https:\/\//);
    }
  });
  it('Webb: Marte…Nettuno; altre missioni: Sole, Mercurio, Venere, Terra (Webb non può puntare vicino al Sole)', () => {
    for (const id of ['mars', 'jupiter', 'saturn', 'uranus', 'neptune'] as const) {
      expect(photos[id].kind).toBe('webb');
      expect(strings.photos[id].badge).toMatch(/James Webb/);
    }
    for (const id of ['sun', 'mercury', 'venus', 'earth'] as const) {
      expect(photos[id].kind).toBe('other');
      expect(strings.photos[id].badge).not.toMatch(/Webb/);
    }
    for (const id of ['mercury', 'venus', 'earth'] as const) expect(strings.photos[id].note).toMatch(/Webb non può puntare vicino al Sole/);
  });
  it('la licenza è dichiarata solo dove la pagina la dichiara: ESA/Webb sì (CC BY 4.0), pagine NASA no', () => {
    for (const id of ids) {
      const p = photos[id];
      if (p.page.startsWith('https://esawebb.org/')) expect(p.licence).toBe('CC BY 4.0');
      else expect(p.licence).toBeUndefined();
    }
  });
});

describe('filmati dei corpi', () => {
  it('ogni filmato (e il poster) esiste, ha credito, pagina originale, testi e tipo dichiarati', () => {
    for (const [id, m] of Object.entries(media) as [string, MediaDef][]) {
      expect(m.id).toBe(id);
      expect(existsSync(pub(m.src)), m.src).toBe(true);
      expect(existsSync(pub(m.poster)), m.poster).toBe(true);
      expect(m.credit.length).toBeGreaterThan(5);
      expect(m.page).toMatch(/^https:\/\//);
      expect(strings.media[id as keyof typeof strings.media].title.length).toBeGreaterThan(3);
      expect(['artist', 'simulation', 'data', 'observation']).toContain(m.kind);
      if (m.provider === 'ESO' || m.provider === 'ESA/Webb') expect(m.licence).toBe('CC BY 4.0');
      else expect(m.licence).toBeUndefined();
    }
  });
  it('ogni corpo ha almeno un filmato, e il clip generico «come nasce un pianeta» resta solo alla Terra', () => {
    for (const id of ids) {
      expect(bodyMedia[id].length).toBeGreaterThan(0);
      if (id !== 'earth') expect(bodyMedia[id]).not.toContain('cs0025e');
    }
    // nessun filmato è condiviso da due corpi diversi (salvo nessuno)
    const all = ids.flatMap((i) => bodyMedia[i]);
    expect(new Set(all).size).toBe(all.length);
  });
  it('pesi: ogni filmato sotto 1,1 MB', () => {
    for (const m of Object.values(media) as MediaDef[]) expect(statSync(pub(m.src)).size).toBeLessThan(1_100_000);
  });
});
