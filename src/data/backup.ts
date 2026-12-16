import { strToU8, zipSync } from 'fflate';
import { collection, doc, getDocs, onSnapshot, query, serverTimestamp, setDoc, where, type Timestamp } from 'firebase/firestore';
import { useEffect, useRef, useState } from 'react';
import { db } from '../firebase';
import { buildBackup, INDEX_FILE, JSON_FILE, RECIPES_DIR, type BackupFile } from '../lib/markdown';
import type { AgendaItem, Family, Member, MenuEntry, Recipe } from '../lib/types';
import { shiftWeek, todayKey, weekIdOf } from '../lib/week';
import { useToast } from '../ui/kit';
import { completeDropboxAuth, deleteFile, DropboxAuthError, getDropbox, updateDropbox, uploadFile } from './dropbox';
import { useFamily } from './store';

/** Semaines exportées : les 12 dernières et toutes celles à venir. */
const WEEKS_BACK = 12;
const AUTO_EVERY_MS = 20 * 3600 * 1000;

// Termine la connexion Dropbox si l'appli s'ouvre au retour de la page d'autorisation.
const dropboxAuthResult = completeDropboxAuth();
let dropboxAuthConsumed = false;

interface Who {
  fid: string;
  family: Family;
  me: Member;
}

export async function collectBackupFiles({ fid, family, me }: Who): Promise<BackupFile[]> {
  const since = shiftWeek(weekIdOf(new Date()), -WEEKS_BACK);
  const col = (name: string) => collection(db, 'families', fid, name);
  const [recipes, menu, agenda] = await Promise.all([
    getDocs(col('recipes')),
    getDocs(query(col('menu'), where('week', '>=', since))),
    getDocs(query(col('agenda'), where('week', '>=', since))),
  ]);
  return buildBackup({
    family,
    recipes: recipes.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Recipe, 'id'>) })),
    menu: menu.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MenuEntry, 'id'>) })),
    agenda: agenda.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AgendaItem, 'id'>) })),
    exportedAt: new Date(),
    exportedBy: me.name,
  });
}

