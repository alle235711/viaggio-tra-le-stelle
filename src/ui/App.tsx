import { useEffect, useRef, useState } from 'react';
import { formatYears } from '../core/timeline';
import { bodyMedia, media, stopMedia, type BodyId, type MediaDef, type MediaId } from '../data/bodies';
import { pilastri } from '../data/pilastri';
import { t } from '../i18n';
import { DiveController, detectTier, type Frame } from '../sim/controller';

const initial: Frame = {
  s: 0, sStart: 0, sEnd: 1, phase: 'photo', label: 'photo', years: 0, stage: null, mode: 'explore', playing: false, ready: false, dotId: null,
  stopsS: [], atStop: null, anchors: [], focus: null,
};

/** Un filmato con tutto ciò che serve per usarlo onestamente: tipo, crediti, licenza, modifica, originale. */
function Clip({ id }: { id: MediaId }) {
  const m: MediaDef = media[id];
  const txt = t.media[id];
  return (
    <figure className="clip">
      <video className="clip__video" controls playsInline preload="none" poster={m.poster} aria-label={txt.title}>
        <source src={m.src} type="video/mp4" />
      </video>
      <figcaption>
        <strong className="clip__title">{txt.title}</strong>
        <span className="clip__text">{txt.text}</span>
        <span className="clip__badge">{m.kind === 'simulation' ? t.ui.simulation : t.ui.artist}</span>
        {m.textEn && <span className="clip__note">{t.ui.textEn}</span>}
        <span className="clip__credit">
          {t.ui.credit}: {m.credit}{m.licence ? ` · ${m.licence}` : ''} · <a href={m.page} target="_blank" rel="noopener noreferrer">{t.ui.source} ({m.provider})</a>
        </span>
        <span className="clip__note">{t.ui.recoded}</span>
      </figcaption>
    </figure>
  );
}

interface PanelProps { title: string; text?: string; clips: readonly MediaId[]; onClose: () => void; closeLabel: string }
function Panel({ title, text, clips, onClose, closeLabel }: PanelProps) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <aside className="panel" role="dialog" aria-label={title}>
      <h2 className="panel__title">{title}</h2>
      {text && <p className="panel__text">{text}</p>}
      {clips.map((id) => <Clip key={id} id={id} />)}
      <button className="btn btn--accent panel__close" onClick={onClose}>{closeLabel}</button>
    </aside>
  );
}

