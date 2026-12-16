import type { User } from 'firebase/auth';
import { onAuthStateChanged } from 'firebase/auth';
import { collection, doc, onSnapshot, query, where, type SnapshotMetadata } from 'firebase/firestore';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { auth, db } from '../firebase';
import type { AgendaItem, Family, Member, MenuEntry, Recipe, ShoppingItem } from '../lib/types';
import { weekIdOf } from '../lib/week';
import { deleteItems, type ShopCtx } from './actions';

/* ------------------------------------------------------------------ */
/* Connexion                                                           */
/* ------------------------------------------------------------------ */

/** undefined = en cours de chargement, null = déconnecté. */
export function useAuthUser(): User | null | undefined {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  useEffect(() => onAuthStateChanged(auth, (u) => setUser(u)), []);
  return user;
}

/**
 * Famille associée au compte. undefined = chargement, null = aucune,
 * false = adresse absente de la liste d'accès (le serveur refuse tout).
 */
export function useFamilyId(uid: string): string | null | undefined | false {
  const [fid, setFid] = useState<string | null | undefined | false>(undefined);
  useEffect(
    () =>
      onSnapshot(
        doc(db, 'users', uid),
        (snap) => setFid((snap.data()?.familyId as string | undefined) ?? null),
        (e) => setFid(e.code === 'permission-denied' ? false : null),
      ),
    [uid],
  );
  return fid;
}

/** Liste des adresses autorisées (config/acces). « absente » : document pas encore créé ou règles anciennes. */
export type AccessList = { state: 'loading' } | { state: 'absente' } | { state: 'ok'; emails: string[] };

export function useAccessList(): AccessList {
  const [list, setList] = useState<AccessList>({ state: 'loading' });
  useEffect(
    () =>
      onSnapshot(
        doc(db, 'config', 'acces'),
        (snap) => {
          const emails = snap.data()?.emails;
          setList(Array.isArray(emails) ? { state: 'ok', emails: emails as string[] } : { state: 'absente' });
        },
        () => setList({ state: 'absente' }),
      ),
    [],
  );
  return list;
}

/* ------------------------------------------------------------------ */
/* Données de la famille                                               */
/* ------------------------------------------------------------------ */

export type SyncState = 'ok' | 'pending' | 'offline';

export interface FamilyData {
  user: User;
  fid: string;
  family: Family;
  me: Member;
  members: Member[];
  recipes: Recipe[];
  recipesById: Map<string, Recipe>;
  items: ShoppingItem[];
  shopSync: SyncState;
  /** État de la synchronisation et heure du dernier échange confirmé par le serveur. */
  sync: { state: SyncState; at: Date | null };
  week: string;
  setWeek: (w: string) => void;
  menu: MenuEntry[];
  agenda: AgendaItem[];
  shop: ShopCtx;
}

const Ctx = createContext<FamilyData | null>(null);

export function useFamily(): FamilyData {
  const v = useContext(Ctx);
  if (!v) throw new Error('useFamily hors de FamilyProvider');
  return v;
}

function useOnline(): boolean {
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  return online;
}

type Status = 'loading' | 'ready' | 'denied';

