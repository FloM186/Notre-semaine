import type { AgendaItem, Member } from './types';

export interface MemberProgress {
  member: Member;
  sportDone: number;
  sportPlanned: number;
  stretchDone: number;
  stretchPlanned: number;
  stars: number;
  maxStars: number;
}

/**
 * Une étoile par séance faite, dans la limite du quota de la semaine.
 * Les séances seulement prévues ne comptent pas encore.
 */
export function memberProgress(member: Member, items: AgendaItem[]): MemberProgress {
  const mine = items.filter((i) => i.memberId === member.id);
  const count = (kind: 'sport' | 'stretch', done: boolean) =>
    mine.filter((i) => i.kind === kind && Boolean(i.done) === done).length;
  const sportDone = count('sport', true);
  const stretchDone = count('stretch', true);
  const q = member.quotas ?? { sport: 0, stretch: 0 };
  return {
    member,
    sportDone,
    sportPlanned: count('sport', false),
    stretchDone,
    stretchPlanned: count('stretch', false),
    stars: Math.min(sportDone, q.sport) + Math.min(stretchDone, q.stretch),
    maxStars: q.sport + q.stretch,
  };
}

export function familyProgress(members: Member[], items: AgendaItem[]) {
  const people = members.map((m) => memberProgress(m, items)).filter((p) => p.maxStars > 0);
  const stars = people.reduce((a, p) => a + p.stars, 0);
  const max = people.reduce((a, p) => a + p.maxStars, 0);
  return { people, stars, max };
}
