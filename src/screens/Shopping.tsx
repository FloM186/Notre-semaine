import { useMemo, useState } from 'react';
import { addManualItem, deleteItems, setItemChecked, updateItem } from '../data/actions';
import { useFamily } from '../data/store';
import { AISLES, formatShoppingQty } from '../lib/ingredients';
import type { ShoppingItem, Unit } from '../lib/types';
import { CheckIcon, DotsIcon } from '../ui/Icons';
import { ConfirmButton, Sheet, useToast } from '../ui/kit';

const UNITS: Unit[] = ['', 'g', 'ml', 'pot', 'boîte', 'sachet', 'brique', 'paquet', 'bouteille', 'barquette', 'tranche', 'gousse', 'botte', 'c. à s.', 'c. à c.', 'pincée'];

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
  const [editing, setEditing] = useState<ShoppingItem | null>(null);

  // Les articles à acheter sont rangés par rayon ; ceux déjà pris descendent dans « Dans le panier ».
  const sections = useMemo(() => {
    const byName = (a: ShoppingItem, b: ShoppingItem) => a.name.localeCompare(b.name, 'fr');
    const open = items.filter((i) => !i.checked);
    const aisles = [...AISLES, ...new Set(open.map((i) => i.aisle).filter((a) => !(AISLES as readonly string[]).includes(a)))];
    const list = aisles
      .map((aisle) => ({ aisle, items: open.filter((i) => (i.aisle || 'Divers') === aisle).sort(byName) }))
      .filter((s) => s.items.length);
    const done = items.filter((i) => i.checked).sort(byName);
    if (done.length) list.push({ aisle: 'Dans le panier', items: done });
    return list;
  }, [items]);

  const checked = items.filter((i) => i.checked);
  const toBuy = items.length - checked.length;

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
        <input id="new-item" className="input grow" value={text} onChange={(e) => setText(e.target.value)} placeholder="Ex. 2 L lait, pain, 6 œufs" enterKeyHint="done" autoComplete="off" />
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
              const qty = formatShoppingQty(i.qty, i.unit);
              return (
                <div key={i.id} className={`item${i.checked ? ' checked' : ''}`}>
                  <button className="item-toggle" aria-pressed={i.checked} onClick={() => setItemChecked(fid, user.uid, i, !i.checked)}>
                    <span className="check" aria-hidden="true">
                      {i.checked && <CheckIcon size={16} />}
                    </span>
                    <span className="item-text">
                      <span className="item-name">{i.name}</span>
                      {i.sources?.length > 0 && <span className="sub">Pour : {i.sources.join(', ')}</span>}
                    </span>
                    {qty && <span className="item-qty">{qty}</span>}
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
              checked.map((i) => i.id),
            );
            toast('Articles cochés retirés');
          }}
        />
      )}

      {editing && <ItemSheet item={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function ItemSheet({ item, onClose }: { item: ShoppingItem; onClose: () => void }) {
  const { fid, user } = useFamily();
  const [name, setName] = useState(item.name);
  const [qty, setQty] = useState(item.qty > 0 ? String(Math.round(item.qty * 100) / 100).replace('.', ',') : '');
  const [unit, setUnit] = useState<Unit>(item.unit);
  const [aisle, setAisle] = useState(item.aisle || 'Divers');

  return (
    <Sheet title="Modifier l’article" onClose={onClose}>
      <label className="field">
        Nom
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <div className="row">
        <label className="field grow">
          Quantité
          <input className="input" inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} placeholder="Optionnelle" />
        </label>
        <label className="field grow">
          Unité
          <select className="select" value={unit} onChange={(e) => setUnit(e.target.value as Unit)}>
            {UNITS.map((u) => (
              <option key={u} value={u}>
                {u || 'pièce(s)'}
              </option>
            ))}
          </select>
        </label>
      </div>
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
          const q = parseFloat(qty.replace(',', '.'));
          updateItem(fid, user.uid, item, { name: name.trim() || item.name, qty: Number.isFinite(q) && q > 0 ? q : 0, unit, aisle });
          onClose();
        }}
      >
        Enregistrer
      </button>
      <button
        className="btn btn-danger btn-block"
        onClick={() => {
          deleteItems(fid, [item.id]);
          onClose();
        }}
      >
        Supprimer de la liste
      </button>
    </Sheet>
  );
}
