import { useState } from 'react';
import { addAgendaItem } from '../data/actions';
import { useOutings } from '../data/outings';
import { useFamily } from '../data/store';
import type { Outing } from '../lib/yearly';
import { todayKey, weekIdOf } from '../lib/week';
import { vibrate } from '../ui/haptics';
import { ChevronRight, StarIcon } from '../ui/Icons';
import { Sheet, useToast } from '../ui/kit';
import { playSound } from '../ui/sounds';
import { AgendaRow } from './Week';

const DATE = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' });
const DATE_YEAR = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });

const localDate = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
};

/** « 12 avr. », avec l'année si ce n'est pas celle affichée. */
const dateLabel = (key: string, year: number) => (key.startsWith(`${year}-`) ? DATE : DATE_YEAR).format(localDate(key));

const goalLabel = (goal: number) => (goal > 1 ? `Objectif : ${goal} fois dans l’année` : 'Au moins une fois dans l’année');

function outingStatus(o: Outing, year: number): string {
  if (o.goal > 1) {
    const n = o.done.length;
    const start = n ? `${n} fois sur ${o.goal}` : `À faire ${o.goal} fois`;
    if (o.planned) return `${start} · prévue le ${dateLabel(o.planned, year)}`;
    return n ? `${start} · la dernière le ${dateLabel(o.done.at(-1)!, year)}` : start;
  }
  if (o.done.length > 1) return `Faite ${o.done.length} fois, la dernière le ${dateLabel(o.done.at(-1)!, year)}`;
  if (o.done.length) return `Faite le ${dateLabel(o.done[0], year)}`;
  if (o.planned) return `Prévue le ${dateLabel(o.planned, year)}`;
  return 'À faire';
}

/** Onglet Activités : les sorties à faire une ou plusieurs fois dans l'année, comptées à part des étoiles de la semaine. */
export function YearlyCard() {
  const { year, outings, done, total, ready } = useOutings();
  const [open, setOpen] = useState<string | null>(null);
  const keyOf = (o: Outing) => o.def.activityId ?? o.def.kind;
  const current = outings.find((o) => keyOf(o) === open);
  if (!ready || !outings.length) return null;

  return (
    <>
      <h2 className="section-title">Sorties de l’année {year}</h2>
      <section className="card stack" aria-label="Sorties de l’année">
        <div className="progress-head">
          <span>{done === total ? 'Toutes faites, bravo !' : 'Faites cette année'}</span>
          <span>
            {done} / {total}
          </span>
        </div>
        <ul className="outings">
          {outings.map((o) => (
            <li key={keyOf(o)}>
              <button className="outing" onClick={() => setOpen(keyOf(o))}>
                <StarIcon filled={o.done.length >= o.goal} size={24} />
                <span className="outing-text">
                  <strong>{o.def.label}</strong>
                  <span className="sub">{outingStatus(o, year)}</span>
                  {o.goal > 1 && o.goal <= 12 && (
                    <span className="outing-stars">
                      {Array.from({ length: o.goal }, (_, k) => (
                        <StarIcon key={k} filled={k < o.done.length} size={16} />
                      ))}
                    </span>
                  )}
                </span>
                <ChevronRight size={18} />
              </button>
            </li>
          ))}
        </ul>
      </section>
      {current && <OutingSheet outing={current} year={year} onClose={() => setOpen(null)} />}
    </>
  );
}

function OutingSheet({ outing, year, onClose }: { outing: Outing; year: number; onClose: () => void }) {
  const { fid, user } = useFamily();
  const toast = useToast();
  const today = todayKey();
  const [date, setDate] = useState(today);
  const [note, setNote] = useState('');
  const { def } = outing;
  const future = date > today;

  return (
    <Sheet title={def.label} subtitle={goalLabel(outing.goal)} onClose={onClose}>
      {outing.items.map((i) => (
        <div key={i.id}>
          <div className="section-title">{dateLabel(i.date, year)}</div>
          <div className="list-card">
            <AgendaRow item={i} />
          </div>
        </div>
      ))}
      <form
        className="card stack"
        onSubmit={(e) => {
          e.preventDefault();
          if (!date) return;
          addAgendaItem(fid, user.uid, {
            week: weekIdOf(localDate(date)),
            date,
            slot: def.kind === 'show' ? 'soir' : 'aprem',
            kind: def.kind,
            activityId: def.activityId,
            label: def.activityId ? def.label : undefined,
            note: note.trim() || undefined,
            done: !future,
          });
          if (!future) {
            playSound('star');
            vibrate('star');
          }
          toast(`${def.label} : sortie ${future ? 'prévue' : 'faite'} le ${dateLabel(date, year)}`);
          onClose();
        }}
      >
        <label className="field">
          {def.kind === 'holiday' ? 'Premier jour' : 'Date'}
          <input className="input" type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label className="field">
          Commentaire (facultatif)
          <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder={def.kind === 'show' ? 'Ex. Casse-noisette' : 'Ex. Avec les cousins'} />
        </label>
        <button className="btn btn-primary" type="submit" disabled={!date}>
          {future ? 'Prévoir à cette date' : 'C’est fait !'}
        </button>
        <p className="hint">Elle apparaît aussi dans « Ma semaine », à cette date.</p>
      </form>
    </Sheet>
  );
}
