import { useEffect, useRef, useState } from 'react';
import { useAutoBackup } from '../data/backup';
import { BadgeProvider } from '../data/badges';
import { setLogContext } from '../data/errorlog';
import { BackupReminder, ShoppingNotice, WhatsNew } from './Notices';
import { TodayScreen } from './Today';
import { PrepareWeekSheet } from './Plan';
import { KidView } from './Kids';
import { Celebrations } from './Badges';
import { useFamily } from '../data/store';
import { familyProgress } from '../lib/stars';
import { shiftWeek, weekIdOf, weekNumber, weekRangeLabel } from '../lib/week';
import { BookIcon, CalendarIcon, CartIcon, ChevronLeft, ChevronRight, GearIcon, PulseIcon, StarIcon, SunIcon } from '../ui/Icons';
import { FamilySheet } from './Family';
import { RecipesScreen } from './Recipes';
import { ShoppingScreen, groupRows } from './Shopping';
import { SportScreen } from './Sport';
import { SyncBadge } from './Sync';
import { Ambiance } from '../ui/Ambiance';
import { TabbarDecor } from '../ui/Decor';
import { installTapSounds } from '../ui/sounds';
import { usePrefs } from '../ui/theme';
import { WeekScreen } from './Week';

type Tab = 'aujourdhui' | 'recettes' | 'semaine' | 'courses' | 'sport';

const TITLES: Record<Tab, string> = {
  aujourdhui: 'Aujourd’hui',
  recettes: 'Recettes',
  semaine: 'Ma semaine',
  courses: 'Courses',
  sport: 'Activités',
};

const TAB_KEY = 'onglet';

/**
 * Onglet affiché : « Aujourd'hui » à chaque lancement de l'appli ; gardé si l'on recharge la page
 * (mémoire de session). Juste après l'arrivée dans une famille : « Recettes », pour choisir ses repas.
 */
function useSessionTab(): [Tab, (t: Tab) => void] {
  const [tab, setTab] = useState<Tab>(() => {
    try {
      const v = sessionStorage.getItem(TAB_KEY);
      return v && v in TITLES ? (v as Tab) : 'aujourdhui';
    } catch {
      return 'aujourdhui';
    }
  });
  const set = (t: Tab) => {
    setTab(t);
    try {
      sessionStorage.setItem(TAB_KEY, t);
    } catch {
      /* stockage indisponible */
    }
  };
  return [tab, set];
}

export function Main() {
  return (
    <BadgeProvider>
      <MainScreen />
      <Celebrations />
    </BadgeProvider>
  );
}

