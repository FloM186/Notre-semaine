import { useEffect, useMemo, useRef, useState } from 'react';
import { recordBadges, useBadges } from '../data/badges';
import { useFamily } from '../data/store';
import { badgesOf, FAMILY_BADGES, liveCounters, liveFamily, newBadges, type BadgeState } from '../lib/badges';
import { memberProgress } from '../lib/stars';
import type { Member } from '../lib/types';
import { ConfettiBurst } from '../ui/Confetti';
import { BadgeIcon, StarIcon } from '../ui/Icons';
import { initials } from '../ui/kit';
import { playCelebration } from '../ui/sounds';
import { vibrate } from '../ui/haptics';

const perfect = (m: Member, items: Parameters<typeof memberProgress>[1]) => {
  const p = memberProgress(m, items);
  return p.maxStars > 0 && p.stars === p.maxStars;
};

/**
 * Fêtes : quand quelqu'un atteint tous ses objectifs de la semaine, ou gagne un badge.
 * Monté une fois pour toute l'appli : ça marche depuis n'importe quel onglet, et sur l'autre téléphone aussi.
 */
export function Celebrations() {
  const { fid, members } = useFamily();
  const { summary, current, previous, currentWeek, ready } = useBadges();
  const [burst, setBurst] = useState<string[] | null>(null);
  // Bannière à part (et non le message habituel en bas) : elle ne remplace ni n'est remplacée par un autre message.
  const [banner, setBanner] = useState<{ id: number; text: string } | null>(null);
  const bannerTimer = useRef(0);
  const pending = useRef<{ messages: string[]; colors: string[] }>({ messages: [], colors: [] });
  const timer = useRef(0);
  const celebrated = useRef(new Set<string>());
  const wasPerfect = useRef<Map<string, boolean> | null>(null);

  const celebrate = (message: string, color: string) => {
    pending.current.messages.push(message);
    pending.current.colors.push(color);
    clearTimeout(timer.current);
    // Petit délai : on laisse le son de l'étoile, et on regroupe ce qui arrive ensemble.
    timer.current = window.setTimeout(() => {
      const { messages, colors } = pending.current;
      pending.current = { messages: [], colors: [] };
      setBanner({ id: Date.now(), text: messages.join(' · ') });
      clearTimeout(bannerTimer.current);
      bannerTimer.current = window.setTimeout(() => setBanner(null), 5000);
      setBurst([...new Set(colors), 'var(--star)', 'var(--accent)'].map(resolveColor));
      playCelebration();
      vibrate('fete');
    }, 450);
  };

  // Semaine parfaite : seulement au passage, pas à l'ouverture de l'appli.
  useEffect(() => {
    if (!ready) return;
    const now = new Map(members.map((m) => [m.id, perfect(m, current)]));
    const before = wasPerfect.current;
    wasPerfect.current = now;
    if (!before) return;
    for (const m of members) {
      if (now.get(m.id) && before.get(m.id) === false) celebrate(`Bravo ${m.name} : objectifs de la semaine atteints !`, m.color);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current, members, ready]);

  // Nouveaux badges (personnes, puis famille).
  useEffect(() => {
    if (!ready || !summary?.through) return;
    for (const m of members) {
      const stored = summary.earned[m.id] ?? {};
      const fresh = newBadges(badgesOf(m, liveCounters(summary, m, [previous, current]), stored), stored).filter(
        (b) => !celebrated.current.has(`${m.id}:${b.id}`),
      );
      if (!fresh.length) continue;
      fresh.forEach((b) => celebrated.current.add(`${m.id}:${b.id}`));
      recordBadges(
        fid,
        m.id,
        fresh.map((b) => b.id),
        currentWeek,
      );
      celebrate(`Nouveau badge pour ${m.name} : ${fresh.map((b) => b.label).join(', ')}`, m.color);
    }
    const fam = liveFamily(summary, members, [previous, current]);
    const storedFam = summary.earned.famille ?? {};
    const freshFam = FAMILY_BADGES.filter((b) => fam >= b.goal && !storedFam[b.id] && !celebrated.current.has(`famille:${b.id}`));
    if (freshFam.length) {
      freshFam.forEach((b) => celebrated.current.add(`famille:${b.id}`));
      recordBadges(
        fid,
        'famille',
        freshFam.map((b) => b.id),
        currentWeek,
      );
      celebrate(`Badge de famille : ${freshFam.map((b) => b.label).join(', ')}`, '#C4501A');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [summary, current, previous, members, ready]);

  useEffect(
    () => () => {
      clearTimeout(timer.current);
      clearTimeout(bannerTimer.current);
    },
    [],
  );

  return (
    <>
      {burst && <ConfettiBurst colors={burst} onDone={() => setBurst(null)} />}
      <div className="celebration-zone" role="status" aria-live="polite">
        {banner && (
          <button key={banner.id} className="celebration" onClick={() => setBanner(null)}>
            <StarIcon filled size={26} />
            <span>{banner.text}</span>
          </button>
        )}
      </div>
    </>
  );
}

/** Couleur CSS calculée (les variables du thème ne passent pas telles quelles dans un canvas). */
function resolveColor(c: string): string {
  if (!c.startsWith('var(')) return c;
  const name = c.slice(4, -1);
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#E0A030';
}

/* ------------------------------------------------------------------ */
/* Onglet Activités : badges de chacun                                 */
/* ------------------------------------------------------------------ */

function BadgeChip({ s }: { s: BadgeState }) {
  return (
    <li className={`badge${s.earned ? ' earned' : ''}`}>
      <span className="badge-icon">
        <BadgeIcon icon={s.def.icon} size={20} />
      </span>
      <span className="badge-text">
        <span className="badge-label">{s.def.label}</span>
        {!s.earned && (
          <span className="badge-progress">
            {s.value} / {s.def.goal}
          </span>
        )}
      </span>
    </li>
  );
}

export function BadgesSection() {
  const { members } = useFamily();
  const { summary, current, previous } = useBadges();
  const people = useMemo(() => {
    if (!summary) return [];
    return members
      .map((m) => ({ m, states: badgesOf(m, liveCounters(summary, m, [previous, current]), summary.earned[m.id]) }))
      .filter((p) => p.states.length > 0);
  }, [summary, current, previous, members]);
  if (!summary || !people.length) return null;
  const fam = liveFamily(summary, members, [previous, current]);

  return (
    <>
      <h2 className="section-title">Badges</h2>
      {people.map(({ m, states }) => {
        const earned = states.filter((s) => s.earned);
        // Les badges obtenus, puis les deux prochains à décrocher (les plus proches du but).
        const next = states
          .filter((s) => !s.earned)
          .sort((a, b) => b.value / b.def.goal - a.value / a.def.goal)
          .slice(0, 2);
        return (
          <div className="card stack" key={m.id}>
            <div className="row">
              <span className="avatar" style={{ background: m.color }}>
                {initials(m.name)}
              </span>
              <span style={{ fontSize: 18, fontWeight: 800 }}>{m.name}</span>
              <span className="sub" style={{ marginLeft: 'auto' }}>
                {earned.length} badge{earned.length > 1 ? 's' : ''}
              </span>
            </div>
            <ul className="badges" aria-label={`Badges de ${m.name}`}>
              {[...earned, ...next].map((s) => (
                <BadgeChip key={s.def.id} s={s} />
              ))}
            </ul>
          </div>
        );
      })}
      {members.filter((m) => memberProgress(m, []).maxStars > 0).length > 1 && (
        <div className="card stack">
          <div className="row">
            <span className="badge-icon family">
              <BadgeIcon icon="family" size={22} />
            </span>
            <span style={{ fontSize: 18, fontWeight: 800 }}>Toute la famille</span>
          </div>
          <ul className="badges" aria-label="Badges de la famille">
            {FAMILY_BADGES.map((b) => (
              <BadgeChip
                key={b.id}
                s={{ def: { ...b, icon: 'crown', value: () => fam }, value: Math.min(fam, b.goal), earned: fam >= b.goal || Boolean(summary.earned.famille?.[b.id]) }}
              />
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
