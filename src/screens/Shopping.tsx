import { useMemo, useState } from 'react';
import { addManualItem, deleteItems, setItemChecked, updateItem } from '../data/actions';
import { useFamily } from '../data/store';
import { AISLES, normalizeName } from '../lib/ingredients';
import type { ShoppingItem } from '../lib/types';
import { CheckIcon, DotsIcon } from '../ui/Icons';
import { ConfirmButton, Sheet, useToast } from '../ui/kit';


export function SyncStatus() {
  const { shopSync, members, me } = useFamily();
  const others = members.filter((m) => m.uid && m.id !== me.id).map((m) => m.name);
  const text =
    shopSync === 'offline'
      ? 'Hors connexion · vos changements partiront au retour du réseau'
      : shopSync === 'pending'
        ? 'Envoi en cours…'
        : others.length
          ? `Liste partagée avec ${others.join(', ')} · à jour`
          : 'Liste à jour · invitez votre famille depuis le menu Famille';
  return (
    <div className="sync" role="status">
      <span className={`sync-dot${shopSync === 'ok' ? '' : ` ${shopSync}`}`} aria-hidden="true" />
      {text}
    </div>
  );
}

export function ShoppingScreen() {
  const { items, shop, fid, user, family } = useFamily();
  const toast = useToast();
  const [text, setText] = useState('');
  const [editing, setEditing] = useState<Row | null>(null);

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

  return (
    <div className="stack">
      <SyncStatus />
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          const ing = addManualItem(shop, text, family.aisleMemory);
          if (ing) {
            toast(`${ing.name} ajouté · ${ing.aisle}`);
            setText('');
          }
        }}
      >
        <label className="sr-only" htmlFor="new-item">
          Ajouter un article
        </label>
        <input id="new-item" className="input grow" value={text} onChange={(e) => setText(e.target.value)} placeholder="Ex. lait, pain, œufs" enterKeyHint="done" autoComplete="off" />
        <button className="btn btn-primary" type="submit" disabled={!text.trim()}>
          Ajouter
        </button>
      </form>

      {items.length === 0 ? (
        <div className="empty">
          <strong>La liste est vide</strong>
          Ajoutez un article ci-dessus ou une recette au menu.
        </div>
      ) : (
        <p className="hint" style={{ fontWeight: 700 }}>
          {toBuy} article{toBuy > 1 ? 's' : ''} à acheter · {checked.length} coché{checked.length > 1 ? 's' : ''}
        </p>
      )}

      {sections.map((s) => (
        <section key={s.aisle} aria-label={s.aisle}>
          <h2 className="section-title" style={{ marginBottom: 6 }}>
            {s.aisle}
          </h2>
          <div className="list-card">
            {s.items.map((i) => {
              return (
                <div key={i.key} className={`item${i.checked ? ' checked' : ''}`}>
                  <button className="item-toggle" aria-pressed={i.checked} onClick={() => i.items.forEach((x) => setItemChecked(fid, user.uid, x, !i.checked))}>
                    <span className="check" aria-hidden="true">
                      {i.checked && <CheckIcon size={16} />}
                    </span>
                    <span className="item-text">
                      <span className="item-name">{i.name}</span>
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
      <p className="hint">Le rayon choisi sera retenu pour les prochaines fois.</p>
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
