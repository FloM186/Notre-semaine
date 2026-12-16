import { doc, onSnapshot } from 'firebase/firestore';
import { useEffect, useMemo, useState } from 'react';
import { addManualItem, deleteItems, setItemChecked, updateItem } from '../data/actions';
import { useFamily } from '../data/store';
import { db } from '../firebase';
import { frequentItems, suggestItems, type HistoryEntry } from '../lib/suggest';
import { useLastShoppingChange, when } from './Sync';
import { playSound } from '../ui/sounds';
import { AISLES, formatShoppingQty, normalizeName } from '../lib/ingredients';
import type { ShoppingItem } from '../lib/types';
import { CheckIcon, DotsIcon, PlusIcon } from '../ui/Icons';
import { ConfirmButton, Sheet, useToast } from '../ui/kit';


function LastChange() {
  const last = useLastShoppingChange();
  if (!last) return null;
  return (
    <p className="hint" style={{ fontWeight: 700 }}>
      Dernière modification : {when(last.at)}, par {last.who}
    </p>
  );
}

/** Historique partagé des ajouts à la main (pour les suggestions). */
function useShoppingHistory(fid: string): Record<string, HistoryEntry> {
  const [history, setHistory] = useState<Record<string, HistoryEntry>>({});
  useEffect(
    () => onSnapshot(doc(db, 'families', fid, 'meta', 'historique'), (snap) => setHistory((snap.data()?.items as Record<string, HistoryEntry>) ?? {})),
    [fid],
  );
  return history;
}

const QTY_KEY = 'courses-quantites';

/** Afficher les quantités dans la liste (réglage propre à ce téléphone). */
function useShowQty(): [boolean, (v: boolean) => void] {
  const [on, setOn] = useState(() => {
    try {
      return localStorage.getItem(QTY_KEY) === '1';
    } catch {
      return false;
    }
  });
  const set = (v: boolean) => {
    setOn(v);
    try {
      localStorage.setItem(QTY_KEY, v ? '1' : '0');
    } catch {
      /* stockage indisponible : réglage gardé pour la session */
    }
  };
  return [on, set];
}

/** « 100 g », « 900 g + ×2 » : quantités cumulées d'une ligne, vides si non précisées. */
export function rowQty(row: { items: Pick<ShoppingItem, 'qty' | 'unit'>[] }): string {
  return row.items
    .map((i) => formatShoppingQty(i.qty, i.unit))
    .filter(Boolean)
    .join(' + ');
}

