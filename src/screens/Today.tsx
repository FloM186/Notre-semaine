import { collection, getDocs, query, where } from 'firebase/firestore';
import { useEffect, useMemo, useState } from 'react';
import { setAgendaDone } from '../data/actions';
import { useBadges } from '../data/badges';
import { startShopping } from '../data/session';
import { useFamily } from '../data/store';
import { db } from '../firebase';
import { useOutings } from '../data/outings';
import { earnsStar } from '../lib/activities';
import { yearlyDefs } from '../lib/yearly';
import { recapIsEmpty, reviewYear, weekRecap, yearReview, type YearReview } from '../lib/review';
import { familyProgress } from '../lib/stars';
import type { AgendaItem, MenuEntry, Slot } from '../lib/types';
import { SLOTS, shiftWeek, todayKey, weekIdOf, weekNumber, weekRangeLabel } from '../lib/week';
import { vibrate } from '../ui/haptics';
import { CheckIcon, StarIcon } from '../ui/Icons';
import { Sheet, initials } from '../ui/kit';
import { playSound } from '../ui/sounds';
import { itemColor, itemLabel } from './Week';
import { groupRows } from './Shopping';
import { KidsCard } from './Kids';

type Go = (tab: 'recettes' | 'semaine' | 'courses' | 'sport') => void;

const DAY = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
const slotOrder = (s: Slot) => SLOTS.findIndex((x) => x.id === s);
const RECAP_KEY = 'bilan-semaine-vu';

