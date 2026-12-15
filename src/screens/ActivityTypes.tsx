import { useState } from 'react';
import { deleteActivityType, newId, saveActivityType } from '../data/actions';
import { useFamily } from '../data/store';
import { CUSTOM_COLORS, customDef } from '../lib/activities';
import type { ActivityType } from '../lib/types';
import { PencilIcon } from '../ui/Icons';
import { ConfirmButton, useToast } from '../ui/kit';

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

  return (
    <form
      className="stack"
      style={{ gap: 10 }}
      onSubmit={(e) => {
        e.preventDefault();
        const l = label.trim();
        if (!l) return;
        const t: ActivityType = { id: initial?.id ?? newId(), label: l, color };
        saveActivityType(fid, t);
        toast(initial ? `Activité renommée : ${l}` : `Nouvelle activité : ${l}`);
        if (!initial) setLabel('');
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
      <button className="btn btn-primary" type="submit" disabled={!label.trim()}>
        {submitLabel}
      </button>
    </form>
  );
}

/** Liste des activités créées par la famille, avec renommage et suppression. */
export function ActivityTypesManager() {
  const { fid, family } = useFamily();
  const toast = useToast();
  const [editing, setEditing] = useState<string | null>(null);
  const types = Object.values(family.activityTypes ?? {}).sort((a, b) => a.label.localeCompare(b.label, 'fr'));

  return (
    <div className="card stack">
      <div style={{ fontWeight: 800 }}>Vos activités</div>
      <p className="hint">
        En plus de Sport, Étirements, Date, Balade, Activité famille, Batch cooking et Tâche. Elles apparaissent dans les créneaux de la semaine.
      </p>
      {types.length > 0 && (
        <div className="list-card">
          {types.map((t) => {
            const def = customDef(t);
            return (
              <div className="agenda-row" key={t.id}>
                <div className="row" style={{ gap: 10 }}>
                  <span className="dot" style={{ background: def.strong }} />
                  <span style={{ flex: 1, fontWeight: 800 }}>{t.label}</span>
                  <button className="icon-btn" aria-label={`Modifier ${t.label}`} aria-expanded={editing === t.id} onClick={() => setEditing(editing === t.id ? null : t.id)}>
                    <PencilIcon size={18} />
                  </button>
                  <ConfirmButton
                    className="btn"
                    label="Supprimer"
                    confirmLabel="Confirmer"
                    ariaLabel={`Supprimer ${t.label}`}
                    onConfirm={() => {
                      deleteActivityType(fid, t.id);
                      toast(`« ${t.label} » supprimée (les activités déjà prévues restent)`);
                    }}
                  />
                </div>
                {editing === t.id && <ActivityTypeForm initial={t} submitLabel="Enregistrer" onDone={() => setEditing(null)} />}
              </div>
            );
          })}
        </div>
      )}
      <ActivityTypeForm submitLabel="Créer l’activité" />
    </div>
  );
}
