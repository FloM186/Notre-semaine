import { useMemo, useState } from 'react';
import {
  addAgendaItem,
  deleteAgendaItem,
  placeMeal,
  removeMenuEntry,
  setAgendaDone,
} from '../data/actions';
import { useFamily, type FamilyData } from '../data/store';
import type { AgendaItem, Slot } from '../lib/types';
import { SLOTS, slotLabel, todayKey, weekDays, type WeekDay } from '../lib/week';
import { CheckIcon, CloseIcon, PlusIcon } from '../ui/Icons';
import { ConfirmButton, Sheet, useToast } from '../ui/kit';
import { useAddToWeek } from './Recipes';

const MONTHS_LONG = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

export function itemLabel(item: AgendaItem, data: Pick<FamilyData, 'menu' | 'recipesById' | 'family'>): string {
  const who = item.memberId ? data.family.members?.[item.memberId]?.name : undefined;
  switch (item.kind) {
    case 'meal': {
      const entry = data.menu.find((e) => e.id === item.menuEntryId);
      return entry?.recipeName ?? data.recipesById.get(item.recipeId ?? '')?.name ?? 'Repas';
    }
    case 'sport':
      return who ? `Sport · ${who}` : 'Sport';
    case 'stretch':
      return who ? `Étirements · ${who}` : 'Étirements';
    case 'task':
      return who ? `${item.text} · ${who}` : item.text ?? 'Tâche';
  }
}

function chipStyle(item: AgendaItem, data: FamilyData): React.CSSProperties | undefined {
  if (item.kind !== 'meal') return undefined;
  return { background: data.recipesById.get(item.recipeId ?? '')?.color ?? 'var(--task-soft)' };
}

export function WeekScreen({ onGoRecipes }: { onGoRecipes: () => void }) {
  const data = useFamily();
  const { week, agenda, menu, shop } = data;
  const toast = useToast();
  const days = weekDays(week);
  const today = todayKey();
  const [open, setOpen] = useState<{ day: WeekDay; slot: Slot } | null>(null);

  const byCell = useMemo(() => {
    const m = new Map<string, AgendaItem[]>();
    for (const a of agenda) {
      const k = `${a.date}|${a.slot}`;
      m.set(k, [...(m.get(k) ?? []), a]);
    }
    const order = { meal: 0, task: 1, sport: 2, stretch: 3 };
    m.forEach((list) => list.sort((a, b) => order[a.kind] - order[b.kind]));
    return m;
  }, [agenda]);

  const placements = (entryId: string) =>
    agenda
      .filter((a) => a.menuEntryId === entryId)
      .map((a) => `${days.find((d) => d.key === a.date)?.short ?? ''} ${slotLabel(a.slot).toLowerCase()}`);

  return (
    <div className="stack">
      <p className="hint">Touchez un créneau pour y placer un repas, du sport, des étirements ou une tâche.</p>

      <div className="week-grid">
        <div className="week-head" aria-hidden="true">
          <span />
          {SLOTS.map((s) => (
            <span key={s.id}>{s.short}</span>
          ))}
        </div>
        {days.map((d) => (
          <div key={d.key} className={`day-row${d.key === today ? ' today' : ''}`}>
            <div className="day-label">
              <span>{d.short}</span>
              <strong>{d.dayOfMonth}</strong>
            </div>
            {SLOTS.map((s) => {
              const list = byCell.get(`${d.key}|${s.id}`) ?? [];
              const labels = list.map((i) => itemLabel(i, data));
              const aria = `${d.long} ${d.dayOfMonth} ${MONTHS_LONG[d.month]}, ${s.label.toLowerCase()} : ${labels.length ? labels.join(', ') : 'vide'}`;
              return (
                <button key={s.id} className={`cell${list.length ? '' : ' empty'}`} aria-label={aria} onClick={() => setOpen({ day: d, slot: s.id })}>
                  {list.length === 0 && <PlusIcon size={18} />}
                  {list.slice(0, 2).map((i, k) => (
                    <span key={i.id} className={`cell-chip ${i.kind}${i.done ? ' done' : ''}`} style={chipStyle(i, data)}>
                      {labels[k]}
                    </span>
                  ))}
                  {list.length > 2 && <span className="cell-more">+{list.length - 2}</span>}
                </button>
              );
            })}
          </div>
        ))}
      </div>

      <div className="section-title">Au menu cette semaine ({menu.length})</div>
      {menu.length === 0 ? (
        <div className="card stack">
          <span>Aucun repas prévu pour l’instant.</span>
          <button className="btn btn-primary" onClick={onGoRecipes}>
            Choisir des recettes
          </button>
        </div>
      ) : (
        <div className="list-card">
          {menu.map((e) => {
            const where = placements(e.id);
            return (
              <div className="menu-row" key={e.id}>
                <span className="dot" style={{ background: data.recipesById.get(e.recipeId)?.color ?? '#eee' }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 800 }}>{e.recipeName}</div>
                  <div className="sub">
                    {e.servings} pers. · {where.length ? `placé : ${where.join(', ')}` : 'à placer'}
                  </div>
                </div>
                <ConfirmButton
                  className="icon-btn"
                  ariaLabel={`Retirer ${e.recipeName} du menu`}
                  confirmLabel="Retirer ?"
                  onConfirm={() => {
                    removeMenuEntry(shop, e, agenda, menu);
                    toast(`${e.recipeName} retiré · courses mises à jour`);
                  }}
                >
                  <CloseIcon size={20} />
                </ConfirmButton>
              </div>
            );
          })}
        </div>
      )}

      {open && <SlotSheet day={open.day} slot={open.slot} onClose={() => setOpen(null)} />}
    </div>
  );
}

