import { setAgendaDone } from '../data/actions';
import { useFamily } from '../data/store';
import { activityDef, activityLabel } from '../lib/activities';
import { familyProgress, type MemberProgress } from '../lib/stars';
import { SLOTS, slotLabel, weekDays } from '../lib/week';
import { CheckIcon, StarIcon } from '../ui/Icons';
import { initials } from '../ui/kit';
import { ActivityTypesManager } from './ActivityTypes';
import { StarsChart } from './StarsChart';

function ProgressRow({ label, done, planned, quota, color }: { label: string; done: number; planned: number; quota: number; color: string }) {
  if (quota === 0) return null;
  const pct = (n: number) => `${Math.min(100, (n / quota) * 100)}%`;
  const plannedShown = Math.max(0, Math.min(planned, quota - done));
  return (
    <div>
      <div className="progress-head">
        <span>{label} (faites)</span>
        <span>
          {done} / {quota}
          {planned > 0 && <span className="sub"> · {planned} prévue{planned > 1 ? 's' : ''}</span>}
        </span>
      </div>
      <div className="bar" aria-hidden="true">
        <span style={{ width: pct(done), background: color }} />
        <span style={{ width: pct(plannedShown), background: color, opacity: 0.3 }} />
      </div>
    </div>
  );
}

function MemberCard({ p }: { p: MemberProgress }) {
  const { member } = p;
  return (
    <div className="card stack">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <div className="row">
          <span className="avatar" style={{ background: member.color }}>
            {initials(member.name)}
          </span>
          <span style={{ fontSize: 18, fontWeight: 800 }}>{member.name}</span>
        </div>
        <div className="row" style={{ gap: 2 }} role="img" aria-label={`${p.stars} étoile${p.stars > 1 ? 's' : ''} sur ${p.maxStars}`}>
          {Array.from({ length: p.maxStars }, (_, k) => (
            <StarIcon key={k} filled={k < p.stars} size={26} />
          ))}
        </div>
      </div>
      <ProgressRow label="Sport" done={p.sportDone} planned={p.sportPlanned} quota={member.quotas.sport} color="var(--sport)" />
      <ProgressRow label="Étirements" done={p.stretchDone} planned={p.stretchPlanned} quota={member.quotas.stretch} color="var(--stretch)" />
    </div>
  );
}

/** Onglet Activités : défis sport (étoiles) et tout ce qui est prévu dans la semaine hors repas. */
export function SportScreen({ onGoWeek, onOpenFamily }: { onGoWeek: () => void; onOpenFamily: () => void }) {
  const { members, agenda, week, fid, family } = useFamily();
  const { people, stars, max } = familyProgress(members, agenda);
  const slotIndex = (s: string) => SLOTS.findIndex((x) => x.id === s);
  const activities = agenda
    .filter((a) => a.kind !== 'meal')
    .sort((a, b) => a.date.localeCompare(b.date) || slotIndex(a.slot) - slotIndex(b.slot));
  const days = weekDays(week);
  const left = max - stars;

  return (
    <div className="stack">
      <div className="section-title">Défis sport</div>
      {people.length === 0 ? (
        <div className="card stack">
          <span>Aucun objectif de sport n’est défini.</span>
          <button className="btn" onClick={onOpenFamily}>
            Régler les objectifs
          </button>
        </div>
      ) : (
        <>
          <p className="hint">Chaque séance marquée « faite » rapporte une étoile, dans la limite de l’objectif de la semaine.</p>
          {people.map((p) => (
            <MemberCard key={p.member.id} p={p} />
          ))}
          <div className="family-msg">
            {left === 0
              ? `Semaine parfaite : ${stars} étoiles sur ${max}. Bravo à tous !`
              : `Défi famille : ${stars} / ${max} étoiles. Encore ${left} pour une semaine parfaite.`}
          </div>
          <StarsChart />
        </>
      )}

      <div className="section-title">Au programme cette semaine ({activities.length})</div>
      {activities.length === 0 ? (
        <p className="hint">Rien de prévu pour l’instant : sport, date, balade, activité en famille, batch cooking…</p>
      ) : (
        <div className="list-card">
          {activities.map((s) => {
            const d = days.find((x) => x.key === s.date);
            const who = s.memberId ? family.members?.[s.memberId]?.name : undefined;
            return (
              <div className="menu-row" key={s.id}>
                <span className="dot" style={{ background: activityDef(s.kind, family.activityTypes, s)?.strong ?? 'var(--muted)' }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 800 }}>{activityLabel(s, who, family.activityTypes)}</div>
                  <div className="sub">
                    {d ? `${d.long} ${d.dayOfMonth}` : s.date} · {slotLabel(s.slot).toLowerCase()}
                    {s.note ? ` · ${s.note}` : ''}
                  </div>
                </div>
                <button className="done-btn" aria-pressed={Boolean(s.done)} onClick={() => setAgendaDone(fid, s.id, !s.done)}>
                  {s.done && <CheckIcon size={16} />}
                  {s.done ? 'Fait' : 'À faire'}
                </button>
              </div>
            );
          })}
        </div>
      )}

      <button className="btn btn-primary btn-block" onClick={onGoWeek}>
        Placer une activité dans l’agenda
      </button>

      <div className="section-title">Gérer les activités</div>
      <ActivityTypesManager />
    </div>
  );
}
