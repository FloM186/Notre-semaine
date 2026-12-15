/** Apparence : suit le téléphone (« auto ») ou forcée en clair ou en sombre. */
export type Appearance = 'auto' | 'light' | 'dark';

const KEY = 'apparence';
const BAR = { light: '#F5EFE6', dark: '#1D1816' };
const media = window.matchMedia('(prefers-color-scheme: dark)');

export function getAppearance(): Appearance {
  const v = localStorage.getItem(KEY);
  return v === 'light' || v === 'dark' ? v : 'auto';
}

function isDark(a: Appearance): boolean {
  return a === 'dark' || (a === 'auto' && media.matches);
}

/** Couleur de la barre d'état du téléphone, accordée au fond de l'appli. */
function syncThemeColor(a: Appearance) {
  const color = isDark(a) ? BAR.dark : BAR.light;
  document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((m) => {
    m.content = a === 'auto' ? (m.media.includes('dark') ? BAR.dark : BAR.light) : color;
  });
}

export function applyAppearance(a: Appearance) {
  if (a === 'auto') {
    localStorage.removeItem(KEY);
    delete document.documentElement.dataset.theme;
  } else {
    localStorage.setItem(KEY, a);
    document.documentElement.dataset.theme = a;
  }
  syncThemeColor(a);
}

media.addEventListener('change', () => syncThemeColor(getAppearance()));
