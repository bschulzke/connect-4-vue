// The three looks the app can wear, and each one's piece colours.
// Pure data and functions (no Vue, no DOM), so the unit tests can import it.

export const THEMES = ['classic', 'minimal', 'arcade'] as const;
export type Theme = (typeof THEMES)[number];

export const THEME_LABELS: Record<Theme, string> = {
  classic: 'Classic',
  minimal: 'Minimalist',
  arcade: 'Arcade',
};

export const DEFAULT_THEME: Theme = 'classic';

/** Key the chosen theme is saved under in localStorage. */
export const THEME_STORAGE_KEY = 'connect-four-theme';

export function isTheme(value: unknown): value is Theme {
  return typeof value === 'string' && (THEMES as readonly string[]).includes(value);
}

/**
 * The theme to start with: a valid ?theme= in the page's query string (so a
 * host page can choose one for an embed), else the saved choice, else Classic.
 */
export function initialTheme(search: string, saved: string | null): Theme {
  const fromQuery = new URLSearchParams(search).get('theme');
  if (isTheme(fromQuery)) return fromQuery;
  if (isTheme(saved)) return saved;
  return DEFAULT_THEME;
}

export interface Palette {
  /** The colour options, in the order the colour picker shows them. */
  options: string[];
  /** Player One's and Player Two's colours before anyone picks. */
  defaults: [string, string];
}

// Minimalist's "ink" follows the light/dark scheme, so it is a CSS variable.
export const PALETTES: Record<Theme, Palette> = {
  classic: {
    options: ['#D93A2B', '#F5C518', '#E6E6FA', '#f88379', '#9FE2BF', '#89cff0'],
    defaults: ['#D93A2B', '#F5C518'],
  },
  minimal: {
    options: ['var(--ink)', '#E8590C', '#2F6FED', '#1F9D55', '#C2185B', '#7A5AF8'],
    defaults: ['var(--ink)', '#E8590C'],
  },
  arcade: {
    options: ['#38E1FF', '#FF4FA3', '#C6FF4D', '#FFB547', '#9D7BFF', '#FF6B6B'],
    defaults: ['#38E1FF', '#FF4FA3'],
  },
};

const COLOR_NAMES: Record<string, string> = {
  '#D93A2B': 'Red',
  '#F5C518': 'Yellow',
  '#E6E6FA': 'Lavender',
  '#f88379': 'Coral',
  '#9FE2BF': 'Seafoam',
  '#89cff0': 'Baby blue',
  'var(--ink)': 'Ink',
  '#E8590C': 'Orange',
  '#2F6FED': 'Blue',
  '#1F9D55': 'Green',
  '#C2185B': 'Raspberry',
  '#7A5AF8': 'Violet',
  '#38E1FF': 'Cyan',
  '#FF4FA3': 'Pink',
  '#C6FF4D': 'Lime',
  '#FFB547': 'Amber',
  '#9D7BFF': 'Purple',
  '#FF6B6B': 'Salmon',
};

/** A colour's name for the colour picker's buttons. */
export function colorName(color: string): string {
  return COLOR_NAMES[color] ?? color;
}