function MainScreen() {
  const { week, setWeek, members, agenda, items, fid, me } = useFamily();
  useEffect(() => setLogContext(fid, me.name), [fid, me.name]);
  const [tab, setTab] = useSessionTab();
  // Raccourcis de l'icône (appui long) : « Ajouter aux courses », « Ma semaine ».
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    const wanted = q.get('onglet');
    if (wanted && wanted in TITLES) {
      setTab(wanted as Tab);
      if (!q.get('ajout')) window.history.replaceState(null, '', location.pathname);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Chaque onglet s'ouvre en haut (sinon il gardait la position de l'onglet précédent).
  const mainRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (mainRef.current) mainRef.current.scrollTop = 0;
  }, [tab]);
  const { ambiance } = usePrefs();
  useEffect(installTapSounds, []);
  const [familyOpen, setFamilyOpen] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [kid, setKid] = useState<string | null>(null);
  const { stars, max } = familyProgress(members, agenda);
  const toBuy = groupRows(items).filter((r) => !r.checked).length;
  const current = weekIdOf(new Date());
  useAutoBackup();

  const tabs: Array<{ id: Tab; label: string; icon: React.ReactNode; badge?: number }> = [
    { id: 'aujourdhui', label: 'Accueil', icon: <SunIcon /> },
    { id: 'recettes', label: 'Recettes', icon: <BookIcon /> },
    { id: 'semaine', label: 'Semaine', icon: <CalendarIcon /> },
    { id: 'courses', label: 'Courses', icon: <CartIcon />, badge: toBuy },
    { id: 'sport', label: 'Activités', icon: <PulseIcon /> },
  ];

  return (
    <div className="app">
      <Ambiance />
      <header className={`topbar${tab === 'courses' ? ' compact' : ''}`}>
        <div className="topbar-row">
          <div className="title-block">
            <h1 className="screen-title">{TITLES[tab]}</h1>
            <SyncBadge />
          </div>
          <div className="top-actions">
            {max > 0 && (
              <button className="stars-pill" onClick={() => setTab('sport')} aria-label={`${stars}/${max} étoile${stars > 1 ? 's' : ''} cette semaine`}>
                <StarIcon filled size={18} />
                {stars}/{max}
              </button>
            )}
            <button className="icon-btn" onClick={() => setFamilyOpen(true)} aria-label="Famille et réglages">
              <GearIcon />
            </button>
          </div>
        </div>
        {tab !== 'courses' && tab !== 'aujourdhui' && (
          <nav className="week-nav" aria-label="Choix de la semaine">
            <button className="icon-btn" onClick={() => setWeek(shiftWeek(week, -1))} aria-label="Semaine précédente">
              <ChevronLeft />
            </button>
            <button className="week-label" onClick={() => setWeek(current)}>
              <small>{week === current ? 'Cette semaine' : week === shiftWeek(current, 1) ? 'Semaine prochaine' : `Semaine ${weekNumber(week)}`}</small>
              <strong>
                S{weekNumber(week)} · {weekRangeLabel(week)}
              </strong>
              {week !== current && <span className="sr-only">, revenir à la semaine en cours</span>}
            </button>
            <button className="icon-btn" onClick={() => setWeek(shiftWeek(week, 1))} aria-label="Semaine suivante">
              <ChevronRight />
            </button>
          </nav>
        )}
      </header>

      <main className="main" ref={mainRef}>
        {tab !== 'courses' && <BackupReminder />}
        <ShoppingNotice
          onAdd={() => {
            setTab('courses');
            window.setTimeout(() => {
              const field = document.getElementById('new-item');
              // En mode magasin, le champ est derrière le bouton « + ».
              if (field) field.focus();
              else document.getElementById('open-add')?.click();
            }, 80);
          }}
        />
        <div className="screen" key={tab}>
        {tab === 'aujourdhui' && (
          <TodayScreen
            onGo={setTab}
            onPrepare={(w) => {
              setWeek(w);
              setPreparing(true);
            }}
            onKid={setKid}
          />
        )}
        {tab === 'recettes' && <RecipesScreen />}
        {tab === 'semaine' && <WeekScreen onGoRecipes={() => setTab('recettes')} onPrepare={() => setPreparing(true)} />}
        {tab === 'courses' && <ShoppingScreen />}
        {tab === 'sport' && <SportScreen onOpenFamily={() => setFamilyOpen(true)} />}
        </div>
      </main>

      <nav className="tabbar" aria-label="Sections">
        {/* Pas de décor sur les courses : il masquerait la dernière ligne de la liste. */}
        {tab !== 'courses' && <TabbarDecor ambiance={ambiance} />}
        {tabs.map((t) => (
          <button key={t.id} className="tab" aria-current={tab === t.id ? 'page' : undefined} onClick={() => setTab(t.id)}>
            {t.icon}
            {t.label}
            {t.badge ? (
              <span className="tab-badge" aria-label={`${t.badge} à acheter`}>
                {t.badge}
              </span>
            ) : null}
          </button>
        ))}
      </nav>

      {familyOpen && <FamilySheet onClose={() => setFamilyOpen(false)} />}
      {preparing && <PrepareWeekSheet onClose={() => setPreparing(false)} onGo={setTab} />}
      {kid && <KidView memberId={kid} onClose={() => setKid(null)} />}
      <WhatsNew />
    </div>
  );
}