export function FamilyProvider({
  user,
  fid,
  children,
  fallback,
  denied,
}: {
  user: User;
  fid: string;
  children: ReactNode;
  fallback: ReactNode;
  denied: ReactNode;
}) {
  const [family, setFamily] = useState<Family | null>(null);
  const [status, setStatus] = useState<Status>('loading');
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [items, setItems] = useState<ShoppingItem[]>([]);
  const [pending, setPending] = useState(false);
  const [syncAt, setSyncAt] = useState<Date | null>(null);
  const [week, setWeek] = useState(() => weekIdOf(new Date()));
  const [menu, setMenu] = useState<MenuEntry[]>([]);
  const [agenda, setAgenda] = useState<AgendaItem[]>([]);
  const online = useOnline();

  // Chaque abonnement signale s'il a des envois en attente et s'il vient d'être confirmé par le serveur.
  const pendingBy = useRef<Record<string, boolean>>({});
  const track = useCallback((name: string, meta: SnapshotMetadata) => {
    pendingBy.current[name] = meta.hasPendingWrites;
    setPending(Object.values(pendingBy.current).some(Boolean));
    if (!meta.fromCache && !meta.hasPendingWrites) setSyncAt(new Date());
  }, []);

  useEffect(
    () =>
      onSnapshot(
        doc(db, 'families', fid),
        { includeMetadataChanges: true },
        (snap) => {
          track('family', snap.metadata);
          if (!snap.exists()) {
            if (!snap.metadata.fromCache) setStatus('denied');
            return;
          }
          setFamily({ id: snap.id, ...(snap.data() as Omit<Family, 'id'>) });
          setStatus('ready');
        },
        () => setStatus('denied'),
      ),
    [fid, track],
  );

  useEffect(
    () =>
      onSnapshot(collection(db, 'families', fid, 'recipes'), { includeMetadataChanges: true }, (snap) => {
        track('recipes', snap.metadata);
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Recipe, 'id'>) }));
        list.sort((a, b) => a.name.localeCompare(b.name, 'fr'));
        setRecipes(list);
      }),
    [fid, track],
  );

  useEffect(
    () =>
      onSnapshot(collection(db, 'families', fid, 'shopping'), { includeMetadataChanges: true }, (snap) => {
        track('shopping', snap.metadata);
        // Heure estimée tout de suite pour une modification locale pas encore confirmée.
        setItems(snap.docs.map((d) => ({ id: d.id, ...(d.data({ serverTimestamps: 'estimate' }) as Omit<ShoppingItem, 'id'>) })));
      }),
    [fid, track],
  );

  useEffect(
    () =>
      onSnapshot(query(collection(db, 'families', fid, 'menu'), where('week', '==', week)), { includeMetadataChanges: true }, (snap) => {
        track('menu', snap.metadata);
        setMenu(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MenuEntry, 'id'>) })));
      }),
    [fid, week, track],
  );

  useEffect(
    () =>
      onSnapshot(query(collection(db, 'families', fid, 'agenda'), where('week', '==', week)), { includeMetadataChanges: true }, (snap) => {
        track('agenda', snap.metadata);
        setAgenda(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AgendaItem, 'id'>) })));
      }),
    [fid, week, track],
  );

  // Ménage : un article dont plus aucune recette ni ajout manuel n'a besoin disparaît.
  const cleaning = useRef(new Set<string>());
  useEffect(() => {
    const stale = items.filter((i) => !(i.refs > 0) && !cleaning.current.has(i.id)).map((i) => i.id);
    if (stale.length) {
      stale.forEach((id) => cleaning.current.add(id));
      deleteItems(fid, stale);
    }
  }, [items, fid]);

  const value = useMemo<FamilyData | null>(() => {
    if (!family) return null;
    const members = Object.values(family.members ?? {}).sort((a, b) => {
      if (Boolean(a.uid) !== Boolean(b.uid)) return a.uid ? -1 : 1;
      return a.name.localeCompare(b.name, 'fr');
    });
    const me = family.members?.[user.uid] ?? {
      id: user.uid,
      name: user.displayName ?? 'Moi',
      color: '#3B7FC4',
      uid: user.uid,
      quotas: { sport: 2, stretch: 1 },
    };
    const visible = items.filter((i) => i.refs > 0 && i.name);
    const itemsById = new Map(items.map((i) => [i.id, i]));
    return {
      user,
      fid,
      family,
      me,
      members,
      recipes,
      recipesById: new Map(recipes.map((r) => [r.id, r])),
      items: visible,
      shopSync: !online ? 'offline' : pending ? 'pending' : 'ok',
      sync: { state: !online ? 'offline' : pending ? 'pending' : 'ok', at: syncAt },
      week,
      setWeek,
      menu,
      agenda,
      shop: { fid, uid: user.uid, itemsById },
    };
  }, [family, user, fid, recipes, items, pending, syncAt, online, week, menu, agenda]);

  if (status === 'denied') return <>{denied}</>;
  if (!value) return <>{fallback}</>;
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
