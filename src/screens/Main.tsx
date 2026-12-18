import { useEffect, useState } from 'react';
import { useAutoBackup } from '../data/backup';
import { BadgeProvider } from '../data/badges';
import { setLogContext } from '../data/errorlog';
import { BackupReminder, WhatsNew } from './Notices';
import { Celebrations } from './Badges';
import { useFamily } from '../data/store';
import { familyProgress } from '../lib/stars';
import { shiftWeek, weekIdOf, weekNumber, weekRangeLabel } from '../lib/week';
import { BookIcon, CalendarIcon, CartIcon, ChevronLeft, ChevronRight, GearIcon, PulseIcon, StarIcon } from '../ui/Icons';
import { useLocalState } from '../ui/kit';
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

type Tab = 'recettes' | 'semaine' | 'courses' | 'sport';

const TITLES: Record<Tab, string> = {
  recettes: 'Recettes',
  semaine: 'Ma semaine',
  courses: 'Courses',
  sport: 'Activités',
};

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
  const [tab, setTab] = useLocalState<Tab>('onglet', 'recettes');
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
  const { ambiance } = usePrefs();
  useEffect(installTapSounds, []);
  const [familyOpen, setFamilyOpen] = useState(false);
  const { stars, max } = familyProgress(members, agenda);
  const toBuy = groupRows(items).filter((r) => !r.checked).length;
  const current = weekIdOf(new Date());
  useAutoBackup();

  const tabs: Array<{ id: Tab; label: string; icon: React.ReactNode; badge?: number }> = [
    { id: 'recettes', label: 'Recettes', icon: <BookIcon /> },
    { id: 'semaine', label: 'Semaine', icon: <CalendarIcon /> },
    { id: 'courses', label: 'Courses', icon: <CartIcon />, badge: toBuy },
    { id: 'sport', label: 'Activités', icon: <PulseIcon /> },
  ];

  return (
    <div className="app">
      <Ambiance />
      <header className="topbar">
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
        {tab !== 'courses' && (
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

      <main className="main">
        <BackupReminder />
        <div className="screen" key={tab}>
        {tab === 'recettes' && <RecipesScreen />}
        {tab === 'semaine' && <WeekScreen onGoRecipes={() => setTab('recettes')} />}
        {tab === 'courses' && <ShoppingScreen />}
        {tab === 'sport' && <SportScreen onOpenFamily={() => setFamilyOpen(true)} />}
        </div>
      </main>

      <nav className="tabbar" aria-label="Sections">
        <TabbarDecor ambiance={ambiance} />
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
      <WhatsNew />
    </div>
  );
}
