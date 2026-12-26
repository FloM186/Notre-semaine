import { useMemo, useState } from 'react';
import {
  addAgendaItem,
  deleteAgendaItem,
  placeMeal,
  restoreAgendaItem,
  setAgendaDone,
  setAgendaNote,
} from '../data/actions';
import { useFamily, type FamilyData } from '../data/store';
import { activityDef, activityLabel, allActivities, earnsStar, type ActivityDef } from '../lib/activities';
import type { AgendaItem, MenuEntry, Recipe, Slot } from '../lib/types';
import { quotasOf } from '../lib/stars';
import { SLOTS, slotLabel, todayKey, weekDays, type WeekDay } from '../lib/week';
import { CheckIcon, CloseIcon, PencilIcon, PlusIcon } from '../ui/Icons';
import { Sheet, tint, useToast } from '../ui/kit';
import { ActivityTypeForm } from './ActivityTypes';
import { playSound } from '../ui/sounds';
import { vibrate } from '../ui/haptics';
import { ComposeSheet, useAddToWeek, useRemoveFromMenu } from './Recipes';

const MONTHS_LONG = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const KIND_ORDER: Record<string, number> = { meal: 0, task: 1, date: 2, show: 3, zoo: 3, park: 3, holiday: 3, sea: 3, family: 3, walk: 4, hobby: 5, batch: 5, sport: 6, stretch: 7 };

type Data = Pick<FamilyData, 'menu' | 'recipesById' | 'family'>;

export function itemLabel(item: AgendaItem, data: Data): string {
  if (item.kind === 'meal') {
    const entry = data.menu.find((e) => e.id === item.menuEntryId);
    return entry?.recipeName ?? data.recipesById.get(item.recipeId ?? '')?.name ?? 'Repas';
  }
  const who = item.memberId ? data.family.members?.[item.memberId]?.name : undefined;
  return activityLabel(item, who, data.family);
}

export function itemColor(item: AgendaItem, data: Data): string {
  if (item.kind === 'meal') return data.recipesById.get(item.recipeId ?? '')?.color ?? 'var(--task-soft)';
  return activityDef(item.kind, data.family, item)?.soft ?? 'var(--task-soft)';
}

/* ------------------------------------------------------------------ */
/* Écran                                                               */
/* ------------------------------------------------------------------ */

