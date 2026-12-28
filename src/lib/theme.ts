export type SeasonTheme =
  | 'autumn-rain'
  | 'default'
  | 'spring'
  | 'summer'
  | 'rainy'
  | 'autumn'
  | 'winter';

export interface SeasonOption {
  id: SeasonTheme;
  label: string;
  badge: string;
  heading: string;
  subtitle: string;
  swatch: string;
  secondarySwatch: string;
  canvasPreview: string;
  description: string;
  showLeaves?: boolean;
}

export const SEASON_THEMES: SeasonOption[] = [
  {
    id: 'autumn-rain',
    label: 'Autumn & Rain',
    badge: 'AUTUMN · RAIN',
    heading: 'Autumn Contacts',
    subtitle: 'Raining leaves and directory data management',
    swatch: '#d97736',
    secondarySwatch: '#62929e',
    canvasPreview: '#141115',
    description: 'Burnt sienna & monsoon cyan',
    showLeaves: true,
  },
  {
    id: 'autumn',
    label: 'Autumn',
    badge: 'AUTUMN',
    heading: 'Autumn Contacts',
    subtitle: 'Warm cedar tones across your contact ledger',
    swatch: '#c2410c',
    secondarySwatch: '#b45309',
    canvasPreview: '#170f0b',
    description: 'Cedar sienna',
    showLeaves: true,
  },
  {
    id: 'rainy',
    label: 'Rainy',
    badge: 'MONSOON',
    heading: 'Rainy Contacts',
    subtitle: 'Quiet teal tones for your personal directory',
    swatch: '#62929e',
    secondarySwatch: '#0f766e',
    canvasPreview: '#091316',
    description: 'Monsoon slate & teal',
  },
  {
    id: 'spring',
    label: 'Spring',
    badge: 'SPRING',
    heading: 'Spring Contacts',
    subtitle: 'Botanical sage tones for your growing directory',
    swatch: '#15803d',
    secondarySwatch: '#4d7c0f',
    canvasPreview: '#0a140e',
    description: 'Botanical sage',
    showLeaves: true,
  },
  {
    id: 'summer',
    label: 'Summer',
    badge: 'SUMMER',
    heading: 'Summer Contacts',
    subtitle: 'Sunlit amber tones across your saved contacts',
    swatch: '#b45309',
    secondarySwatch: '#0369a1',
    canvasPreview: '#161108',
    description: 'Warm amber',
  },
  {
    id: 'winter',
    label: 'Winter',
    badge: 'WINTER',
    heading: 'Winter Contacts',
    subtitle: 'Crisp indigo tones for your curated address book',
    swatch: '#4f46e5',
    secondarySwatch: '#64748b',
    canvasPreview: '#0b0f1e',
    description: 'Alpine indigo',
  },
  {
    id: 'default',
    label: 'Classic',
    badge: 'CLASSIC',
    heading: 'Contacts',
    subtitle: 'Manage people, groups, notes, and exports in one place',
    swatch: '#1d4ed8',
    secondarySwatch: '#0284c7',
    canvasPreview: '#0b1120',
    description: 'Slate & cobalt',
  },
];

const SEASON_KEY = 'phonebook-season-v2';
const MODE_KEY = 'phonebook-theme-v2';

export function getSeasonOption(season: SeasonTheme): SeasonOption {
  return SEASON_THEMES.find((s) => s.id === season) ?? SEASON_THEMES[0];
}

export function loadSavedSeason(): SeasonTheme {
  try {
    const raw = window.localStorage.getItem(SEASON_KEY);
    if (SEASON_THEMES.some((s) => s.id === raw)) {
      return raw as SeasonTheme;
    }
  } catch {
    // Ignore storage restrictions
  }
  return 'autumn-rain';
}

export function saveSeason(season: SeasonTheme): void {
  try {
    window.localStorage.setItem(SEASON_KEY, season);
  } catch {
    // Ignore storage restrictions
  }
}

export function loadSavedDarkMode(): boolean {
  try {
    const raw = window.localStorage.getItem(MODE_KEY);
    if (raw === 'light') return false;
    if (raw === 'dark') return true;
  } catch {
    // Ignore storage restrictions
  }
  return true;
}

export function saveDarkMode(dark: boolean): void {
  try {
    window.localStorage.setItem(MODE_KEY, dark ? 'dark' : 'light');
  } catch {
    // Ignore storage restrictions
  }
}

export function applyThemeToDocument(season: SeasonTheme, darkMode: boolean): void {
  const root = document.documentElement;
  root.dataset.season = season;
  if (darkMode) {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
}