async function hash(content: string | Uint8Array): Promise<string> {
  const bytes = typeof content === 'string' ? new TextEncoder().encode(content) : content;
  const digest = await crypto.subtle.digest('SHA-256', bytes as BufferSource);
  return Array.from(new Uint8Array(digest).slice(0, 12), (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Envoie dans Dropbox les notes qui ont changé depuis la dernière sauvegarde faite depuis cet appareil,
 * et supprime les notes de recettes supprimées ou renommées. Les autres fichiers du dossier ne sont jamais touchés.
 */
type BackupResult = { uploaded: number; deleted: number; total: number };
let inflight: Promise<BackupResult> | null = null;

export function runDropboxBackup(who: Who): Promise<BackupResult> {
  // Une seule sauvegarde à la fois : un second appel attend la sauvegarde en cours.
  inflight ??= doBackup(who).finally(() => {
    inflight = null;
  });
  return inflight;
}

async function doBackup(who: Who): Promise<BackupResult> {
  const s = getDropbox();
  if (!s) throw new DropboxAuthError('Dropbox n’est pas connecté sur cet appareil.');
  const manifestKey = `dropbox-manifest:${s.accountId ?? ''}:${s.folder.toLowerCase()}`;
  const manifest: Record<string, string> = JSON.parse(localStorage.getItem(manifestKey) ?? '{}');
  const save = () => localStorage.setItem(manifestKey, JSON.stringify(manifest));

  const files = await collectBackupFiles(who);
  // La date de sauvegarde (note d'accueil, JSON) ne compte pas comme un changement.
  const stable = (f: BackupFile) => {
    if (typeof f.content !== 'string') return f.content;
    if (f.path === INDEX_FILE) return f.content.replace(/^(sauvegarde: |Sauvegarde du ).*$/gm, '');
    if (f.path === JSON_FILE) return f.content.replace(/^ {2}"(sauvegarde|par)": .*$/gm, '');
    return f.content;
  };
  const hashes = await Promise.all(files.map((f) => hash(stable(f))));
  const notes = files.filter((f) => f.path.endsWith('.md')).length;

  const changed = files.filter((f, i) => manifest[f.path] !== hashes[i]);
  const current = new Set(files.map((f) => f.path));
  const obsolete = Object.keys(manifest).filter((p) => p.startsWith(`${RECIPES_DIR}/`) && !current.has(p));
  const index = files.find((f) => f.path === INDEX_FILE)!;
  if ((changed.length || obsolete.length) && !changed.includes(index)) changed.push(index);

  for (const f of changed) {
    await uploadFile(`${s.folder}/${f.path}`, f.content);
    manifest[f.path] = hashes[files.indexOf(f)];
    save();
  }
  for (const p of obsolete) {
    await deleteFile(`${s.folder}/${p}`);
    delete manifest[p];
    save();
  }
  updateDropbox({ lastRun: Date.now() });
  if (changed.length || obsolete.length) {
    setDoc(doc(db, 'families', who.fid, 'meta', 'backup'), {
      at: serverTimestamp(),
      by: who.me.name,
      notes,
    }).catch(() => {});
  }
  return { uploaded: changed.length, deleted: obsolete.length, total: notes };
}

/** Copie de secours téléchargeable : un .zip de toutes les notes. */
export async function downloadBackupZip(who: Who) {
  const files = await collectBackupFiles(who);
  const zip = zipSync(
    Object.fromEntries(files.map((f) => [`Notre semaine/${f.path}`, typeof f.content === 'string' ? strToU8(f.content) : f.content])),
  );
  const url = URL.createObjectURL(new Blob([zip as BlobPart], { type: 'application/zip' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `notre-semaine-${todayKey()}.zip`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

/* ------------------------------------------------------------------ */
/* Hooks                                                               */
/* ------------------------------------------------------------------ */

export interface BackupStatus {
  at: Date | null;
  by: string;
  notes: number;
}

export function useBackupStatus(): BackupStatus | null {
  const { fid } = useFamily();
  const [status, setStatus] = useState<BackupStatus | null>(null);
  useEffect(
    () =>
      onSnapshot(doc(db, 'families', fid, 'meta', 'backup'), (snap) => {
        const d = snap.data();
        setStatus(d ? { at: (d.at as Timestamp | null)?.toDate() ?? new Date(), by: d.by ?? '', notes: d.notes ?? 0 } : null);
      }),
    [fid],
  );
  return status;
}

export function describeBackup(r: { uploaded: number; deleted: number; total: number }): string {
  if (!r.uploaded && !r.deleted) return `Sauvegarde Dropbox déjà à jour (${r.total} notes)`;
  const parts = [`${r.uploaded} fichier${r.uploaded > 1 ? 's' : ''} envoyé${r.uploaded > 1 ? 's' : ''}`];
  if (r.deleted) parts.push(`${r.deleted} supprimé${r.deleted > 1 ? 's' : ''}`);
  return `Sauvegarde Dropbox faite : ${parts.join(', ')}`;
}

/** Sauvegarde automatique : au plus une fois par jour, quand l'appli est ouverte sur l'appareil connecté. */
export function useAutoBackup() {
  const data = useFamily();
  const toast = useToast();
  const latest = useRef<Who>(data);
  latest.current = { fid: data.fid, family: data.family, me: data.me };
  const toastRef = useRef(toast);
  toastRef.current = toast;

  useEffect(() => {
    let alive = true;
    const run = async (reason: 'auto' | 'connected') => {
      const s = getDropbox();
      if (!s || !navigator.onLine) return;
      if (reason === 'auto' && (!s.auto || (s.lastRun && Date.now() - s.lastRun < AUTO_EVERY_MS))) return;
      try {
        const r = await runDropboxBackup(latest.current);
        if (alive && (reason === 'connected' || r.uploaded || r.deleted)) toastRef.current(describeBackup(r));
      } catch (e) {
        if (alive) toastRef.current(e instanceof Error ? e.message : 'Sauvegarde Dropbox impossible');
      }
    };

    dropboxAuthResult.then((result) => {
      if (!alive) return;
      if (!result || dropboxAuthConsumed) {
        run('auto');
        return;
      }
      dropboxAuthConsumed = true;
      if (result === 'connected') {
        toastRef.current('Dropbox connecté · première sauvegarde en cours…');
        run('connected');
      } else toastRef.current('Connexion à Dropbox annulée ou refusée.');
    });

    const onVisible = () => document.visibilityState === 'visible' && run('auto');
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      alive = false;
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);
}
