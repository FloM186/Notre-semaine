import { useState } from 'react';
import { setAgendaDone } from '../data/actions';
import { useBadges } from '../data/badges';
import { useFamily } from '../data/store';
import { activityLabel } from '../lib/activities';
import { badgesOf, liveCounters } from '../lib/badges';
import { memberProgress } from '../lib/stars';
import type { AgendaItem, Member } from '../lib/types';
import { SLOTS, todayKey, weekDays } from '../lib/week';
import { vibrate } from '../ui/haptics';
import { BadgeIcon, CheckIcon, StarIcon } from '../ui/Icons';
import { initials } from '../ui/kit';
import { playSound } from '../ui/sounds';

/** Profils sans compte : les enfants. */
export function childrenOf(members: Member[]): Member[] {
  return members.filter((m) => !m.uid);
}

/** Sur l'accueil : un bouton par enfant pour ouvrir son espace. */
export function KidsCard({ onOpen }: { onOpen: (id: string) => void }) {
  const { members } = useFamily();
  const { current } = useBadges();
  const kids = childrenOf(members);
  if (!kids.length) return null;
  return (
    <section className="card stack" aria-labelledby="kids-title">
      <h3 id="kids-title" className="card-title">
        Espace enfants
      </h3>
      <div className="stack" style={{ gap: 8 }}>
        {kids.map((k) => {
          const p = memberProgress(k, current);
          return (
            <button key={k.id} className="btn kid-open" onClick={() => onOpen(k.id)} aria-label={`Ouvrir l’espace de ${k.name}`}>
              <span className="avatar avatar-small" style={{ background: k.color }}>
                {initials(k.name)}
              </span>
              <span style={{ flex: 1, textAlign: 'left' }}>{k.name}</span>
              {p.maxStars > 0 && (
                <span className="row" style={{ gap: 4 }}>
                  <StarIcon filled size={18} />
                  {p.stars}/{p.maxStars}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
}

function label(item: AgendaItem, kid: Member, family: Parameters<typeof activityLabel>[2]): string {
  if (item.kind === 'task') return item.text ?? 'Petite tâche';
  // Sans le prénom : dans l'espace de Lina, « Sport » suffit.
  void kid;
  return activityLabel(item, undefined, family);
}

/**
 * Espace d'un enfant, à lui montrer sur le téléphone d'un parent : grandes étoiles,
 * ce qu'il a à faire aujourd'hui (« J'ai fini ! »), la suite de la semaine et ses badges.
 */
export function KidView({ memberId, onClose }: { memberId: string; onClose: () => void }) {
  const { members, fid, family } = useFamily();
  const { current, previous, summary } = useBadges();
  const [cheer, setCheer] = useState('');
  const kid = members.find((m) => m.id === memberId);
  if (!kid) return null;

  const p = memberProgress(kid, current);
  const today = todayKey();
  const mine = current
    .filter((i) => i.kind !== 'meal' && i.memberId === kid.id)
    .sort((a, b) => a.date.localeCompare(b.date) || SLOTS.findIndex((s) => s.id === a.slot) - SLOTS.findIndex((s) => s.id === b.slot));
  const todays = mine.filter((i) => i.date === today);
  const later = mine.filter((i) => i.date > today && !i.done);
  const days = current[0] ? weekDays(current[0].week) : [];
  const dayName = (key: string) => days.find((d) => d.key === key)?.long ?? '';
  const badges = summary ? badgesOf(kid, liveCounters(summary, kid, [previous, current]), summary.earned[kid.id]).filter((b) => b.earned) : [];

  return (
    <div className="kid-view" role="dialog" aria-modal="true" aria-label={`Espace de ${kid.name}`} style={{ ['--kid' as string]: kid.color }}>
      <div className="kid-top">
        <button className="btn btn-small" onClick={onClose}>
          ← Retour
        </button>
      </div>
      <div className="kid-hello">
        <span className="avatar kid-avatar" style={{ background: kid.color }}>
          {initials(kid.name)}
        </span>
        <h2>Bonjour {kid.name} !</h2>
      </div>

      {p.maxStars > 0 && (
        <section className="kid-card" aria-label="Mes étoiles de la semaine">
          <div className="kid-title">Mes étoiles de la semaine</div>
          <div className="kid-stars" role="img" aria-label={`${p.stars} étoile${p.stars > 1 ? 's' : ''} sur ${p.maxStars}`}>
            {Array.from({ length: p.maxStars }, (_, k) => (
              <StarIcon key={k} filled={k < p.stars} size={44} />
            ))}
          </div>
          {p.stars === p.maxStars && <div className="kid-cheer">Tous tes objectifs sont atteints, bravo !</div>}
        </section>
      )}

      <section className="kid-card" aria-label="Aujourd’hui">
        <div className="kid-title">Aujourd’hui</div>
        {todays.length === 0 && <p className="kid-empty">Rien à faire aujourd’hui. Profite !</p>}
        {todays.map((i) => {
          const text = label(i, kid, family);
          return (
            <div key={i.id} className={`kid-task${i.done ? ' done' : ''}`}>
              <span className="kid-task-text">{text}</span>
              <button
                className="kid-done"
                aria-pressed={Boolean(i.done)}
                aria-label={`${text} : ${i.done ? 'fini' : 'pas encore fini'}`}
                onClick={() => {
                  setAgendaDone(fid, i, !i.done);
                  if (!i.done) {
                    playSound('star');
                    vibrate('star');
                    setCheer(`Bravo ${kid.name} ! ⭐`);
                    window.setTimeout(() => setCheer(''), 2500);
                  }
                }}
              >
                {i.done ? (
                  <>
                    <CheckIcon size={22} /> Fini !
                  </>
                ) : (
                  'J’ai fini !'
                )}
              </button>
            </div>
          );
        })}
        <div className="kid-cheer" role="status" aria-live="polite">
          {cheer}
        </div>
      </section>

      {later.length > 0 && (
        <section className="kid-card" aria-label="Cette semaine">
          <div className="kid-title">Cette semaine</div>
          <ul className="kid-later">
            {later.map((i) => (
              <li key={i.id}>
                <strong>{dayName(i.date)}</strong> · {label(i, kid, family)}
              </li>
            ))}
          </ul>
        </section>
      )}

      {badges.length > 0 && (
        <section className="kid-card" aria-label="Mes badges">
          <div className="kid-title">Mes badges</div>
          <ul className="kid-badges">
            {badges.map((b) => (
              <li key={b.def.id}>
                <span className="kid-badge-icon">
                  <BadgeIcon icon={b.def.icon} size={30} />
                </span>
                {b.def.label}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
