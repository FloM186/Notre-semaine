import { collection, doc, getDocs, onSnapshot, query, serverTimestamp, setDoc, where, type Timestamp } from 'firebase/firestore';
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { db } from '../firebase';
import { badgesOf, EMPTY_COUNTERS, emptySummary, FAMILY_BADGES, foldWeeks, SUMMARY_VERSION, type BadgeSummary } from '../lib/badges';
import type { AgendaItem } from '../lib/types';
import { shiftWeek, weekIdOf } from '../lib/week';
import { useFamily } from './store';

interface BadgeData {
  /** null tant que le résumé n'est pas chargé. */
  summary: BadgeSummary | null;
  /** Agenda de la semaine en cours (quelle que soit la semaine affichée). */
  current: AgendaItem[];
  /** Agenda de la semaine dernière, encore lu en direct (on la complète souvent le lundi). */
  previous: AgendaItem[];
  currentWeek: string;
  /** Résumé et agenda récent tous deux chargés : on peut comparer sans fausse fête. */
  ready: boolean;
}

const Ctx = createContext<BadgeData>({ summary: null, current: [], previous: [], currentWeek: '', ready: false });

export function useBadges(): BadgeData {
  return useContext(Ctx);
}

/**
 * Tient à jour le résumé des badges (families/{id}/meta/badges) : une fois par semaine,
 * on y ajoute seulement les semaines terminées depuis la dernière fois. Les deux dernières
 * semaines restent lues en direct : une séance cochée le lundi pour la veille compte encore.
 */
export function BadgeProvider({ children }: { children: ReactNode }) {
  const { fid, members } = useFamily();
  const currentWeek = weekIdOf(new Date());
  const previousWeek = shiftWeek(currentWeek, -1);
  const lastClosed = shiftWeek(currentWeek, -2);
  const [stored, setStored] = useState<{ summary: BadgeSummary | null; exists: boolean; fromServer: boolean; stale: number } | null>(null);
  const [recent, setRecent] = useState<AgendaItem[] | null>(null);
  const ref = useMemo(() => doc(db, 'families', fid, 'meta', 'badges'), [fid]);

  useEffect(
    () =>
      onSnapshot(ref, { includeMetadataChanges: true }, (snap) => {
        const raw = snap.data({ serverTimestamps: 'estimate' }) as (Partial<BadgeSummary> & { stale?: Timestamp; computedAt?: Timestamp }) | undefined;
        setStored({
          summary: raw ? ({ ...emptySummary(), ...raw } as BadgeSummary) : null,
          exists: snap.exists(),
          fromServer: !snap.metadata.fromCache,
          // Une semaine ancienne a changé depuis le dernier calcul.
          stale: (raw?.stale?.toMillis?.() ?? 0) > (raw?.computedAt?.toMillis?.() ?? 0) ? (raw?.stale?.toMillis?.() ?? 0) : 0,
        });
      }),
    [ref],
  );

  useEffect(
    () =>
      onSnapshot(
        query(collection(db, 'families', fid, 'agenda'), where('week', '>=', previousWeek), where('week', '<=', currentWeek)),
        (snap) => setRecent(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AgendaItem, 'id'>) }))),
      ),
    [fid, previousWeek, currentWeek],
  );
  const current = useMemo(() => (recent ?? []).filter((i) => i.week === currentWeek), [recent, currentWeek]);
  const previous = useMemo(() => (recent ?? []).filter((i) => i.week === previousWeek), [recent, previousWeek]);

  // Rattrapage des semaines terminées (au plus une fois par semaine et par téléphone).
  const running = useRef('');
  const membersRef = useRef(members);
  membersRef.current = members;
  useEffect(() => {
    if (!stored) return;
    // Résumé d'un ancien format : on le recalcule une fois depuis le début, en gardant les badges obtenus.
    const outdated = Boolean(stored.summary && (stored.summary.version !== SUMMARY_VERSION || stored.stale));
    const base = outdated ? { ...emptySummary(), earned: stored.summary!.earned ?? {} } : stored.summary;
    if (!outdated && base?.through && base.through >= lastClosed) return;
    // Sans document, on attend la réponse du serveur (le cache peut simplement être vide).
    if (!stored.exists && !stored.fromServer) return;
    const key = `${fid}:${lastClosed}:${base?.through ?? ''}:${outdated ? `v${stored.stale}` : ''}`;
    if (running.current === key) return;
    running.current = key;
    const col = collection(db, 'families', fid, 'agenda');
    const q = base?.through
      ? query(col, where('week', '>', base.through), where('week', '<=', lastClosed))
      : query(col, where('week', '<=', lastClosed));
    getDocs(q)
      .then((snap) => {
        const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AgendaItem, 'id'>) }));
        const ms = membersRef.current;
        const next = foldWeeks(base ?? emptySummary(), ms, items, lastClosed);
        if (!stored.summary) {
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
        // Fusion : un badge noté entre-temps par l'autre téléphone n'est pas perdu.
        return setDoc(ref, { ...next, version: SUMMARY_VERSION, computedAt: serverTimestamp() }, { merge: true });
      })
      .catch((e) => {
        console.error(e);
        running.current = '';
      });
  }, [stored, fid, ref, lastClosed]);

  const value = useMemo(() => {
    const summary = stored?.summary?.version === SUMMARY_VERSION && !stored.stale ? stored.summary : null;
    return { summary, current, previous, currentWeek, ready: Boolean(summary) && recent !== null };
  }, [stored, current, previous, currentWeek, recent]);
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
