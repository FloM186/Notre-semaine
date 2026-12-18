import { useEffect, useState } from 'react';
import { describeBackup, runDropboxBackup, useBackupStatus } from '../data/backup';
import { getDropbox } from '../data/dropbox';
import { sinceLabel, useShoppingSession } from '../data/session';
import { useFamily } from '../data/store';
import { CHANGELOG, SEEN_KEY, unseenEntries, type ChangeEntry } from '../lib/changelog';
import { Sheet, useToast } from '../ui/kit';

const DAY = 24 * 3600 * 1000;
const SNOOZE_KEY = 'rappel-sauvegarde';

function readLocal(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeLocal(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* stockage indisponible : le rappel reviendra */
  }
}

/** Nouveautés vues : à l'arrivée dans une famille, rien à montrer. */
export function markChangelogSeen() {
  writeLocal(SEEN_KEY, CHANGELOG[0].id);
}

/** Rappel discret quand la dernière sauvegarde Dropbox a plus de 7 jours (seulement si elle a déjà servi). */
export function BackupReminder() {
  const { fid, family, me } = useFamily();
  const status = useBackupStatus();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [snoozed, setSnoozed] = useState(() => Number(readLocal(SNOOZE_KEY) ?? 0) > Date.now());
  if (!status?.at || snoozed) return null;
  const days = Math.floor((Date.now() - status.at.getTime()) / DAY);
  if (days < 7) return null;
  const here = Boolean(getDropbox());

  return (
    <div className="notice" role="status">
      <div className="notice-text">
        <strong>Dernière sauvegarde il y a {days} jours.</strong>
        {!here && <span> Elle se fait depuis le téléphone de {status.by || 'l’autre parent'} : il suffit d’y ouvrir l’appli.</span>}
      </div>
      <div className="notice-actions">
        {here && (
          <button
            className="btn btn-small btn-primary"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                toast(describeBackup(await runDropboxBackup({ fid, family, me })));
              } catch (e) {
                toast(e instanceof Error ? e.message : 'Sauvegarde impossible');
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? 'Sauvegarde…' : 'Sauvegarder'}
          </button>
        )}
        <button
          className="btn btn-small"
          onClick={() => {
            writeLocal(SNOOZE_KEY, String(Date.now() + 3 * DAY));
            setSnoozed(true);
          }}
        >
          Plus tard
        </button>
      </div>
    </div>
  );
}

export function ChangelogList({ entries }: { entries: ChangeEntry[] }) {
  return (
    <div className="stack">
      {entries.map((e) => (
        <section key={e.id} className="card stack" aria-label={e.title}>
          <div>
            <div style={{ fontWeight: 800, fontSize: 17 }}>{e.title}</div>
            <div className="sub">{e.date}</div>
          </div>
          <ul className="changelog">
            {e.items.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** « Quoi de neuf » : une fois après une mise à jour, sur chaque téléphone. */
export function WhatsNew() {
  const [entries, setEntries] = useState<ChangeEntry[]>([]);
  useEffect(() => setEntries(unseenEntries(readLocal(SEEN_KEY))), []);
  if (!entries.length) return null;
  const close = () => {
    markChangelogSeen();
    setEntries([]);
  };
  return (
    <Sheet title="Quoi de neuf" onClose={close}>
      <ChangelogList entries={entries} />
      <button className="btn btn-primary btn-block" onClick={close}>
        C’est noté
      </button>
    </Sheet>
  );
}

/** Bandeau chez les autres quand quelqu'un est en magasin : c'est le moment d'ajouter ses oublis. */
export function ShoppingNotice({ onAdd }: { onAdd: () => void }) {
  const { fid, user } = useFamily();
  const session = useShoppingSession(fid);
  if (!session || session.uid === user.uid) return null;
  return (
    <div className="notice shopping-notice" role="status">
      <div className="notice-text">
        <strong>
          🛒 {session.name} fait les courses {sinceLabel(session.at)}.
        </strong>{' '}
        Un oubli ? Ajoutez-le vite à la liste.
      </div>
      <div className="notice-actions">
        <button className="btn btn-small btn-primary" onClick={onAdd}>
          Ajouter un article
        </button>
      </div>
    </div>
  );
}