export function App() {
  const host = useRef<HTMLDivElement>(null);
  const ctrl = useRef<DiveController | null>(null);
  const [f, setF] = useState<Frame>(initial);
  const [info, setInfo] = useState(false);
  const [err, setErr] = useState('');
  /** filmato collegato a una tappa, aperto dal pulsante accanto a «Avanti» */
  const [stopClip, setStopClip] = useState<MediaId | null>(null);

  useEffect(() => {
    const c = new DiveController(host.current!, pilastri, { tier: detectTier(), onFrame: setF, onError: (e) => setErr(String((e as Error)?.message ?? e)) });
    ctrl.current = c;
    if (new URLSearchParams(location.search).has('test')) (window as unknown as { __dive: DiveController }).__dive = c;
    void c.start();
    return () => { c.dispose(); ctrl.current = null; };
  }, []);

  const diving = f.mode !== 'explore';
  const stageKey = f.stage ?? 'infall';
  const caption =
    !diving ? t.captions.photo
    : f.phase === 'photo' ? t.dot.testaPilastro
    : f.phase === 'sim' || f.phase === 'solar' ? t.captions[stageKey]
    : t.captions[f.phase];
  const photo = f.label === 'photo';
  const lastStop = f.atStop?.last === true;
  const explorable = lastStop && f.phase === 'solar' && !f.focus;
  const focusBody = f.focus && f.focus.target && f.focus.k > 0.8 ? (f.anchors.find((a) => a.index === f.focus!.index)?.id as BodyId | undefined) : undefined;
  const ice = f.anchors.find((a) => a.id === 'ice');
  const showClock = (f.phase === 'sim' || f.phase === 'solar') && diving;
  const closeFocus = () => ctrl.current?.focusBody(null);

  return (
    <div className={`app${diving ? ' is-diving' : ''}${f.focus ? ' is-focus' : ''}`}>
      <div className="stage" ref={host} />

      {/* segnaposto della linea del ghiaccio e bottoni invisibili sui corpi (solo a fine percorso) */}
      {ice && ice.alpha > 0.35 && !f.focus && (
        <span className="ice" style={{ left: Math.max(ice.x, 140), top: ice.y, opacity: Math.min(1, ice.alpha) }}>{t.iceLine}</span>
      )}
      {explorable && f.anchors.filter((a) => a.index >= 0 && a.alpha > 0.5).map((a) => {
        const size = Math.max(44, a.px + 18);
        return (
          <button
            key={a.id}
            className="hit"
            style={{ left: a.x - size / 2, top: a.y - size / 2, width: size, height: size }}
            aria-label={t.bodies[a.id as BodyId].name}
            onClick={() => ctrl.current?.focusBody(a.index)}
          />
        );
      })}

      <header className="hud hud--top">
        <div className={`tag ${photo ? 'tag--photo' : 'tag--model'}`} role="status" data-label={f.label}>
          <span className="tag__dot" aria-hidden="true" />
          {t.labels[f.label]}
        </div>
        <button className="btn btn--ghost" onClick={() => setInfo(true)} aria-label={t.ui.info}>i</button>
      </header>

      {!f.focus && (
        <footer className="hud hud--bottom">
          <p className="caption" key={diving ? (f.phase === 'sim' || f.phase === 'solar' ? stageKey : f.phase) : 'explore'}>{caption}</p>
          {showClock && (
            <p className="clock" aria-live="off">
              <span className="clock__k">{t.ui.elapsed}</span> <span className="clock__v">{formatYears(f.years)}</span>
            </p>
          )}
          {f.atStop && !lastStop && (
            <div className="stop">
              <button className="cta" onClick={() => ctrl.current?.play(1)}>{t.stops[f.atStop.key as Exclude<typeof f.atStop.key, 'final'>].cta}</button>
              {stopMedia[f.atStop.key] && (
                <button className="btn" onClick={() => setStopClip(stopMedia[f.atStop!.key]!)}>{t.stops.ice.media}</button>
              )}
            </div>
          )}
          {explorable && <p className="hint">{t.stops.final.hint}</p>}
          {diving && (
            <div className="player">
              <button className="btn" onClick={() => ctrl.current?.rewind()}>{t.ui.back}</button>
              <div className="scrubwrap">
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
                {f.stopsS.map((s) => (
                  <i key={s} className="tick" style={{ left: `${((s - f.sStart) / (f.sEnd - f.sStart)) * 100}%` }} aria-hidden="true" />
                ))}
              </div>
              <button className="btn btn--accent" onClick={() => ctrl.current?.toggle()}>{f.playing ? t.ui.pause : f.s >= f.sEnd - 1e-6 ? t.ui.replay : t.ui.play}</button>
            </div>
          )}
          {err && <p className="err">{err}</p>}
        </footer>
      )}

      {focusBody && <Panel title={t.bodies[focusBody].name} text={t.bodies[focusBody].text} clips={bodyMedia[focusBody]} onClose={closeFocus} closeLabel={t.ui.toSystem} />}
      {stopClip && <Panel title={t.media[stopClip].title} clips={[stopClip]} onClose={() => setStopClip(null)} closeLabel={t.ui.close} />}

      {info && (
        <div className="sheet" role="dialog" aria-modal="true" aria-label={t.credits.title} onClick={() => setInfo(false)}>
          <div className="sheet__body" onClick={(e) => e.stopPropagation()}>
            <h2>{t.credits.title}</h2>
            <p>{t.credits.photo}</p>
            <p>{t.credits.shape}</p>
            <p>{t.credits.sim}</p>
            <p>{t.credits.solar}</p>
            <button className="btn" onClick={() => setInfo(false)}>{t.ui.close}</button>
          </div>
        </div>
      )}
    </div>
  );
}
