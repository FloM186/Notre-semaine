import { doc, onSnapshot, serverTimestamp, setDoc, type Timestamp } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { db } from '../firebase';

/**
 * « Je pars faire les courses » (families/{id}/meta/courses) : l'autre téléphone affiche un bandeau
 * pour ajouter ses oublis à temps. Sans nouvelles depuis 3 heures, on considère les courses finies.
 */
export interface ShoppingSession {
  uid: string;
  name: string;
  at: Date;
}

const MAX_AGE = 3 * 3600 * 1000;
const ref = (fid: string) => doc(db, 'families', fid, 'meta', 'courses');

export function startShopping(fid: string, uid: string, name: string) {
  setDoc(ref(fid), { uid, name, at: serverTimestamp(), active: true }).catch(() => {});
}

export function stopShopping(fid: string, uid: string) {
  setDoc(ref(fid), { uid, active: false, at: serverTimestamp() }, { merge: true }).catch(() => {});
}

export function useShoppingSession(fid: string): ShoppingSession | null {
  const [session, setSession] = useState<ShoppingSession | null>(null);
  const [, tick] = useState(0);
  useEffect(
    () =>
      onSnapshot(ref(fid), (snap) => {
        const d = snap.data({ serverTimestamps: 'estimate' });
        setSession(d?.active ? { uid: d.uid, name: d.name ?? '', at: (d.at as Timestamp | null)?.toDate() ?? new Date() } : null);
      }),
    [fid],
  );
  // Les minutes s'écoulent : « depuis 12 min ».
  useEffect(() => {
    if (!session) return;
    const t = window.setInterval(() => tick((n) => n + 1), 60_000);
    return () => window.clearInterval(t);
  }, [session]);
  if (!session || Date.now() - session.at.getTime() > MAX_AGE) return null;
  return session;
}

export function sinceLabel(at: Date): string {
  const min = Math.max(0, Math.round((Date.now() - at.getTime()) / 60_000));
  if (min < 1) return 'à l’instant';
  if (min < 60) return `depuis ${min} min`;
  return `depuis ${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}`;
}
