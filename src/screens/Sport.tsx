import { useFamily } from '../data/store';
import { activityDef } from '../lib/activities';
import { familyProgress, type MemberProgress } from '../lib/stars';
import { StarIcon } from '../ui/Icons';
import { initials } from '../ui/kit';
import { ActivityTypesManager } from './ActivityTypes';
import { BadgesSection } from './Badges';
import { StarsChart } from './StarsChart';
import { YearlyCard } from './Yearly';

function ProgressRow({ label, done, planned, quota, color }: { label: string; done: number; planned: number; quota: number; color: string }) {
  if (quota === 0) return null;
  const pct = (n: number) => `${Math.min(100, (n / quota) * 100)}%`;
  const plannedShown = Math.max(0, Math.min(planned, quota - done));
  return (
    <div>
      <div className="progress-head">
        <span>{label}</span>
        <span>
          {done} / {quota}
          {planned > 0 && <span className="sub"> · {planned} prévu{planned > 1 ? 's' : ''}</span>}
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
  const { family } = useFamily();
  const { member, quotas } = p;
  const label = (kind: 'sport' | 'stretch' | 'date' | 'walk') => activityDef(kind, family)?.label ?? kind;
  const color = (kind: 'sport' | 'stretch' | 'date' | 'walk') => activityDef(kind, family)?.strong ?? 'var(--muted)';
  return (
    <div className="card stack">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <div className="row">
          <span className="avatar" style={{ background: member.color }}>
            {initials(member.name)}
          </span>
          <span style={{ fontSize: 18, fontWeight: 800 }}>{member.name}</span>
        </div>
        <div className="row" style={{ gap: 2, flexWrap: 'wrap', justifyContent: 'flex-end' }} role="img" aria-label={`${p.stars} étoile${p.stars > 1 ? 's' : ''} sur ${p.maxStars}`}>
          {Array.from({ length: p.maxStars }, (_, k) => (
            <StarIcon key={k} filled={k < p.stars} size={24} />
          ))}
        </div>
      </div>
      <ProgressRow label={label('sport')} done={p.sportDone} planned={p.sportPlanned} quota={quotas.sport} color={color('sport')} />
      <ProgressRow label={label('stretch')} done={p.stretchDone} planned={p.stretchPlanned} quota={quotas.stretch} color={color('stretch')} />
      <ProgressRow label={label('date')} done={p.dateDone} planned={p.datePlanned} quota={quotas.date} color={color('date')} />
      <ProgressRow label={label('walk')} done={p.walkDone} planned={p.walkPlanned} quota={quotas.walk} color={color('walk')} />
      <ProgressRow label="Petites tâches" done={p.tasksDone} planned={p.tasksPlanned} quota={quotas.tasks} color={activityDef('task', family)?.strong ?? 'var(--muted)'} />
    </div>
  );
}

/** Onglet Activités : objectifs de la semaine par personne, courbes d'étoiles, gestion des activités. */
export function SportScreen({ onOpenFamily }: { onOpenFamily: () => void }) {
  const { members, agenda } = useFamily();
  const { people } = familyProgress(members, agenda);

  return (
    <div className="stack">
      <h2 className="section-title">Objectifs de la semaine</h2>
      {people.length === 0 ? (
        <div className="card stack">
          <span>Aucun objectif n’est défini.</span>
          <button className="btn" onClick={onOpenFamily}>
            Régler les objectifs
          </button>
        </div>
      ) : (
        <>
          {people.map((p) => (
            <MemberCard key={p.member.id} p={p} />
          ))}
        </>
      )}
      <YearlyCard />
      {people.length > 0 && (
        <>
          <StarsChart />
          <BadgesSection />
        </>
      )}

      <h2 className="section-title">Gérer les activités</h2>
      <ActivityTypesManager />
    </div>
  );
}
