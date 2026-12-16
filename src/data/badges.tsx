import { collection, doc, getDocs, onSnapshot, query, setDoc, where } from 'firebase/firestore';
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { db } from '../firebase';
import { badgesOf, EMPTY_COUNTERS, emptySummary, FAMILY_BADGES, foldWeeks, type BadgeSummary } from '../lib/badges';
import type { AgendaItem } from '../lib/types';
import { shiftWeek, weekIdOf } from '../lib/week';
import { useFamily } from './store';

interface BadgeData {
  /** null tant que le résumé n'est pas chargé. */
  summary: BadgeSummary | null;
  /** Agenda de la semaine en cours (quelle que soit la semaine affichée). */
  current: AgendaItem[];
  currentWeek: string;
}

const Ctx = createContext<BadgeData>({ summary: null, current: [], currentWeek: '' });

export function useBadges(): BadgeData {
  return useContext(Ctx);
}

/**
 * Tient à jour le résumé des badges (families/{id}/meta/badges) : une fois par semaine,
 * on y ajoute seulement les semaines terminées depuis la dernière fois.
 */
export function BadgeProvider({ children }: { children: ReactNode }) {
  const { fid, members } = useFamily();
  const currentWeek = weekIdOf(new Date());
  const lastClosed = shiftWeek(currentWeek, -1);
  const [stored, setStored] = useState<{ summary: BadgeSummary | null; exists: boolean; fromServer: boolean } | null>(null);
  const [current, setCurrent] = useState<AgendaItem[]>([]);
  const ref = useMemo(() => doc(db, 'families', fid, 'meta', 'badges'), [fid]);

  useEffect(
    () =>
      onSnapshot(ref, { includeMetadataChanges: true }, (snap) =>
        setStored({
          summary: snap.exists() ? ({ ...emptySummary(), ...(snap.data() as Partial<BadgeSummary>) } as BadgeSummary) : null,
          exists: snap.exists(),
          fromServer: !snap.metadata.fromCache,
        }),
      ),
    [ref],
  );

  useEffect(
    () =>
      onSnapshot(query(collection(db, 'families', fid, 'agenda'), where('week', '==', currentWeek)), (snap) =>
        setCurrent(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AgendaItem, 'id'>) }))),
      ),
    [fid, currentWeek],
  );

  // Rattrapage des semaines terminées (au plus une fois par semaine et par téléphone).
  const running = useRef('');
  const membersRef = useRef(members);
  membersRef.current = members;
  useEffect(() => {
    if (!stored) return;
    const base = stored.summary;
    if (base?.through && base.through >= lastClosed) return;
    // Sans document, on attend la réponse du serveur (le cache peut simplement être vide).
    if (!stored.exists && !stored.fromServer) return;
    const key = `${fid}:${lastClosed}:${base?.through ?? ''}`;
    if (running.current === key) return;
    running.current = key;
    const col = collection(db, 'families', fid, 'agenda');
    const q = base?.through
      ? query(col, where('week', '>', base.through), where('week', '<', currentWeek))
      : query(col, where('week', '<', currentWeek));
    getDocs(q)
      .then((snap) => {
        const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AgendaItem, 'id'>) }));
        const ms = membersRef.current;
        const next = foldWeeks(base ?? emptySummary(), ms, items, lastClosed);
        if (!base) {
          // Première fois : les badges déjà mérités sont notés sans fête.
          for (const m of ms) {
            const earned = badgesOf(m, next.members[m.id] ?? EMPTY_COUNTERS)
              .filter((b) => b.earned)
              .map((b) => [b.def.id, lastClosed]);
            if (earned.length) next.earned[m.id] = Object.fromEntries(earned);
          }
          const fam = FAMILY_BADGES.filter((b) => next.family >= b.goal).map((b) => [b.id, lastClosed]);
          if (fam.length) next.earned.famille = Object.fromEntries(fam);
        }
        return setDoc(ref, next, { merge: true });
      })
      .catch((e) => {
        console.error(e);
        running.current = '';
      });
  }, [stored, fid, ref, lastClosed, currentWeek]);

  const value = useMemo(() => ({ summary: stored?.summary ?? null, current, currentWeek }), [stored, current, currentWeek]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Note un badge obtenu (fusion : deux téléphones peuvent l'écrire en même temps). */
export function recordBadges(fid: string, owner: string, ids: string[], week: string) {
  if (!ids.length) return;
  setDoc(
    doc(db, 'families', fid, 'meta', 'badges'),
    { earned: { [owner]: Object.fromEntries(ids.map((id) => [id, week])) } },
    { merge: true },
  ).catch((e) => console.error(e));
}
