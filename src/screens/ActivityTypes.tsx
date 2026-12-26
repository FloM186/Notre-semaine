import { useState } from 'react';
import { deleteActivityType, newId, saveActivityOverride, saveActivityType } from '../data/actions';
import { useFamily } from '../data/store';
import { ACTIVITIES, CUSTOM_COLORS, allActivities, type ActivityDef } from '../lib/activities';
import type { ActivityOverride, ActivityType } from '../lib/types';
import { useToast } from '../ui/kit';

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

  return (
    <form
      className="stack"
      style={{ gap: 10 }}
      onSubmit={(e) => {
        e.preventDefault();
        const l = label.trim();
        if (!l) return;
        const t: ActivityType = { id: initial?.id ?? newId(), label: l, color, yearly };
        saveActivityType(fid, t);
        toast(initial ? `Activité renommée : ${l}` : `Nouvelle activité : ${l}`);
        if (!initial) {
          setLabel('');
          setYearly(false);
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
      <button className="btn btn-primary" type="submit" disabled={!label.trim()}>
        {submitLabel}
      </button>
    </form>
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

/** Activité de base : nom et couleur modifiables, suppression réversible (elle est seulement masquée). */
function BuiltinEditor({ kind }: { kind: string }) {
  const { fid, family } = useFamily();
  const toast = useToast();
  const base = ACTIVITIES.find((a) => a.kind === kind)!;
  const o = family.activityOverrides?.[kind];
  const [label, setLabel] = useState(o?.label ?? base.label);
  const [color, setColor] = useState<number | undefined>(o?.color);
  const save = (next: ActivityOverride) => saveActivityOverride(fid, kind, next);

  return (
    <form
      className="stack"
      style={{ gap: 10 }}
      onSubmit={(e) => {
        e.preventDefault();
        const l = label.trim();
        save({ ...o, label: l && l !== base.label ? l : undefined, color });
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
      <button className="btn btn-primary" type="submit">
        Enregistrer
      </button>
      {o?.hidden ? (
        <button
          type="button"
          className="btn"
          onClick={() => {
            save({ ...o, hidden: false });
            toast(`« ${label || base.label} » est de nouveau proposée`);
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
            toast(`« ${label || base.label} » n’est plus proposée (les activités déjà prévues restent)`, {
              label: 'Annuler',
              run: () => saveActivityOverride(fid, kind, before),
            });
          }}
        >
          Supprimer cette activité
        </button>
      )}
    </form>
  );
}
