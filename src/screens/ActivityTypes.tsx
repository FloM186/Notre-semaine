import { useState } from 'react';
import { deleteActivityType, newId, patchMember, saveActivityOverride, saveActivityType } from '../data/actions';
import { useFamily } from '../data/store';
import { ACTIVITIES, CUSTOM_COLORS, allActivities, type ActivityDef } from '../lib/activities';
import type { ActivityOverride, ActivityType } from '../lib/types';
import { quotasOf } from '../lib/stars';
import { Stepper, useToast } from '../ui/kit';

/** Création ou modification d'un type d'activité : un nom et une couleur. */
export function ActivityTypeForm({
  initial,
  submitLabel,
  onDone,
}: {
  initial?: ActivityType;
  submitLabel: string;
  onDone?: (t: ActivityType) => void;
}) {
  const { fid, family } = useFamily();
  const toast = useToast();
  const used = Object.keys(family.activityTypes ?? {}).length;
  const [label, setLabel] = useState(initial?.label ?? '');
  const [color, setColor] = useState(initial?.color ?? used % CUSTOM_COLORS.length);
  const [yearly, setYearly] = useState(Boolean(initial?.yearly));
  const [goal, setGoal] = useState(initial?.yearlyGoal ?? 1);

  return (
    <form
      className="stack"
      style={{ gap: 10 }}
      onSubmit={(e) => {
        e.preventDefault();
        const l = label.trim();
        if (!l) return;
        const t: ActivityType = { id: initial?.id ?? newId(), label: l, color, yearly, yearlyGoal: yearly ? goal : undefined };
        saveActivityType(fid, t);
        toast(initial ? `Activité renommée : ${l}` : `Nouvelle activité : ${l}`);
        if (!initial) {
          setLabel('');
          setYearly(false);
          setGoal(1);
        }
        onDone?.(t);
      }}
    >
      <label className="field">
        Nom de l’activité
        <input className="input" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Ex. Piscine, Jardinage, Musée…" maxLength={40} />
      </label>
      <div className="swatches" role="radiogroup" aria-label="Couleur de l’activité">
        {CUSTOM_COLORS.map((c, k) => (
          <button
            key={k}
            type="button"
            className="swatch"
            role="radio"
            aria-checked={color === k}
            aria-label={`Couleur ${k + 1}`}
            style={{ background: c.soft, borderColor: c.strong, width: 38, height: 38 }}
            onClick={() => setColor(k)}
          />
        ))}
      </div>
      <label className="switch-row">
        <input type="checkbox" checked={yearly} onChange={(e) => setYearly(e.target.checked)} />
        Sortie de l’année (à faire au moins une fois par an)
      </label>
      {yearly && <YearlyGoal value={goal} onChange={setGoal} />}
      <button className="btn btn-primary" type="submit" disabled={!label.trim()}>
        {submitLabel}
      </button>
    </form>
  );
}

