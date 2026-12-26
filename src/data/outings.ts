import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { useEffect, useMemo, useState } from 'react';
import { db } from '../firebase';
import type { AgendaItem } from '../lib/types';
import { todayKey } from '../lib/week';
import { outingsDone, outingsGoal, outingsOf, yearlyDefs, type Outing } from '../lib/yearly';
import { useFamily } from './store';

/**
 * Sorties de l'année en cours, en direct. On ne lit que ces activités-là
 * (quelques lignes par an), jamais tout l'agenda.
 */
export function useOutings(): { year: number; outings: Outing[]; done: number; total: number; ready: boolean } {
  const { fid, family } = useFamily();
  const today = todayKey();
  const year = Number(today.slice(0, 4));
  const defs = useMemo(() => yearlyDefs(family), [family]);
  const kinds = defs.filter((d) => !d.activityId).map((d) => d.kind);
  const ids = defs.flatMap((d) => (d.activityId ? [d.activityId] : [])).slice(0, 30);
  const [byKind, setByKind] = useState<AgendaItem[] | null>(null);
  const [byId, setById] = useState<AgendaItem[] | null>(null);
  const kindKey = kinds.join('|');
  const idKey = ids.join('|');

  useEffect(() => {
    if (!kindKey) return setByKind([]);
    return listen(fid, 'kind', kindKey.split('|'), setByKind);
  }, [fid, kindKey]);
  useEffect(() => {
    if (!idKey) return setById([]);
    return listen(fid, 'activityId', idKey.split('|'), setById);
  }, [fid, idKey]);

  return useMemo(() => {
    const outings = outingsOf(defs, [...(byKind ?? []), ...(byId ?? [])], year, today);
    return { year, outings, done: outingsDone(outings), total: outingsGoal(outings), ready: byKind !== null && byId !== null };
  }, [defs, byKind, byId, year, today]);
}

function listen(fid: string, field: 'kind' | 'activityId', values: string[], set: (items: AgendaItem[]) => void) {
  return onSnapshot(
    query(collection(db, 'families', fid, 'agenda'), where(field, 'in', values)),
    (snap) => set(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AgendaItem, 'id'>) }))),
    () => set([]),
  );
}