export function ShoppingScreen() {
  const { items, shop, fid, user, family, recipes } = useFamily();
  const toast = useToast();
  const [text, setText] = useState('');
  const [focused, setFocused] = useState(false);
  const history = useShoppingHistory(fid);
  const [editing, setEditing] = useState<Row | null>(null);
  const [showQty, setShowQty] = useShowQty();

  // Sans quantités, un même produit (« Riz » en grammes et « Riz » sans quantité) ne fait qu'une ligne.
  const rows = useMemo(() => groupRows(items), [items]);

  // Les articles à acheter sont rangés par rayon ; ceux déjà pris descendent dans « Dans le panier ».
  const sections = useMemo(() => {
    const byName = (a: Row, b: Row) => a.name.localeCompare(b.name, 'fr');
    const open = rows.filter((r) => !r.checked);
    const aisles = [...AISLES, ...new Set(open.map((r) => r.aisle).filter((a) => !(AISLES as readonly string[]).includes(a)))];
    const list = aisles
      .map((aisle) => ({ aisle, items: open.filter((r) => r.aisle === aisle).sort(byName) }))
      .filter((s) => s.items.length);
    const done = rows.filter((r) => r.checked).sort(byName);
    if (done.length) list.push({ aisle: 'Dans le panier', items: done });
    return list;
  }, [rows]);

  const checked = rows.filter((r) => r.checked);
  const toBuy = rows.length - checked.length;

  // Suggestions : pendant la saisie, ou articles fréquents quand le champ est vide.
  const onList = useMemo(() => new Set(rows.filter((r) => !r.checked).map((r) => r.key)), [rows]);
  const recipeNames = useMemo(() => [...new Set(recipes.flatMap((r) => r.ingredients.map((i) => i.name)))], [recipes]);
  const typing = text.trim().length > 0;
  const suggestions = typing
    ? suggestItems(text, { history, extra: recipeNames, exclude: onList, limit: 6 })
    : focused
      ? frequentItems(history, onList, 8)
      : [];

  const add = (value: string) => {
    const ing = addManualItem(shop, value, family.aisleMemory);
    if (ing) {
      toast(`${ing.name} ajouté · ${ing.aisle}`);
      setText('');
    }
  };

  return (
    <div className="stack">
      <LastChange />
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          add(text);
        }}
      >
        <label className="sr-only" htmlFor="new-item">
          Ajouter un article
        </label>
        <input
          id="new-item"
          className="input grow"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder="Ex. lait, pain, œufs"
          enterKeyHint="done"
          autoComplete="off"
          aria-describedby="suggestions-status"
        />
        <button className="btn btn-primary" type="submit" disabled={!text.trim()}>
          Ajouter
        </button>
      </form>
      <span id="suggestions-status" className="sr-only" aria-live="polite">
        {suggestions.length ? `${suggestions.length} suggestion${suggestions.length > 1 ? 's' : ''} sous le champ` : ''}
      </span>
      {suggestions.length > 0 && (
        <div className="suggestions">
          {!typing && <span className="filter-label">Souvent achetés</span>}
          <div className="chips wrap" role="group" aria-label={typing ? 'Suggestions' : 'Souvent achetés'}>
            {suggestions.map((sg) => (
              <button
                key={sg.name}
                type="button"
                className={`chip suggest-chip${sg.known ? ' known' : ''}`}
                // Garde le clavier ouvert pour enchaîner les ajouts.
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => add(sg.name)}
              >
                <PlusIcon size={14} />
                {sg.name}
              </button>
            ))}
          </div>
        </div>
      )}

      {items.length === 0 ? (
        <div className="empty">
          <strong>La liste est vide</strong>
          Ajoutez un article ci-dessus ou une recette au menu.
        </div>
      ) : (
        <div className="list-head">
          <p className="hint" style={{ fontWeight: 700 }}>
            {toBuy} article{toBuy > 1 ? 's' : ''} à acheter · {checked.length} coché{checked.length > 1 ? 's' : ''}
          </p>
          <button className="chip qty-toggle" aria-pressed={showQty} onClick={() => setShowQty(!showQty)}>
            Quantités
          </button>
        </div>
      )}

      {sections.map((s) => (
        <section key={s.aisle} aria-label={s.aisle}>
          <h2 className="section-title" style={{ marginBottom: 6 }}>
            {s.aisle}
          </h2>
          <div className="list-card">
            {s.items.map((i) => {
              const qty = showQty ? rowQty(i) : '';
              return (
                <div key={i.key} className={`item${i.checked ? ' checked' : ''}`}>
                  <button className="item-toggle" aria-pressed={i.checked} onClick={() => {
                      i.items.forEach((x) => setItemChecked(fid, user.uid, x, !i.checked));
                      if (!i.checked) playSound('check');
                    }}>
                    <span className="check" aria-hidden="true">
                      {i.checked && <CheckIcon size={16} />}
                    </span>
                    <span className="item-text">
                      <span className="item-name">
                        {i.name}
                        {qty && <span className="item-qty"> · {qty}</span>}
                      </span>
                      {i.sources.length > 0 && <span className="sub">Pour : {i.sources.join(', ')}</span>}
                    </span>
                  </button>
                  <button className="item-edit" aria-label={`Modifier ${i.name}`} onClick={() => setEditing(i)}>
                    <DotsIcon size={20} />
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      ))}

      {checked.length > 0 && (
        <ConfirmButton
          className="btn btn-block"
          label={`Retirer les ${checked.length} article${checked.length > 1 ? 's' : ''} coché${checked.length > 1 ? 's' : ''}`}
          confirmLabel="Confirmer le retrait"
          onConfirm={() => {
            deleteItems(
              fid,
              checked.flatMap((r) => r.items.map((i) => i.id)),
            );
            toast('Articles cochés retirés');
          }}
        />
      )}

      {editing && <ItemSheet row={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

interface Row {
  key: string;
  name: string;
  aisle: string;
  checked: boolean;
  sources: string[];
  items: ShoppingItem[];
}

export function groupRows(items: ShoppingItem[]): Row[] {
  const map = new Map<string, Row>();
  for (const i of items) {
    const key = normalizeName(i.name);
    const row = map.get(key);
    if (!row) {
      map.set(key, { key, name: i.name, aisle: i.aisle || 'Divers', checked: i.checked, sources: [...(i.sources ?? [])], items: [i] });
    } else {
      row.items.push(i);
      row.checked = row.checked && i.checked;
      for (const s of i.sources ?? []) if (!row.sources.includes(s)) row.sources.push(s);
    }
  }
  return [...map.values()];
}

function ItemSheet({ row, onClose }: { row: Row; onClose: () => void }) {
  const { fid, user } = useFamily();
  const [name, setName] = useState(row.name);
  const [aisle, setAisle] = useState(row.aisle);

  return (
    <Sheet title="Modifier l’article" onClose={onClose}>
      <label className="field">
        Nom
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <label className="field">
        Rayon
        <select className="select" value={aisle} onChange={(e) => setAisle(e.target.value)}>
          {AISLES.map((a) => (
            <option key={a}>{a}</option>
          ))}
        </select>
      </label>
      <button
        className="btn btn-primary btn-block"
        onClick={() => {
          row.items.forEach((item) => updateItem(fid, user.uid, item, { name: name.trim() || item.name, aisle }));
          onClose();
        }}
      >
        Enregistrer
      </button>
      <button
        className="btn btn-danger btn-block"
        onClick={() => {
          deleteItems(
            fid,
            row.items.map((i) => i.id),
          );
          onClose();
        }}
      >
        Supprimer de la liste
      </button>
    </Sheet>
  );
}
