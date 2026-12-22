import { palette } from '@kidlog/shared';
import { Platform } from 'react-native';

/**
 * KIDLOG design tokens. Every screen and component reads from here; no
 * component hardcodes a colour, size or radius.
 */
export const colors = {
  canvas: palette.canvas,
  surface: '#FFFFFF',
  surfaceMuted: '#EFEEE7',
  surfaceSunken: '#E9E7DE',
  border: '#E3E1D8',
  borderStrong: '#CFCCC0',

  text: palette.charcoal,
  textMuted: palette.grey,
  textFaint: '#A3AAA2',
  textOnAccent: palette.charcoal,

  sage: palette.sage,
  sageDeep: '#6F8A72',
  sageTint: '#E4ECE3',
  lavender: palette.lavender,
  lavenderTint: '#F0EBF6',
  peach: palette.peach,
  peachTint: '#FAEAE2',
  butter: palette.butter,
  butterTint: '#FAF4DA',
  sky: palette.sky,
  skyTint: '#EAF2F8',

  /** Marks weekdays that have events. */
  eventDay: '#F9CFA2',

  danger: '#C46A5A',
  dangerTint: '#F6E1DC',
  warning: '#C9A43B',
  success: '#6F8A72',

  overlay: 'rgba(48, 56, 51, 0.36)',

  // Night mode for the wall tablet
  night: {
    canvas: '#171B19',
    surface: '#212623',
    border: '#2E3430',
    text: '#E9E7DE',
    textMuted: '#9AA39B',
    eventDay: '#D9A878',
  },
} as const;

export const spacing = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
  huge: 48,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 18,
  xl: 24,
  pill: 999,
} as const;

export const fonts = {
  display: 'Fraunces_600SemiBold',
  displayMedium: 'Fraunces_500Medium',
  body: 'DMSans_400Regular',
  bodyMedium: 'DMSans_500Medium',
  bodySemibold: 'DMSans_600SemiBold',
  bodyBold: 'DMSans_700Bold',
} as const;

export const type = {
  hero: { fontFamily: fonts.display, fontSize: 34, lineHeight: 40, letterSpacing: -0.4 },
  title: { fontFamily: fonts.display, fontSize: 26, lineHeight: 32, letterSpacing: -0.2 },
  heading: { fontFamily: fonts.displayMedium, fontSize: 20, lineHeight: 26 },
  subheading: { fontFamily: fonts.bodySemibold, fontSize: 16, lineHeight: 22 },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22 },
  bodyStrong: { fontFamily: fonts.bodySemibold, fontSize: 15, lineHeight: 22 },
  small: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18 },
  smallStrong: { fontFamily: fonts.bodySemibold, fontSize: 13, lineHeight: 18 },
  caption: { fontFamily: fonts.bodyMedium, fontSize: 11, lineHeight: 14, letterSpacing: 0.6, textTransform: 'uppercase' as const },
  // Tablet sizes: readable from a few metres away.
  wallClock: { fontFamily: fonts.display, fontSize: 88, lineHeight: 92, letterSpacing: -2 },
  wallTitle: { fontFamily: fonts.display, fontSize: 36, lineHeight: 42 },
  wallHeading: { fontFamily: fonts.displayMedium, fontSize: 24, lineHeight: 30 },
  wallBody: { fontFamily: fonts.bodyMedium, fontSize: 20, lineHeight: 28 },
  wallSmall: { fontFamily: fonts.body, fontSize: 16, lineHeight: 22 },
} as const;

export const shadow = Platform.select({
  ios: {
    soft: { shadowColor: '#303833', shadowOpacity: 0.06, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } },
    lifted: { shadowColor: '#303833', shadowOpacity: 0.12, shadowRadius: 18, shadowOffset: { width: 0, height: 8 } },
  },
  android: {
    soft: { elevation: 2 },
    lifted: { elevation: 6 },
  },
  default: {
    soft: { boxShadow: '0 4px 14px rgba(48,56,51,0.06)' },
    lifted: { boxShadow: '0 10px 24px rgba(48,56,51,0.12)' },
  },
}) as { soft: object; lifted: object };

/** Minimum touch target (Apple HIG 44pt; tablet uses larger). */
export const touch = { min: 44, wall: 64 } as const;

export const theme = { colors, spacing, radius, fonts, type, shadow, touch };
export type Theme = typeof theme;