function readLocal(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Accueil du jour : repas, activités à cocher, courses, étoiles, bilans. */
export function TodayScreen({ onGo, onPrepare, onKid }: { onGo: Go; onPrepare: (week: string) => void; onKid: (id: string) => void }) {
  const data = useFamily();
  const { members, items, fid, user, me } = data;
  const { current, previous, currentWeek } = useBadges();
  const today = todayKey();
  const todayItems = useMemo(
    () => current.filter((i) => i.date === today).sort((a, b) => slotOrder(a.slot) - slotOrder(b.slot)),
    [current, today],
  );
  const meals = todayItems.filter((i) => i.kind === 'meal');
  const activities = todayItems.filter((i) => i.kind !== 'meal');
  const toBuy = groupRows(items).filter((r) => !r.checked).length;
  const { people } = familyProgress(members, current);
  const yearly = useOutings();
  const date = DAY.format(new Date());

  return (
    <div className="stack today">
      <h2 className="today-date">{date.charAt(0).toUpperCase() + date.slice(1)}</h2>

      <WeekRecapCard previous={previous} previousWeek={shiftWeek(currentWeek, -1)} />
      <PrepareCard currentWeek={currentWeek} onPrepare={onPrepare} />
      <KidsCard onOpen={onKid} />
      <YearReviewCard />

      <section className="card stack" aria-labelledby="today-meals">
        <h3 id="today-meals" className="card-title">
          Au menu aujourd’hui
        </h3>
        {meals.length ? (
          <ul className="today-list">
            {meals.map((m) => (
              <li key={m.id}>
                <span className="dot" style={{ background: itemColor(m, data) }} />
                <span className="sub today-slot">{SLOTS.find((s) => s.id === m.slot)?.label}</span>
                <strong>{itemLabel(m, data)}</strong>
                <span />
              </li>
            ))}
          </ul>
        ) : (
          <p className="hint">Aucun repas placé aujourd’hui.</p>
        )}
        <button className="btn btn-small" onClick={() => onGo('semaine')}>
          Ouvrir la semaine
        </button>
      </section>

      <section className="card stack" aria-labelledby="today-activities">
        <h3 id="today-activities" className="card-title">
          Activités du jour
        </h3>
        {activities.length ? (
          <ul className="today-list">
            {activities.map((a) => (
              <TodayActivity key={a.id} item={a} />
            ))}
          </ul>
        ) : (
          <p className="hint">Rien de prévu aujourd’hui.</p>
        )}
      </section>

      <section className="card stack" aria-labelledby="today-shopping">
        <h3 id="today-shopping" className="card-title">
          Courses
        </h3>
        <p className="hint" style={{ fontWeight: 700 }}>
          {toBuy ? `${toBuy} article${toBuy > 1 ? 's' : ''} à acheter` : 'La liste est vide.'}
        </p>
        <div className="row">
          <button className="btn grow" onClick={() => onGo('courses')}>
            Voir la liste
          </button>
          {toBuy > 0 && (
            <button
              className="btn btn-primary grow"
              onClick={() => {
                // Mode magasin directement, et l'autre téléphone est prévenu.
                try {
                  localStorage.setItem('mode-magasin', String(Date.now()));
                } catch {
                  /* stockage indisponible */
                }
                startShopping(fid, user.uid, me.name);
                onGo('courses');
              }}
            >
              Je pars faire les courses
            </button>
          )}
        </div>
      </section>

      {people.length > 0 && (
        <button className="card today-stars" onClick={() => onGo('sport')} aria-label="Étoiles de la semaine : voir les activités">
          <span className="card-title">Étoiles de la semaine</span>
          {people.map((p) => (
            <span key={p.member.id} className="row" style={{ gap: 8 }}>
              <span className="avatar avatar-small" style={{ background: p.member.color }}>
                {initials(p.member.name)}
              </span>
              <span style={{ fontWeight: 700, minWidth: 0, flex: 1 }}>{p.member.name}</span>
              <StarIcon filled size={18} />
              <strong>
                {p.stars}/{p.maxStars}
              </strong>
            </span>
          ))}
          {yearly.ready && yearly.outings.length > 0 && (
            <span className="row today-yearly" style={{ gap: 8 }}>
              <span style={{ fontWeight: 700, minWidth: 0, flex: 1 }}>Sorties de l’année</span>
              <strong>
                {yearly.done}/{yearly.total}
              </strong>
            </span>
          )}
        </button>
      )}
    </div>
  );
}

function TodayActivity({ item }: { item: AgendaItem }) {
  const data = useFamily();
  const label = itemLabel(item, data);
  return (
    <li>
      <span className="dot" style={{ background: itemColor(item, data) }} />
      <span className="sub today-slot">{SLOTS.find((s) => s.id === item.slot)?.label}</span>
      <span className="today-label">{label}</span>
      <button
        className="done-btn"
        aria-pressed={Boolean(item.done)}
        aria-label={`${label} : ${item.done ? 'fait' : 'à faire'}`}
        onClick={() => {
          setAgendaDone(data.fid, item, !item.done);
          if (!item.done) {
            const star = earnsStar(item, data.family);
            playSound(star ? 'star' : 'check');
            vibrate(star ? 'star' : 'check');
          }
        }}
      >
        {item.done && <CheckIcon size={16} />}
        {item.done ? 'Fait' : 'À faire'}
      </button>
    </li>
  );
}

/** « Semaine dernière » : affichée jusqu'à ce qu'on la ferme (une fois par semaine et par téléphone). */
function WeekRecapCard({ previous, previousWeek }: { previous: AgendaItem[]; previousWeek: string }) {
  const { members } = useFamily();
  const { ready } = useBadges();
  const [seen, setSeen] = useState(() => readLocal(RECAP_KEY));
  const recap = useMemo(() => weekRecap(members, previous), [members, previous]);
  if (!ready || seen === previousWeek || recapIsEmpty(recap)) return null;
  const perfect = recap.people.filter((p) => p.perfect).map((p) => p.member.name);

  return (
    <section className="card stack recap" aria-labelledby="recap-title">
      <h3 id="recap-title" className="card-title">
        Semaine dernière
      </h3>
      {recap.maxStars > 0 && (
        <p className="recap-big">
          <StarIcon filled size={26} /> {recap.stars} / {recap.maxStars} étoiles
        </p>
      )}
      <ul className="recap-list">
        {recap.people.map((p) => (
          <li key={p.member.id}>
            {p.member.name} : {p.stars}/{p.maxStars}
            {p.perfect ? ' · objectifs atteints 🎉' : ''}
          </li>
        ))}
        {recap.meals > 0 && <li>{recap.meals} repas maison placés dans la semaine</li>}
        {recap.done > 0 && (
          <li>
            {recap.done} activité{recap.done > 1 ? 's' : ''} faite{recap.done > 1 ? 's' : ''}
          </li>
        )}
      </ul>
      {perfect.length > 0 && perfect.length === recap.people.length && <p className="hint">Toute la famille a atteint ses objectifs. Bravo !</p>}
      <button
        className="btn btn-small"
        onClick={() => {
          try {
            localStorage.setItem(RECAP_KEY, previousWeek);
          } catch {
            /* stockage indisponible */
          }
          setSeen(previousWeek);
        }}
      >
        C’est noté
      </button>
    </section>
  );
}

/** Du 15 décembre au 15 janvier : « Votre année en chiffres ». */
function YearReviewCard() {
  const year = reviewYear();
  const [open, setOpen] = useState(false);
  if (year === null) return null;
  return (
    <>
      <button className="card year-card" onClick={() => setOpen(true)}>
        <span className="card-title">Votre année {year} en chiffres</span>
        <span className="hint">Séances, dates, recettes préférées… Toucher pour voir.</span>
      </button>
      {open && <YearReviewSheet year={year} onClose={() => setOpen(false)} />}
    </>
  );
}

function YearReviewSheet({ year, onClose }: { year: number; onClose: () => void }) {
  const { fid, members, family } = useFamily();
  const [review, setReview] = useState<YearReview | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    // Lu une seule fois, à l'ouverture : toute l'année d'agenda et de menus.
    const range = (name: string) =>
      getDocs(query(collection(db, 'families', fid, name), where('week', '>=', `${year}-W01`), where('week', '<=', `${year}-W53`)));
    Promise.all([range('agenda'), range('menu')])
      .then(([a, m]) =>
        setReview(
          yearReview(
            year,
            members,
            a.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AgendaItem, 'id'>) })),
            m.docs.map((d) => d.data() as MenuEntry),
            yearlyDefs(family),
          ),
        ),
      )
      .catch(() => setError('Bilan indisponible pour l’instant (connexion ?).'));
  }, [fid, year, members, family]);

  return (
    <Sheet title={`Votre année ${year}`} onClose={onClose} tall>
      {!review && !error && <p className="hint">Calcul du bilan…</p>}
      {error && <p className="hint">{error}</p>}
      {review && (
        <div className="stack">
          <div className="year-grid">
            <div className="year-stat">
              <strong>{review.stars}</strong>
              <span>étoiles en famille</span>
            </div>
            <div className="year-stat">
              <strong>{review.meals}</strong>
              <span>repas placés</span>
            </div>
            <div className="year-stat">
              <strong>{review.familyPerfectWeeks}</strong>
              <span>semaines parfaites en famille</span>
            </div>
            <div className="year-stat">
              <strong>{review.activeWeeks}</strong>
              <span>semaines organisées avec l’appli</span>
            </div>
          </div>
          {review.people.map((p) => (
            <section key={p.member.id} className="card stack" aria-label={p.member.name}>
              <div className="row" style={{ gap: 8 }}>
                <span className="avatar avatar-small" style={{ background: p.member.color }}>
                  {initials(p.member.name)}
                </span>
                <strong>{p.member.name}</strong>
              </div>
              <ul className="recap-list">
                {p.sport > 0 && <li>{p.sport} séances de sport</li>}
                {p.stretch > 0 && <li>{p.stretch} séances d’étirements</li>}
                {p.date > 0 && <li>{p.date} dates ❤️</li>}
                {p.walk > 0 && <li>{p.walk} balade{p.walk > 1 ? 's' : ''}</li>}
                <li>
                  {p.stars} étoiles · {p.perfectWeeks} semaine{p.perfectWeeks > 1 ? 's' : ''} parfaite{p.perfectWeeks > 1 ? 's' : ''}
                </li>
              </ul>
            </section>
          ))}
          {review.outings.length > 0 && (
            <section className="card stack" aria-label="Sorties de l’année">
              <strong>Sorties de l’année</strong>
              <ul className="recap-list">
                {review.outings.map((o) => (
                  <li key={o.label}>
                    {o.label}
                    {o.count > 1 ? ` (${o.count} fois)` : ''}
                  </li>
                ))}
              </ul>
            </section>
          )}
          {review.topRecipes.length > 0 && (
            <section className="card stack" aria-label="Recettes préférées">
              <strong>Recettes préférées</strong>
              <ol className="recap-list">
                {review.topRecipes.map((r) => (
                  <li key={r.name}>
                    {r.name} ({r.count} fois)
                  </li>
                ))}
              </ol>
            </section>
          )}
          {review.stars === 0 && review.meals === 0 && <p className="hint">Pas encore de données cette année : rendez-vous l’an prochain !</p>}
        </div>
      )}
    </Sheet>
  );
}

/** Du vendredi au dimanche : préparer la semaine prochaine ; sinon, la semaine en cours. */
function PrepareCard({ currentWeek, onPrepare }: { currentWeek: string; onPrepare: (week: string) => void }) {
  const day = new Date().getDay();
  const weekend = day === 5 || day === 6 || day === 0;
  const target = weekend ? shiftWeek(currentWeek || weekIdOf(new Date()), 1) : currentWeek || weekIdOf(new Date());
  return (
    <button className={`card prepare-card${weekend ? ' highlight' : ''}`} onClick={() => onPrepare(target)}>
      <span className="card-title">{weekend ? 'Préparer la semaine prochaine' : 'Préparer cette semaine'}</span>
      <span className="hint">
        Semaine {weekNumber(target)} · {weekRangeLabel(target)} : menu, repas, séances. Les courses se remplissent toutes seules.
      </span>
    </button>
  );
}