export function WeekScreen({ onGoRecipes, onPrepare }: { onGoRecipes: () => void; onPrepare: () => void }) {
  const data = useFamily();
  const { week, agenda, menu } = data;
  const days = weekDays(week);
  const today = todayKey();
  const [open, setOpen] = useState<{ day: WeekDay; slot: Slot } | null>(null);
  const [entryOpen, setEntryOpen] = useState<string | null>(null);

  const byCell = useMemo(() => {
    const m = new Map<string, AgendaItem[]>();
    for (const a of agenda) {
      const k = `${a.date}|${a.slot}`;
      m.set(k, [...(m.get(k) ?? []), a]);
    }
    m.forEach((list) => list.sort((a, b) => (KIND_ORDER[a.kind] ?? 9) - (KIND_ORDER[b.kind] ?? 9)));
    return m;
  }, [agenda]);

  const placedCount = (entryId: string) => agenda.filter((a) => a.menuEntryId === entryId).length;
  const toPlace = menu.filter((e) => !placedCount(e.id)).length;
  const entry = entryOpen ? menu.find((e) => e.id === entryOpen) : undefined;

  return (
    <div className="stack" style={{ gap: 8 }}>
      <button className="btn btn-small prepare-btn" onClick={onPrepare}>
        Préparer la semaine (menu, repas, séances)
      </button>
      <div className="menu-strip" aria-label="Au menu cette semaine">
        <span className="menu-strip-label">
          Au menu
          {menu.length > 0 && <small>{toPlace ? `${toPlace} à placer` : 'tout placé'}</small>}
        </span>
        {menu.length === 0 ? (
          <button className="menu-chip unplaced" onClick={onGoRecipes}>
            <PlusIcon size={16} /> Choisir des recettes
          </button>
        ) : (
          menu.map((e) => {
            const placed = placedCount(e.id) > 0;
            return (
              <button
                key={e.id}
                className={`menu-chip tint${placed ? '' : ' unplaced'}`}
                style={tint(data.recipesById.get(e.recipeId)?.color ?? 'var(--task-soft)')}
                onClick={() => setEntryOpen(e.id)}
                aria-label={`${e.recipeName}, ${placed ? 'placé' : 'à placer'}`}
              >
                {e.recipeName}
              </button>
            );
          })
        )}
      </div>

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
                  {list.length === 0 && <PlusIcon size={16} />}
                  {list.slice(0, 2).map((i, k) => (
                    <span key={i.id} className={`cell-chip tint${i.done ? ' done' : ''}`} style={tint(itemColor(i, data))}>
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

      {open && <SlotSheet day={open.day} slot={open.slot} onClose={() => setOpen(null)} />}
      {entry && <MenuEntrySheet entry={entry} days={days} onClose={() => setEntryOpen(null)} />}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Recette au menu                                                     */
/* ------------------------------------------------------------------ */

function MenuEntrySheet({ entry, days, onClose }: { entry: MenuEntry; days: WeekDay[]; onClose: () => void }) {
  const { agenda } = useFamily();
  const removeFromMenu = useRemoveFromMenu();
  const where = agenda
    .filter((a) => a.menuEntryId === entry.id)
    .map((a) => `${days.find((d) => d.key === a.date)?.long.toLowerCase() ?? a.date} ${slotLabel(a.slot).toLowerCase()}`);

  return (
    <Sheet title={entry.recipeName} subtitle={entry.detail ?? `${entry.servings} personne${entry.servings > 1 ? 's' : ''}`} onClose={onClose}>
      <p className="hint" style={{ color: 'var(--ink-2)' }}>
        {where.length ? `Placé : ${where.join(', ')}.` : 'Pas encore placé : touchez un créneau de la semaine pour le placer.'}
      </p>
      <button
        className="btn btn-danger btn-block"
        aria-label={`Retirer ${entry.recipeName} du menu`}
        onClick={() => {
          removeFromMenu(entry);
          onClose();
        }}
      >
        Retirer du menu
      </button>
    </Sheet>
  );
}

/* ------------------------------------------------------------------ */
/* Créneau                                                             */
/* ------------------------------------------------------------------ */

export function AgendaRow({ item, onEdited }: { item: AgendaItem; onEdited?: () => void }) {
  const data = useFamily();
  const { fid } = data;
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [note, setNote] = useState(item.note ?? '');
  const label = itemLabel(item, data);

  return (
    <div className="agenda-row">
      <div className="row" style={{ gap: 10 }}>
        <span className="dot" style={{ background: itemColor(item, data) }} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 800 }}>{label}</div>
          {item.kind === 'meal' && data.menu.find((e) => e.id === item.menuEntryId)?.detail && (
            <div className="sub">{data.menu.find((e) => e.id === item.menuEntryId)?.detail}</div>
          )}
          {item.note && !editing && <div className="sub">{item.note}</div>}
        </div>
        {item.kind !== 'meal' && (
          <button
            className="done-btn"
            aria-pressed={Boolean(item.done)}
            onClick={() => {
              setAgendaDone(fid, item, !item.done);
              if (!item.done) {
                const star = earnsStar(item, data.family);
                playSound(star ? 'star' : 'check');
                vibrate(star ? 'star' : 'check');
              }
            }}
          >
            {item.done && <CheckIcon size={16} />}
            {item.done ? 'Fait' : 'À faire'}
          </button>
        )}
        {item.kind !== 'meal' && (
          <button className="icon-btn" aria-label={`Commentaire de ${label}`} aria-expanded={editing} onClick={() => setEditing(!editing)}>
            <PencilIcon size={18} />
          </button>
        )}
        <button
          className="icon-btn"
          aria-label={`Enlever ${label} de ce créneau`}
          onClick={() => {
            deleteAgendaItem(fid, item);
            toast(`${label} enlevé`, { label: 'Annuler', run: () => restoreAgendaItem(fid, item) });
          }}
        >
          <CloseIcon size={20} />
        </button>
      </div>
      {editing && (
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault();
            setAgendaNote(fid, item.id, note);
            setEditing(false);
            onEdited?.();
          }}
        >
          <label className="sr-only" htmlFor={`note-${item.id}`}>
            Commentaire
          </label>
          <input id={`note-${item.id}`} className="input grow" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Petit commentaire" autoFocus />
          <button className="btn" type="submit">
            OK
          </button>
        </form>
      )}
    </div>
  );
}

function SlotSheet({ day, slot, onClose }: { day: WeekDay; slot: Slot; onClose: () => void }) {
  const data = useFamily();
  const { fid, user, week, agenda, menu, members, recipes, me } = data;
  const toast = useToast();
  const addToWeek = useAddToWeek();
  const [catalog, setCatalog] = useState(false);
  const [composeFor, setComposeFor] = useState<Recipe | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [who, setWho] = useState('');
  const [text, setText] = useState('');
  const items = agenda.filter((a) => a.date === day.key && a.slot === slot);
  const title = `${day.long} ${day.dayOfMonth} · ${slotLabel(slot)}`;
  const base = { week, date: day.key, slot };
  const keyOf = (d: ActivityDef) => (d.activityId ? `custom:${d.activityId}` : d.kind);
  // Une activité qui est un objectif de la semaine reste proposée, même si elle avait été supprimée.
  const defs = allActivities(data.family, true).filter((d) => !d.hidden || members.some((m) => ((quotasOf(m) as unknown as Record<string, number>)[d.kind] ?? 0) > 0));
  const def = defs.find((d) => keyOf(d) === selected);
  const kind = def?.kind;
  const isTask = kind === 'task';

  const choose = (d: ActivityDef) => {
    setSelected(keyOf(d));
    setCreating(false);
    setWho(d.needsMember ? me.id : '');
  };

  const chip = (a: ActivityDef) => {
    const on = selected === keyOf(a);
    return (
      <button
        key={keyOf(a)}
        role="radio"
        aria-checked={on}
        className={`chip activity-chip${on ? '' : ' tint'}`}
        style={on ? { background: a.strong, borderColor: a.strong, color: '#fff' } : { ...tint(a.soft), borderColor: a.strong }}
        onClick={() => choose(a)}
      >
        {a.label}
      </button>
    );
  };

  const placedWhere = (entryId: string) => {
    const n = agenda.filter((a) => a.menuEntryId === entryId).length;
    return n ? `déjà placé${n > 1 ? ` ${n} fois` : ''}` : '';
  };

  const addActivity = (e: React.FormEvent) => {
    e.preventDefault();
    if (!kind || !def) return;
    const t = text.trim();
    if (isTask && !t) return;
    addAgendaItem(fid, user.uid, {
      ...base,
      kind,
      memberId: who || undefined,
      text: isTask ? t : undefined,
      note: !isTask && t ? t : undefined,
      activityId: def.activityId,
      label: def.activityId ? def.label : undefined,
      done: false,
    });
    const person = members.find((m) => m.id === who)?.name;
    const label = isTask ? t : def.label;
    toast(`Ajouté à l’agenda : ${person ? `${label} · ${person}` : label} (${day.short.toLowerCase()} ${slotLabel(slot).toLowerCase()})`);
    onClose();
  };

  return (
    <Sheet title={title} onClose={onClose} tall>
      {items.length > 0 && (
        <div className="list-card">
          {items.map((i) => (
            <AgendaRow key={i.id} item={i} />
          ))}
        </div>
      )}

      <div className="section-title">Repas au menu</div>
      {menu.length === 0 && <p className="hint">Le menu de la semaine est vide. Choisissez une recette ci-dessous.</p>}
      {menu.map((e) => (
        <button
          key={e.id}
          className="option tint"
          style={tint(data.recipesById.get(e.recipeId)?.color ?? 'var(--task-soft)')}
          onClick={() => {
            placeMeal(fid, user.uid, week, day.key, slot, e);
            toast(`Au menu ${day.short.toLowerCase()} ${slotLabel(slot).toLowerCase()} : ${e.recipeName}`);
            onClose();
          }}
        >
          <span>
            {e.recipeName}
            {e.detail && <span className="sub" style={{ display: 'block', fontWeight: 600 }}>{e.detail}</span>}
          </span>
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
            className="option tint"
            style={tint(r.color)}
            onClick={() => {
              if (r.compose?.length) {
                setComposeFor(r);
                return;
              }
              const entryId = addToWeek(r);
              addAgendaItem(fid, user.uid, { ...base, kind: 'meal', menuEntryId: entryId, recipeId: r.id });
              onClose();
            }}
          >
            {r.name}
            <span className="sub">{r.compose?.length ? 'à composer' : '+ courses'}</span>
          </button>
        ))}

      <div className="section-title">Activité</div>
      <div className="stack" style={{ gap: 8 }} role="radiogroup" aria-label="Type d’activité">
        <div className="chips wrap">
          {defs.filter((a) => !a.yearly).map(chip)}
          <button
            className="chip"
            aria-expanded={creating}
            onClick={() => {
              setCreating(!creating);
              setSelected(null);
            }}
          >
            + Nouvelle
          </button>
        </div>
        {defs.some((a) => a.yearly) && (
          <>
            <span className="filter-label">Sorties de l’année</span>
            <div className="chips wrap">{defs.filter((a) => a.yearly).map(chip)}</div>
          </>
        )}
      </div>

      {creating && (
        <div className="card">
          <ActivityTypeForm
            submitLabel="Créer et choisir"
            onDone={(t) => {
              setCreating(false);
              setSelected(`custom:${t.id}`);
              setWho('');
            }}
          />
        </div>
      )}

      {def && (
        <form className="card stack" onSubmit={addActivity}>
          <div className="field">
            Pour qui
            <div className="chips wrap" role="radiogroup" aria-label="Pour qui">
              {!def.needsMember && (
                <button type="button" className="chip" role="radio" aria-checked={who === ''} onClick={() => setWho('')}>
                  Tout le monde
                </button>
              )}
              {members.map((m) => (
                <button key={m.id} type="button" className="chip" role="radio" aria-checked={who === m.id} onClick={() => setWho(m.id)}>
                  {m.name}
                </button>
              ))}
            </div>
          </div>
          <label className="field">
            {isTask ? 'Intitulé de la tâche' : 'Commentaire (facultatif)'}
            <input
              className="input"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={
                isTask
                  ? 'Ex. Rendez-vous médecin, ménage…'
                  : kind === 'date'
                    ? 'Ex. Ciné puis resto'
                    : kind === 'batch'
                      ? 'Ex. 3 plats pour la semaine'
                      : kind === 'walk'
                        ? 'Ex. Forêt, 1 h'
                        : kind === 'hobby'
                          ? 'Ex. Lecture, peinture, modélisme'
                          : 'Petit commentaire'
              }
            />
          </label>
          <button className="btn btn-primary" type="submit" disabled={isTask && !text.trim()}>
            Ajouter {isTask ? 'la tâche' : `« ${def.label} »`}
          </button>
        </form>
      )}
      {composeFor && (
        <ComposeSheet
          recipe={composeFor}
          onClose={() => setComposeFor(null)}
          onAdded={(entryId) => {
            addAgendaItem(fid, user.uid, { ...base, kind: 'meal', menuEntryId: entryId, recipeId: composeFor.id });
            onClose();
          }}
        />
      )}
    </Sheet>
  );
}