/** « Fois par an » : objectif d'une sortie de l'année. */
function YearlyGoal({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  return (
    <div className="row" style={{ justifyContent: 'space-between' }}>
      <span style={{ fontWeight: 700 }}>Fois par an</span>
      <Stepper value={value} min={1} max={52} label="Fois par an" onChange={onChange} />
    </div>
  );
}

/** Gestion de toutes les activités (de base et créées) : on en choisit une, puis on la modifie ou la supprime. */
export function ActivityTypesManager() {
  const { family } = useFamily();
  const all = allActivities(family, true);
  const keyOf = (d: ActivityDef) => (d.activityId ? `custom:${d.activityId}` : d.kind);
  const [selected, setSelected] = useState('new');
  const def = all.find((d) => keyOf(d) === selected);
  const custom = def?.activityId ? family.activityTypes?.[def.activityId] : undefined;

  return (
    <div className="card stack">
      <div className="field">
        <label htmlFor="activity-pick">Activité</label>
        <select id="activity-pick" className="select" value={def || selected === 'new' ? selected : 'new'} onChange={(e) => setSelected(e.target.value)}>
          <option value="new">+ Nouvelle activité</option>
          {all.map((d) => (
            <option key={keyOf(d)} value={keyOf(d)}>
              {d.label}
              {d.hidden ? ' (supprimée)' : ''}
            </option>
          ))}
        </select>
      </div>
      {!def && <ActivityTypeForm key="new" submitLabel="Créer l’activité" onDone={(t) => setSelected(`custom:${t.id}`)} />}
      {custom && <CustomEditor key={custom.id} type={custom} onDeleted={() => setSelected('new')} />}
      {def && !def.activityId && <BuiltinEditor key={def.kind} kind={def.kind} />}
    </div>
  );
}

function CustomEditor({ type, onDeleted }: { type: ActivityType; onDeleted: () => void }) {
  const { fid } = useFamily();
  const toast = useToast();
  return (
    <>
      <ActivityTypeForm initial={type} submitLabel="Enregistrer" />
      <button
        type="button"
        className="btn btn-danger"
        onClick={() => {
          deleteActivityType(fid, type.id);
          toast(`« ${type.label} » supprimée (les activités déjà prévues restent)`, { label: 'Annuler', run: () => saveActivityType(fid, type) });
          onDeleted();
        }}
      >
        Supprimer cette activité
      </button>
    </>
  );
}

type GoalKind = 'sport' | 'stretch' | 'date' | 'walk';
const isGoal = (kind: string): kind is GoalKind => ['sport', 'stretch', 'date', 'walk'].includes(kind);

/** Activité de base : nom et couleur modifiables, suppression réversible (elle est seulement masquée). */
function BuiltinEditor({ kind }: { kind: string }) {
  const { fid, family } = useFamily();
  const toast = useToast();
  const base = ACTIVITIES.find((a) => a.kind === kind)!;
  const o = family.activityOverrides?.[kind];
  const [label, setLabel] = useState(o?.label ?? base.label);
  const [color, setColor] = useState<number | undefined>(o?.color);
  const [goal, setGoal] = useState(o?.yearlyGoal ?? base.goal ?? 1);
  const save = (next: ActivityOverride) => saveActivityOverride(fid, kind, next);

  return (
    <form
      className="stack"
      style={{ gap: 10 }}
      onSubmit={(e) => {
        e.preventDefault();
        const l = label.trim();
        save({ ...o, label: l && l !== base.label ? l : undefined, color, yearlyGoal: goal !== (base.goal ?? 1) ? goal : undefined });
        toast(`Activité enregistrée : ${l || base.label}`);
      }}
    >
      <label className="field">
        Nom de l’activité
        <input className="input" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={40} />
      </label>
      <div className="swatches" role="radiogroup" aria-label="Couleur de l’activité">
        <button
          type="button"
          className="swatch"
          role="radio"
          aria-checked={color === undefined}
          aria-label="Couleur d’origine"
          style={{ background: base.soft, borderColor: base.strong, width: 38, height: 38 }}
          onClick={() => setColor(undefined)}
        />
        {CUSTOM_COLORS.map((c, k) => (
          <button
            key={k}
            type="button"
            className="swatch"
            role="radio"
            aria-checked={color === k}
            aria-label={`Couleur ${k + 1}`}
            style={{ background: c.soft, borderColor: c.strong, width: 38, height: 38 }}
            onClick={() => setColor(k)}
          />
        ))}
      </div>
      {base.yearly && <YearlyGoal value={goal} onChange={setGoal} />}
      <button className="btn btn-primary" type="submit">
        Enregistrer
      </button>
      {o?.hidden ? (
        <button
          type="button"
          className="btn"
          onClick={() => {
            save({ ...o, hidden: false });
            const noGoal = isGoal(kind) && Object.values(family.members).every((m) => quotasOf(m)[kind] === 0);
            toast(`« ${label || base.label} » est de nouveau proposée${noGoal ? ' (objectif de la semaine à régler dans Réglages, Famille)' : ''}`);
          }}
        >
          Rétablir cette activité
        </button>
      ) : (
        <button
          type="button"
          className="btn btn-danger"
          onClick={() => {
            const before = o ?? null;
            save({ ...o, hidden: true });
            // Un objectif de la semaine sur une activité supprimée serait impossible à atteindre.
            const goals = isGoal(kind)
              ? Object.values(family.members)
                  .filter((m) => quotasOf(m)[kind] > 0)
                  .map((m) => ({ id: m.id, was: m.quotas?.[kind] }))
              : [];
            if (isGoal(kind)) goals.forEach((g) => patchMember(fid, g.id, { quotas: { [kind]: 0 } }));
            toast(`« ${label || base.label} » n’est plus proposée (les activités déjà prévues restent)`, {
              label: 'Annuler',
              run: () => {
                saveActivityOverride(fid, kind, before);
                goals.forEach((g) => patchMember(fid, g.id, { quotas: { [kind]: g.was } }));
              },
            });
          }}
        >
          Supprimer cette activité
        </button>
      )}
    </form>
  );
}
