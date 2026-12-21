import { useEffect, useRef, useState } from 'react';
import { formatYears } from '../core/timeline';
import { pilastri } from '../data/pilastri';
import { t } from '../i18n';
import { DiveController, detectTier, type Frame } from '../sim/controller';

const initial: Frame = { s: 0, sStart: 0, sEnd: 1, phase: 'photo', label: 'photo', years: 0, stage: null, mode: 'explore', playing: false, ready: false, dotId: null };

export function App() {
  const host = useRef<HTMLDivElement>(null);
  const ctrl = useRef<DiveController | null>(null);
  const [f, setF] = useState<Frame>(initial);
  const [info, setInfo] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    const c = new DiveController(host.current!, pilastri, { tier: detectTier(), onFrame: setF, onError: (e) => setErr(String((e as Error)?.message ?? e)) });
    ctrl.current = c;
    if (new URLSearchParams(location.search).has('test')) (window as unknown as { __dive: DiveController }).__dive = c;
    void c.start();
    return () => { c.dispose(); ctrl.current = null; };
  }, []);

  const diving = f.mode !== 'explore';
  const caption =
    !diving ? t.captions.photo
    : f.phase === 'photo' ? t.dot.testaPilastro
    : f.phase === 'sim' ? t.captions[f.stage ?? 'infall']
    : t.captions[f.phase];
  const photo = f.label === 'photo';

  return (
    <div className={`app${diving ? ' is-diving' : ''}`}>
      <div className="stage" ref={host} />

      <header className="hud hud--top">
        <div className={`tag ${photo ? 'tag--photo' : 'tag--model'}`} role="status" data-label={f.label}>
          <span className="tag__dot" aria-hidden="true" />
          {t.labels[f.label]}
        </div>
        <button className="btn btn--ghost" onClick={() => setInfo(true)} aria-label={t.ui.info}>i</button>
      </header>

      <footer className="hud hud--bottom">
        <p className="caption" key={diving ? (f.phase === 'sim' ? (f.stage ?? 'infall') : f.phase) : 'explore'}>{caption}</p>
        {f.phase === 'sim' && diving && (
          <p className="clock" aria-live="off">
            <span className="clock__k">{t.ui.elapsed}</span> <span className="clock__v">{formatYears(f.years)}</span>
          </p>
        )}
        {diving && (
          <div className="player">
            <button className="btn" onClick={() => ctrl.current?.rewind()}>{t.ui.back}</button>
            <input
              className="scrub"
              type="range"
              aria-label={t.ui.scrub}
              min={f.sStart}
              max={f.sEnd}
              step={0.001}
              value={f.s}
              onChange={(e) => { ctrl.current?.pause(); ctrl.current?.setS(Number(e.target.value)); }}
            />
            <button className="btn btn--accent" onClick={() => ctrl.current?.toggle()}>{f.playing ? t.ui.pause : t.ui.play}</button>
          </div>
        )}
        {err && <p className="err">{err}</p>}
      </footer>

      {info && (
        <div className="sheet" role="dialog" aria-modal="true" aria-label={t.credits.title} onClick={() => setInfo(false)}>
          <div className="sheet__body" onClick={(e) => e.stopPropagation()}>
            <h2>{t.credits.title}</h2>
            <p>{t.credits.photo}</p>
            <p>{t.credits.shape}</p>
            <p>{t.credits.sim}</p>
            <button className="btn" onClick={() => setInfo(false)}>{t.ui.close}</button>
          </div>
        </div>
      )}
    </div>
  );
}