function SlotSheet({ day, slot, onClose }: { day: WeekDay; slot: Slot; onClose: () => void }) {
  const data = useFamily();
  const { fid, user, week, agenda, menu, members, recipes } = data;
  const toast = useToast();
  const addToWeek = useAddToWeek();
  const [taskText, setTaskText] = useState('');
  const [taskWho, setTaskWho] = useState('');
  const [catalog, setCatalog] = useState(false);
  const items = agenda.filter((a) => a.date === day.key && a.slot === slot);
  const title = `${day.long} ${day.dayOfMonth} · ${slotLabel(slot)}`;
  const base = { week, date: day.key, slot };

  const placedWhere = (entryId: string) => {
    const n = agenda.filter((a) => a.menuEntryId === entryId).length;
    return n ? `déjà placé${n > 1 ? ` ${n} fois` : ''}` : '';
  };

  return (
    <Sheet title={title} onClose={onClose} tall>
      {items.length > 0 && (
        <div className="list-card">
          {items.map((i) => (
            <div className="menu-row" key={i.id}>
              <span
                className="dot"
                style={{
                  background:
                    i.kind === 'meal'
                      ? data.recipesById.get(i.recipeId ?? '')?.color ?? '#eee'
                      : i.kind === 'sport'
                        ? 'var(--sport-soft)'
                        : i.kind === 'stretch'
                          ? 'var(--stretch-soft)'
                          : 'var(--task-soft)',
                }}
              />
              <span style={{ flex: 1, fontWeight: 800, minWidth: 0 }}>{itemLabel(i, data)}</span>
              {i.kind !== 'meal' && (
                <button className="done-btn" aria-pressed={Boolean(i.done)} onClick={() => setAgendaDone(fid, i.id, !i.done)}>
                  {i.done && <CheckIcon size={16} />}
                  {i.done ? 'Fait' : 'À faire'}
                </button>
              )}
              <button className="icon-btn" aria-label={`Enlever ${itemLabel(i, data)} de ce créneau`} onClick={() => deleteAgendaItem(fid, i.id)}>
                <CloseIcon size={20} />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="section-title">Repas au menu</div>
      {menu.length === 0 && <p className="hint">Le menu de la semaine est vide. Choisissez une recette ci-dessous.</p>}
      {menu.map((e) => (
        <button
          key={e.id}
          className="option"
          style={{ background: data.recipesById.get(e.recipeId)?.color ?? 'var(--task-soft)' }}
          onClick={() => {
            placeMeal(fid, user.uid, week, day.key, slot, e);
            toast(`${e.recipeName} placé ${day.short.toLowerCase()} ${slotLabel(slot).toLowerCase()}`);
            onClose();
          }}
        >
          {e.recipeName}
          <span className="sub">{placedWhere(e.id)}</span>
        </button>
      ))}
      <button className="btn" aria-expanded={catalog} onClick={() => setCatalog(!catalog)}>
        {catalog ? 'Masquer le catalogue' : 'Autre recette du catalogue…'}
      </button>
      {catalog &&
        recipes.map((r) => (
          <button
            key={r.id}
            className="option"
            style={{ background: r.color }}
            onClick={() => {
              const entryId = addToWeek(r);
              addAgendaItem(fid, user.uid, { ...base, kind: 'meal', menuEntryId: entryId, recipeId: r.id });
              onClose();
            }}
          >
            {r.name}
            <span className="sub">+ courses</span>
          </button>
        ))}

      <div className="section-title">Activité</div>
      <div className="grid-options">
        {members.map((m) => (
          <button
            key={`s-${m.id}`}
            className="option"
            style={{ background: 'var(--sport-soft)' }}
            onClick={() => {
              addAgendaItem(fid, user.uid, { ...base, kind: 'sport', memberId: m.id, done: false });
              toast(`Séance de sport prévue pour ${m.name}`);
              onClose();
            }}
          >
            Sport · {m.name}
          </button>
        ))}
        {members.map((m) => (
          <button
            key={`e-${m.id}`}
            className="option"
            style={{ background: 'var(--stretch-soft)' }}
            onClick={() => {
              addAgendaItem(fid, user.uid, { ...base, kind: 'stretch', memberId: m.id, done: false });
              toast(`Étirements prévus pour ${m.name}`);
              onClose();
            }}
          >
            Étirements · {m.name}
          </button>
        ))}
      </div>

      <div className="section-title">Tâche</div>
      <form
        className="stack"
        style={{ gap: 8 }}
        onSubmit={(e) => {
          e.preventDefault();
          const text = taskText.trim();
          if (!text) return;
          addAgendaItem(fid, user.uid, { ...base, kind: 'task', text, memberId: taskWho || undefined, done: false });
          toast('Tâche ajoutée');
          setTaskText('');
        }}
      >
        <label className="sr-only" htmlFor="task-text">
          Tâche
        </label>
        <input id="task-text" className="input" value={taskText} onChange={(e) => setTaskText(e.target.value)} placeholder="Ex. Rendez-vous médecin, ménage…" />
        <div className="row">
          <label className="sr-only" htmlFor="task-who">
            Pour qui
          </label>
          <select id="task-who" className="select grow" value={taskWho} onChange={(e) => setTaskWho(e.target.value)}>
            <option value="">Tout le monde</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
          <button className="btn btn-primary" type="submit" disabled={!taskText.trim()}>
            Ajouter
          </button>
        </div>
      </form>
    </Sheet>
  );
}
