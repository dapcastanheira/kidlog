/** KIDLOG brand palette (UX appendix, section 2). */
export const palette = {
  canvas: '#F7F6F1',
  sage: '#A9BDAA',
  lavender: '#D7CBE8',
  peach: '#F2C9B8',
  butter: '#F1E3A7',
  sky: '#C9DDED',
  charcoal: '#303833',
  grey: '#778078',
} as const;

/** Suggested family-member colours. Every member's colour is configurable. */
export const memberColorChoices = [
  { name: 'Blue', value: '#C9DDED' },
  { name: 'Lavender', value: '#D7CBE8' },
  { name: 'Peach', value: '#F2C9B8' },
  { name: 'Sage', value: '#A9BDAA' },
  { name: 'Butter', value: '#F1E3A7' },
  { name: 'Rose', value: '#EBC4CF' },
  { name: 'Mint', value: '#BFE0D3' },
  { name: 'Sand', value: '#E9D3B0' },
] as const;

export const DEFAULT_TIMEZONE = 'Europe/Berlin';

export function deviceTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || DEFAULT_TIMEZONE;
  } catch {
    return DEFAULT_TIMEZONE;
  }
}
