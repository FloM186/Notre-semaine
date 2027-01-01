import { doc, onSnapshot } from 'firebase/firestore';
import { useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { addManualItem, deleteItems, restoreItems, setItemChecked, uncheckItems, updateItem } from '../data/actions';
import { startShopping, stopShopping } from '../data/session';
import { useFamily } from '../data/store';
import { db } from '../firebase';
import { frequentItems, suggestItems, type HistoryEntry } from '../lib/suggest';
import { useLastShoppingChange, when } from './Sync';
import { playSound } from '../ui/sounds';
import { AISLES, formatShoppingQty, normalizeName } from '../lib/ingredients';
import type { ShoppingItem } from '../lib/types';
import { CheckIcon, ChevronRight, DotsIcon, PlusIcon } from '../ui/Icons';
import { vibrate } from '../ui/haptics';
import { Sheet, useToast } from '../ui/kit';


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

const STORE_KEY = 'mode-magasin';
const STORE_HOURS = 3;

/** Mode magasin : retenu 3 heures sur ce téléphone (on peut quitter l'appli au rayon et y revenir). */
function useStoreMode(): [boolean, (v: boolean) => void] {
  const [on, setOn] = useState(() => {
    try {
      return Date.now() - Number(localStorage.getItem(STORE_KEY) ?? 0) < STORE_HOURS * 3600e3;
    } catch {
      return false;
    }
  });
  const set = (v: boolean) => {
    setOn(v);
    try {
      if (v) localStorage.setItem(STORE_KEY, String(Date.now()));
      else localStorage.removeItem(STORE_KEY);
    } catch {
      /* stockage indisponible */
    }
  };
  return [on, set];
}

/** Écran toujours allumé pendant le mode magasin (là où le téléphone le permet). */
function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let alive = true;
    const acquire = () => {
      if (document.visibilityState !== 'visible') return;
      navigator.wakeLock
        .request('screen')
        .then((l) => {
          if (alive) lock = l;
          else l.release().catch(() => {});
        })
        .catch(() => {});
    };
    acquire();
    document.addEventListener('visibilitychange', acquire);
    return () => {
      alive = false;
      document.removeEventListener('visibilitychange', acquire);
      lock?.release().catch(() => {});
    };
  }, [active]);
}

const SWIPE = 84;

/** Durée du message « Coché : … ». */
const CHECKED_MS = 10_000;

/**
 * Une ligne de la liste. On peut aussi la glisser : vers la droite pour cocher (ou décocher),
 * vers la gauche pour la retirer (avec « Annuler »). Les boutons restent pour qui préfère toucher.
 */
