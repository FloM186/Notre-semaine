import { useMemo, useState } from 'react';
import { addAgendaItem, addRecipeToWeek, placeMeal } from '../data/actions';
import { useFamily } from '../data/store';
import { activityDef, compareRecipes, FREQUENCIES, frequencyOf } from '../lib/activities';
import { pantryOf } from '../lib/pantry';
import { quotasOf } from '../lib/stars';
import type { MenuEntry, Slot } from '../lib/types';
import { SLOTS, todayKey, weekDays, weekNumber, weekRangeLabel, type WeekDay } from '../lib/week';
import { groupRows } from './Shopping';
import { Sheet, tint } from '../ui/kit';

type Kind = 'sport' | 'stretch' | 'date' | 'walk';
type Spot = `${string}|${Slot}`;

/**
 * Créneaux libres pour les repas, dans l'ordre où on les propose : les soirs du lundi au dimanche,
 * puis les midis du week-end, puis les midis de semaine. Les jours passés sont ignorés.
 */
export function freeMealSpots(days: WeekDay[], taken: Set<Spot>, today = todayKey()): Spot[] {
  const future = days.filter((d) => d.key >= today);
  const order: Spot[] = [
    ...future.map((d) => `${d.key}|soir` as Spot),
    ...future.filter((d) => d.index >= 5).map((d) => `${d.key}|midi` as Spot),
    ...future.filter((d) => d.index < 5).map((d) => `${d.key}|midi` as Spot),
  ];
  return order.filter((s) => !taken.has(s));
}

const spotLabel = (days: WeekDay[], spot: Spot) => {
  const [key, slot] = spot.split('|') as [string, Slot];
  const d = days.find((x) => x.key === key);
  return `${d?.long ?? key} ${SLOTS.find((s) => s.id === slot)?.label.toLowerCase() ?? slot}`;
};

