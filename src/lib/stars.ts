import type { AgendaItem, Member, Quotas } from './types';

export interface MemberProgress {
  member: Member;
  quotas: Required<Quotas>;
  sportDone: number;
  sportPlanned: number;
  stretchDone: number;
  stretchPlanned: number;
  dateDone: number;
  datePlanned: number;
  walkDone: number;
  walkPlanned: number;
  tasksDone: number;
  tasksPlanned: number;
  stars: number;
  maxStars: number;
}

/**
 * L'objectif « balade » existe depuis cette semaine-là : les semaines d'avant gardent leur total
 * (une semaine parfaite le reste, dans les badges comme dans le bilan de l'année).
 */
export const WALK_SINCE = '2026-W52';

/** Objectifs de la semaine ; « date » et « balade » absents d'un profil : 1 pour un compte, 0 pour un enfant. */
export function quotasOf(member: Member): Required<Quotas> {
  const q = member.quotas ?? { sport: 0, stretch: 0 };
  return { sport: q.sport ?? 0, stretch: q.stretch ?? 0, date: q.date ?? (member.uid ? 1 : 0), walk: q.walk ?? (member.uid ? 1 : 0), tasks: q.tasks ?? 0 };
}

/**
 * Une étoile par séance faite, dans la limite de l'objectif de la semaine.
 * Les séances seulement prévues ne comptent pas encore.
 * Un date ou une balade « tout le monde » compte pour chacun.
 */
export function memberProgress(member: Member, items: AgendaItem[]): MemberProgress {
  const q = quotasOf(member);
  if (items[0] && items[0].week < WALK_SINCE) q.walk = 0;
  const count = (kind: 'sport' | 'stretch' | 'date' | 'walk' | 'task', done: boolean) =>
    items.filter(
      (i) => i.kind === kind && Boolean(i.done) === done && (i.memberId === member.id || ((kind === 'date' || kind === 'walk') && !i.memberId)),
    ).length;
  const sportDone = count('sport', true);
  const stretchDone = count('stretch', true);
  const dateDone = count('date', true);
  const walkDone = count('walk', true);
  // Petites tâches : seulement celles confiées à la personne.
  const tasksDone = q.tasks ? count('task', true) : 0;
  return {
    member,
    quotas: q,
    sportDone,
    sportPlanned: count('sport', false),
    stretchDone,
    stretchPlanned: count('stretch', false),
    dateDone,
    datePlanned: count('date', false),
    walkDone,
    walkPlanned: count('walk', false),
    tasksDone,
    tasksPlanned: q.tasks ? count('task', false) : 0,
    stars:
      Math.min(sportDone, q.sport) +
      Math.min(stretchDone, q.stretch) +
      Math.min(dateDone, q.date) +
      Math.min(walkDone, q.walk) +
      Math.min(tasksDone, q.tasks),
    maxStars: q.sport + q.stretch + q.date + q.walk + q.tasks,
  };
}

export function familyProgress(members: Member[], items: AgendaItem[]) {
  const people = members.map((m) => memberProgress(m, items)).filter((p) => p.maxStars > 0);
  const stars = people.reduce((a, p) => a + p.stars, 0);
  const max = people.reduce((a, p) => a + p.maxStars, 0);
  return { people, stars, max };
}