function ShopRow({
  row,
  qty,
  showSources,
  onToggle,
  onDelete,
  onEdit,
}: {
  row: Row;
  qty: string;
  showSources: boolean;
  onToggle: () => void;
  onDelete: () => void;
  onEdit: () => void;
}) {
  const [dx, setDx] = useState(0);
  const start = useRef<{ x: number; y: number; id: number } | null>(null);
  const swiping = useRef(false);
  const justSwiped = useRef(false);
  const passed = useRef(false);

  const end = () => {
    const d = dx;
    start.current = null;
    setDx(0);
    if (!swiping.current) return;
    swiping.current = false;
    justSwiped.current = true;
    window.setTimeout(() => (justSwiped.current = false), 350);
    if (d >= SWIPE) onToggle();
    else if (d <= -SWIPE) onDelete();
  };

  return (
    <div className={`item-swipe${dx > 0 ? ' to-check' : dx < 0 ? ' to-delete' : ''}`}>
      <div className="swipe-bg" aria-hidden="true">
        <span>{row.checked ? 'Décocher' : 'Cocher'}</span>
        <span>Retirer</span>
      </div>
      <div
        className={`item${row.checked ? ' checked' : ''}${dx ? ' dragging' : ''}`}
        style={dx ? { transform: `translateX(${dx}px)` } : undefined}
        onPointerDown={(e) => {
          if (e.pointerType === 'mouse' && e.button !== 0) return;
          start.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
          passed.current = false;
        }}
        onPointerMove={(e) => {
          const s0 = start.current;
          if (!s0 || s0.id !== e.pointerId) return;
          const mx = e.clientX - s0.x;
          const my = e.clientY - s0.y;
          if (!swiping.current) {
            if (Math.abs(mx) < 12 || Math.abs(mx) < Math.abs(my) * 1.5) {
              if (Math.abs(my) > 12) start.current = null; // défilement vertical : on laisse faire
              return;
            }
            swiping.current = true;
            (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          }
          const clamped = Math.max(-140, Math.min(140, mx));
          if (!passed.current && Math.abs(clamped) >= SWIPE) {
            passed.current = true;
            vibrate('swipe');
          }
          setDx(clamped);
        }}
        onPointerUp={end}
        onPointerCancel={() => {
          start.current = null;
          swiping.current = false;
          setDx(0);
        }}
      >
        <button
          className="item-toggle"
          aria-pressed={row.checked}
          onClick={() => {
            if (justSwiped.current) return;
            onToggle();
          }}
        >
          <span className="check" aria-hidden="true">
            {row.checked && <CheckIcon size={14} />}
          </span>
          <span className="item-text">
            <span className="item-name">
              {row.name}
              {qty && <span className="item-qty"> · {qty}</span>}
            </span>
            {showSources && row.sources.length > 0 && (
              <span className="item-source">
                <span className="sr-only">Pour : </span>
                {row.sources.join(', ')}
              </span>
            )}
          </span>
        </button>
        <button className="item-edit" aria-label={`Modifier ${row.name}`} onClick={onEdit}>
          <DotsIcon size={18} />
        </button>
      </div>
    </div>
  );
}

export function ShoppingScreen() {
  const { items, shop, fid, user, family, recipes, me } = useFamily();
  const toast = useToast();
  const [text, setText] = useState('');
  const [focused, setFocused] = useState(false);
  const history = useShoppingHistory(fid);
  const [editing, setEditing] = useState<Row | null>(null);
  const [showQty, setShowQty] = useShowQty();
  const [store, setStoreMode] = useStoreMode();
  // Le mode magasin prévient l'autre téléphone (« Florian fait les courses »).
  const setStore = (v: boolean) => {
    setStoreMode(v);
    if (v) startShopping(fid, user.uid, me.name);
    else stopShopping(fid, user.uid);
  };
  const [basketOpen, setBasketOpen] = useState(false);
  // En magasin, toute la place va à la liste : le champ d'ajout s'ouvre avec le bouton « + ».
  const [addOpen, setAddOpen] = useState(() => new URLSearchParams(location.search).get('ajout') === '1');
  const addShown = !store || addOpen;
  useWakeLock(store);

  // Dernier article ajouté : rappelé quelques secondes à la place du compteur, sans rien poser sur la liste.
  const [added, setAdded] = useState('');
  useEffect(() => {
    if (!added) return;
    const t = window.setTimeout(() => setAdded(''), 3000);
    return () => window.clearTimeout(t);
  }, [added]);

  // Raccourci de l'icône « Ajouter aux courses » : le champ est prêt à écrire.
  useEffect(() => {
    if (new URLSearchParams(location.search).get('ajout') === '1') {
      document.getElementById('new-item')?.focus();
      history_replace();
    }
  }, []);

  // Sans quantités, un même produit (« Riz » en grammes et « Riz » sans quantité) ne fait qu'une ligne.
  const rows = useMemo(() => groupRows(items), [items]);

  // Les articles à acheter sont rangés par rayon ; ceux déjà pris descendent dans « Dans le panier »,
  // le dernier coché en premier : une erreur se retrouve tout de suite.
  const sections = useMemo(() => {
    const open = rows.filter((r) => !r.checked);
    const aisles = [...AISLES, ...new Set(open.map((r) => r.aisle).filter((a) => !(AISLES as readonly string[]).includes(a)))];
    return aisles.map((aisle) => ({ aisle, items: open.filter((r) => r.aisle === aisle).sort(byName) })).filter((s) => s.items.length);
  }, [rows]);

  const checked = useMemo(() => rows.filter((r) => r.checked).sort(byLastChecked), [rows]);
  const toBuy = rows.length - checked.length;
  const basketShown = !store || basketOpen;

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
      setAdded(`${ing.name} ajouté · ${ing.aisle}`);
      setText('');
    }
  };

  // Dernier article coché, rappelé en bas de l'écran : la ligne vient de disparaître sous le doigt,
  // et le panier est replié en magasin. « Annuler » la remet à sa place.
  const closeChecked = useRef<() => void>(() => {});
  // Il ne concerne que les courses : il se ferme quand on change d'onglet.
  useEffect(() => () => closeChecked.current(), []);
  const toggle = (r: Row) => {
    const changed = r.items.filter((x) => x.checked === r.checked);
    changed.forEach((x) => setItemChecked(fid, user.uid, x, !r.checked));
    closeChecked.current();
    if (!r.checked) {
      playSound('check');
      vibrate('check');
      closeChecked.current = toast(`Coché : ${r.name}`, { label: 'Annuler', run: () => void uncheckItems(fid, user.uid, changed) }, { quiet: true, ms: CHECKED_MS });
    }
  };

  const remove = (r: Row) => {
    deleteItems(
      fid,
      r.items.map((i) => i.id),
    );
    toast(`${r.name} retiré de la liste`, { label: 'Annuler', run: () => restoreItems(fid, r.items) });
  };

  const removeChecked = () => {
    const removed = checked.flatMap((r) => r.items);
    deleteItems(
      fid,
      removed.map((i) => i.id),
    );
    toast(`${checked.length} article${checked.length > 1 ? 's' : ''} retiré${checked.length > 1 ? 's' : ''}`, {
      label: 'Annuler',
      run: () => restoreItems(fid, removed),
    });
  };

  const rowsOf = (list: Row[]) =>
    list.map((r) => (
      <ShopRow
        key={r.key}
        row={r}
        qty={showQty ? rowQty(r) : ''}
        showSources={!store}
        onToggle={() => toggle(r)}
        onDelete={() => remove(r)}
        onEdit={() => setEditing(r)}
      />
    ));

  const addForm = (
    <div className="shop-add">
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
          placeholder={store ? 'Un oubli ? Ex. pain' : 'Ex. lait, pain, œufs'}
          enterKeyHint="done"
          autoComplete="off"
          aria-describedby="suggestions-status"
        />
        <button className="btn btn-primary" type="submit" disabled={!text.trim()}>
          Ajouter
        </button>
      </form>
      <span id="suggestions-status" className="sr-only" aria-live="polite">
        {suggestions.length ? `${suggestions.length} suggestion${suggestions.length > 1 ? 's' : ''} proposée${suggestions.length > 1 ? 's' : ''}` : ''}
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
    </div>
  );

  return (
    <div className={`shop${store ? ' store-mode' : ''}`}>
      {!store && addForm}

      {items.length === 0 ? (
        <div className="empty">
          <strong>La liste est vide</strong>
          Ajoutez un article ou une recette au menu.
        </div>
      ) : (
        <div className="shop-head">
          <p className={`shop-count${added ? ' added' : ''}`}>
            {added || (store ? `${checked.length} / ${rows.length} pris` : `${toBuy} article${toBuy > 1 ? 's' : ''} à acheter`)}
          </p>
          <button className="chip shop-chip" aria-pressed={showQty} onClick={() => setShowQty(!showQty)}>
            Quantités
          </button>
          <button
            className="chip shop-chip"
            aria-label="Mode magasin"
            aria-pressed={store}
            onClick={() => {
              setAddOpen(false);
              setStore(!store);
            }}
          >
            Magasin
          </button>
          {store && (
            <button
              id="open-add"
              className="chip shop-chip shop-plus"
              aria-label="Ajouter un article"
              aria-expanded={addOpen}
              onClick={() => {
                // Affiché tout de suite : sur téléphone, le clavier ne s'ouvre que pendant l'appui.
                flushSync(() => setAddOpen(!addOpen));
                document.getElementById('new-item')?.focus();
              }}
            >
              <PlusIcon size={18} />
            </button>
          )}
        </div>
      )}
      <span className="sr-only" aria-live="polite">
        {added}
      </span>

      {store && rows.length > 0 && (
        <div
          className="bar store-bar"
          role="progressbar"
          aria-label="Dans le panier"
          aria-valuemin={0}
          aria-valuemax={rows.length}
          aria-valuenow={checked.length}
        >
          <span style={{ width: `${(checked.length / rows.length) * 100}%` }} />
        </div>
      )}

      {store && (addShown || rows.length === 0) && addForm}

      {store && toBuy === 0 && rows.length > 0 && (
        <div className="card stack" role="status">
          <strong>Tout est dans le panier !</strong>
          <button
            className="btn btn-primary"
            onClick={() => {
              removeChecked();
              setStore(false);
            }}
          >
            Terminer les courses
          </button>
        </div>
      )}

      {sections.length > 0 && (
        <div className="list-card shop-list">
          {sections.map((s) => (
            <section key={s.aisle} aria-label={s.aisle}>
              <h2 className="aisle-title">{s.aisle}</h2>
              {rowsOf(s.items)}
            </section>
          ))}
        </div>
      )}

      {checked.length > 0 && (
        <section className="list-card shop-list" aria-label="Dans le panier">
          {store ? (
            <button className="section-toggle" aria-expanded={basketOpen} onClick={() => setBasketOpen(!basketOpen)}>
              <span>Dans le panier ({checked.length})</span>
              <ChevronRight size={18} />
            </button>
          ) : (
            <h2 className="aisle-title">Dans le panier ({checked.length})</h2>
          )}
          {basketShown && rowsOf(checked)}
        </section>
      )}

      {checked.length > 0 && (
        <button className="btn btn-block" onClick={removeChecked}>
          {checked.length === 1 ? 'Retirer l’article coché' : `Retirer les ${checked.length} articles cochés`}
        </button>
      )}

      {!store && <LastChange />}
      {store && 'wakeLock' in navigator && <p className="hint">L’écran reste allumé pendant les courses.</p>}

      {editing && <ItemSheet row={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

/** Retire les paramètres de raccourci de l'adresse, sans recharger. */
function history_replace() {
  window.history.replaceState(null, '', location.pathname);
}

interface Row {
  key: string;
  name: string;
  aisle: string;
  checked: boolean;
  sources: string[];
  items: ShoppingItem[];
}

const byName = (a: Row, b: Row) => a.name.localeCompare(b.name, 'fr');

/** Heure de la dernière coche d'une ligne ; les articles cochés avant cette version ont leur dernière modification. */
const checkedTime = (r: Row) => Math.max(...r.items.map((i) => i.checkedAt ?? i.updatedAt?.toDate?.().getTime() ?? 0));

/** Panier : le dernier article coché en premier. */
export const byLastChecked = (a: Row, b: Row) => checkedTime(b) - checkedTime(a) || byName(a, b);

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
  const toast = useToast();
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
          toast(`${row.name} retiré de la liste`, { label: 'Annuler', run: () => restoreItems(fid, row.items) });
          onClose();
        }}
      >
        Supprimer de la liste
      </button>
    </Sheet>
  );
}