/** « Préparer la semaine » : menu, placement des repas, séances. Les courses se remplissent toutes seules. */
export function PrepareWeekSheet({ onClose, onGo }: { onClose: () => void; onGo: (tab: 'semaine' | 'courses') => void }) {
  const data = useFamily();
  const { fid, user, week, menu, agenda, recipes, members, family, shop, items } = data;
  const days = useMemo(() => weekDays(week), [week]);
  const [step, setStep] = useState(1);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [added, setAdded] = useState<MenuEntry[]>([]);
  const [placement, setPlacement] = useState<Record<string, Spot | ''>>({});
  const [placed, setPlaced] = useState(0);
  const [slot, setSlot] = useState<Slot>('soir');
  const [plan, setPlan] = useState<Record<string, Set<string>>>({});
  const [planned, setPlanned] = useState(0);
  const pantry = pantryOf(family);

  const onMenu = useMemo(() => new Set(menu.map((e) => e.recipeId)), [menu]);
  const choices = recipes.filter((r) => !r.compose?.length);
  const allEntries = [...menu, ...added.filter((a) => !menu.some((m) => m.id === a.id))];
  const unplaced = allEntries.filter((e) => !agenda.some((a) => a.menuEntryId === e.id));

  /* Étape 1 → 2 : les recettes choisies vont au menu (et leurs ingrédients aux courses). */
  const validateMenu = () => {
    const news: MenuEntry[] = [];
    for (const id of picked) {
      const r = recipes.find((x) => x.id === id);
      if (!r || onMenu.has(id)) continue;
      const { entryId } = addRecipeToWeek(shop, week, r, r.servings || 4, undefined, pantry);
      news.push({ id: entryId, week, recipeId: r.id, recipeName: r.name, servings: r.servings || 4, contrib: [] });
    }
    setAdded(news);
    // Placement proposé d'office dans les créneaux libres.
    const taken = new Set(agenda.filter((a) => a.kind === 'meal').map((a) => `${a.date}|${a.slot}` as Spot));
    const free = freeMealSpots(days, taken);
    const toPlace = [...menu, ...news].filter((e) => !agenda.some((a) => a.menuEntryId === e.id));
    setPlacement(Object.fromEntries(toPlace.map((e, i) => [e.id, free[i] ?? ''])));
    setStep(2);
  };

  /* Étape 2 → 3 : les repas sont placés. */
  const validatePlacement = () => {
    let n = 0;
    for (const e of unplaced) {
      const spot = placement[e.id];
      if (!spot) continue;
      const [date, s] = spot.split('|') as [string, Slot];
      placeMeal(fid, user.uid, week, date, s, e);
      n++;
    }
    setPlaced(n);
    setStep(3);
  };

  /* Objectifs : ce qui est déjà prévu cette semaine, et ce qu'il reste à prévoir. */
  const goals = useMemo(() => {
    const out: Array<{ key: string; kind: Kind; memberId?: string; label: string; quota: number; already: number }> = [];
    // Dates et balades se prévoient pour tout le monde : l'objectif le plus haut suffit.
    const shared = { date: 0, walk: 0 };
    for (const m of members) {
      const q = quotasOf(m);
      for (const kind of ['sport', 'stretch'] as const) {
        if (!q[kind]) continue;
        const already = agenda.filter((a) => a.kind === kind && a.memberId === m.id).length;
        out.push({ key: `${kind}:${m.id}`, kind, memberId: m.id, label: `${activityDef(kind, family)?.label ?? kind} · ${m.name}`, quota: q[kind], already });
      }
      shared.date = Math.max(shared.date, q.date);
      shared.walk = Math.max(shared.walk, q.walk);
    }
    for (const kind of ['date', 'walk'] as const) {
      if (!shared[kind]) continue;
      const already = agenda.filter((a) => a.kind === kind).length;
      out.push({ key: `${kind}:`, kind, label: `${activityDef(kind, family)?.label ?? kind} · tout le monde`, quota: shared[kind], already });
    }
    return out;
  }, [members, agenda, family]);

  const toggleDay = (goal: string, dayKey: string) => {
    const cur = new Set(plan[goal] ?? []);
    if (cur.has(dayKey)) cur.delete(dayKey);
    else cur.add(dayKey);
    setPlan({ ...plan, [goal]: cur });
  };

  /* Étape 3 → 4 : les séances choisies sont ajoutées à l'agenda. */
  const validateSport = () => {
    let n = 0;
    for (const g of goals) {
      for (const date of plan[g.key] ?? []) {
        addAgendaItem(fid, user.uid, { week, date, slot, kind: g.kind, memberId: g.memberId, done: false });
        n++;
      }
    }
    setPlanned(n);
    setStep(4);
  };

  const toBuy = groupRows(items).filter((r) => !r.checked).length;
  const futureDays = days.filter((d) => d.key >= todayKey());

  return (
    <Sheet title="Préparer la semaine" subtitle={`Semaine ${weekNumber(week)} · ${weekRangeLabel(week)}`} onClose={onClose} tall>
      {step < 4 && (
        <ol className="steps-bar" aria-label={`Étape ${step} sur 3`}>
          {['Menu', 'Repas', 'Séances'].map((label, i) => (
            <li key={label} aria-current={step === i + 1 ? 'step' : undefined} className={step > i + 1 ? 'done' : ''}>
              {i + 1}. {label}
            </li>
          ))}
        </ol>
      )}

      {step === 1 && (
        <>
          <p className="hint">Touchez les recettes de la semaine. Leurs ingrédients partiront dans les courses (sauf le placard).</p>
          {FREQUENCIES.map((f) => {
            const list = choices.filter((r) => frequencyOf(r) === f.id).sort(compareRecipes);
            if (!list.length) return null;
            return (
              <section key={f.id} className="stack" style={{ gap: 8 }} aria-label={f.plural}>
                <div className="section-title" style={{ margin: 0 }}>
                  {f.plural}
                </div>
                <div className="chips wrap">
                  {list.map((r) => {
                    const already = onMenu.has(r.id);
                    return (
                      <button
                        key={r.id}
                        className="chip plan-chip tint"
                        style={tint(r.color)}
                        aria-pressed={already || picked.has(r.id)}
                        disabled={already}
                        onClick={() => {
                          const next = new Set(picked);
                          if (next.has(r.id)) next.delete(r.id);
                          else next.add(r.id);
                          setPicked(next);
                        }}
                      >
                        {r.name}
                        {already ? ' · déjà au menu' : ''}
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })}
          <div className="plan-foot">
            <span className="hint" role="status">
              {menu.length + picked.size} repas au menu
            </span>
            <button className="btn btn-primary" onClick={validateMenu}>
              {picked.size ? `Ajouter ${picked.size} recette${picked.size > 1 ? 's' : ''}` : 'Suivant'}
            </button>
          </div>
        </>
      )}

      {step === 2 && (
        <>
          {unplaced.length === 0 ? (
            <p className="hint">Tous les repas du menu sont déjà placés.</p>
          ) : (
            <>
              <p className="hint">Créneaux proposés : à changer si besoin.</p>
              <ul className="plan-list">
                {unplaced.map((e) => (
                  <li key={e.id}>
                    <label className="field">
                      {e.recipeName}
                      <select
                        className="select"
                        value={placement[e.id] ?? ''}
                        onChange={(ev) => setPlacement({ ...placement, [e.id]: ev.target.value as Spot | '' })}
                      >
                        <option value="">Plus tard</option>
                        {futureDays.flatMap((d) =>
                          (['midi', 'soir'] as Slot[]).map((s) => (
                            <option key={`${d.key}|${s}`} value={`${d.key}|${s}`}>
                              {spotLabel(days, `${d.key}|${s}`)}
                            </option>
                          )),
                        )}
                      </select>
                    </label>
                  </li>
                ))}
              </ul>
            </>
          )}
          <div className="plan-foot">
            <button className="btn" onClick={() => setStep(3)}>
              Passer
            </button>
            <button className="btn btn-primary" onClick={validatePlacement} disabled={unplaced.length === 0}>
              Placer les repas
            </button>
          </div>
        </>
      )}

      {step === 3 && (
        <>
          {goals.length === 0 ? (
            <p className="hint">Aucun objectif de séance n’est réglé (Réglages › Famille).</p>
          ) : (
            <>
              <label className="field">
                Créneau des séances
                <select className="select" value={slot} onChange={(e) => setSlot(e.target.value as Slot)}>
                  {SLOTS.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </label>
              {goals.map((g) => {
                const chosen = plan[g.key] ?? new Set<string>();
                return (
                  <section key={g.key} className="stack" style={{ gap: 8 }} aria-label={g.label}>
                    <div style={{ fontWeight: 800 }}>
                      {g.label}{' '}
                      <span className="sub">
                        · objectif {g.quota}, prévu {g.already + chosen.size}
                      </span>
                    </div>
                    <div className="chips wrap" role="group" aria-label={`Jours : ${g.label}`}>
                      {futureDays.map((d) => (
                        <button key={d.key} className="chip chip-small" aria-pressed={chosen.has(d.key)} onClick={() => toggleDay(g.key, d.key)}>
                          {d.short}
                        </button>
                      ))}
                    </div>
                  </section>
                );
              })}
            </>
          )}
          <div className="plan-foot">
            <button className="btn" onClick={() => setStep(4)}>
              Passer
            </button>
            <button className="btn btn-primary" onClick={validateSport} disabled={!Object.values(plan).some((s) => s.size)}>
              Ajouter les séances
            </button>
          </div>
        </>
      )}

      {step === 4 && (
        <div className="stack" role="status">
          <div className="card stack">
            <strong style={{ fontSize: 20 }}>La semaine {weekNumber(week)} est prête !</strong>
            <ul className="recap-list">
              <li>{allEntries.length} repas au menu{placed ? `, dont ${placed} placé${placed > 1 ? 's' : ''} à l’instant` : ''}</li>
              {planned > 0 && (
                <li>
                  {planned} séance{planned > 1 ? 's' : ''} ajoutée{planned > 1 ? 's' : ''} à l’agenda
                </li>
              )}
              <li>
                {toBuy} article{toBuy > 1 ? 's' : ''} à acheter
              </li>
            </ul>
          </div>
          <div className="row">
            <button
              className="btn grow"
              onClick={() => {
                onClose();
                onGo('semaine');
              }}
            >
              Voir la semaine
            </button>
            <button
              className="btn btn-primary grow"
              onClick={() => {
                onClose();
                onGo('courses');
              }}
            >
              Voir les courses
            </button>
          </div>
        </div>
      )}
    </Sheet>
  );
}
