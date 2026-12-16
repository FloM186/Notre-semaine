import { useState } from 'react';
import { useFamily } from '../data/store';
import { Sheet } from '../ui/kit';

const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

/** « 14:32 », « hier 18:05 » ou « 12 déc. 09:10 ». */
export function when(d: Date, now = new Date()): string {
  const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(now) - day(d)) / 86_400_000);
  if (diff === 0) return hm;
  if (diff === 1) return `hier ${hm}`;
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${hm}`;
}

/** Dernière modification de la liste de courses : qui et quand. */
export function useLastShoppingChange(): { who: string; at: Date } | null {
  const { items, family, me } = useFamily();
  let best: { who: string; at: Date } | null = null;
  for (const i of items) {
    const at = i.updatedAt?.toDate?.();
    if (!at || (best && at <= best.at)) continue;
    const who = i.updatedBy === me.uid ? 'vous' : family.members?.[i.updatedBy ?? '']?.name ?? 'quelqu’un';
    best = { who, at };
  }
  return best;
}

const LABEL = { ok: 'À jour', pending: 'Envoi…', offline: 'Hors ligne' } as const;

/** Petit indicateur sous le titre de chaque onglet ; le toucher ouvre le détail. */
export function SyncBadge() {
  const { sync } = useFamily();
  const [open, setOpen] = useState(false);
  const time = sync.state === 'ok' && sync.at ? ` · ${when(sync.at)}` : '';
  return (
    <>
      <button className="sync-badge" onClick={() => setOpen(true)} aria-label={`Synchronisation : ${LABEL[sync.state]}${time}. Voir le détail`}>
        <span className={`sync-dot${sync.state === 'ok' ? '' : ` ${sync.state}`}`} aria-hidden="true" />
        {LABEL[sync.state]}
        {time}
      </button>
      {open && <SyncSheet onClose={() => setOpen(false)} />}
    </>
  );
}

function SyncSheet({ onClose }: { onClose: () => void }) {
  const { sync, members } = useFamily();
  const last = useLastShoppingChange();
  const accounts = members.filter((m) => m.uid).map((m) => m.name);
  const state = {
    ok: 'Connecté : tout ce que vous voyez est enregistré sur le serveur et partagé avec la famille.',
    pending: 'Envoi en cours : vos dernières modifications partent vers le serveur.',
    offline: 'Hors connexion : vos modifications sont gardées sur ce téléphone et partiront toutes seules au retour du réseau.',
  }[sync.state];

  return (
    <Sheet title="Synchronisation" onClose={onClose}>
      <div className="row" style={{ alignItems: 'flex-start', gap: 10 }}>
        <span className={`sync-dot${sync.state === 'ok' ? '' : ` ${sync.state}`}`} aria-hidden="true" style={{ marginTop: 7 }} />
        <p style={{ margin: 0, fontWeight: 700 }}>{state}</p>
      </div>
      <dl className="sync-details">
        <dt>Dernier échange avec le serveur</dt>
        <dd>{sync.at ? when(sync.at) : 'pas encore depuis l’ouverture'}</dd>
        <dt>Dernière modification des courses</dt>
        <dd>{last ? `${when(last.at)}, par ${last.who}` : 'aucune'}</dd>
        <dt>Comptes de la famille</dt>
        <dd>{accounts.join(', ')}</dd>
      </dl>
      <p className="hint">Les changements des autres arrivent en direct, en général en une seconde.</p>
    </Sheet>
  );
}
