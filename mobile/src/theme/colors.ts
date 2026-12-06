/**
 * LifeMate colour tokens — refined for WCAG AA text (>=4.5:1), WCAG 1.4.11
 * non-text UI controls (>=3.0:1), and monotonic dark-mode tonal elevation
 * (background -> surfaceMuted -> surface -> surfaceRaised).
 */

export interface ColorTokens {
  background: string;
  surface: string;
  surfaceMuted: string;
  surfaceRaised: string;
  surfaceInverse: string;
  onSurfaceInverse: string;
  accentOnInverse: string;
  dangerOnInverse: string;
  border: string;
  borderStrong: string;
  borderControl: string;

  primary: string;
  primaryPressed: string;
  primaryStrong: string;
  primarySoft: string;
  onPrimary: string;
  secondary: string;

  text: string;
  textSecondary: string;
  textTertiary: string;

  accent: string;
  accentSoft: string;
  accentText: string;
  success: string;
  successSoft: string;
  successText: string;
  warning: string;
  warningSoft: string;
  warningText: string;
  danger: string;
  dangerSoft: string;
  dangerText: string;

  track: string;
  overlay: string;
  shadow: string;
}

export const lightColors: ColorTokens = {
  background: '#F5F7F4',
  surfaceMuted: '#EBF0EC',
  surface: '#FFFFFF',
  surfaceRaised: '#FFFFFF',
  surfaceInverse: '#1D2C26',
  onSurfaceInverse: '#F4F8F6',
  accentOnInverse: '#B8DFD1',
  dangerOnInverse: '#F29B9B',
  border: '#DFE7E2',
  borderStrong: '#C5D2CB',
  borderControl: '#8A9A93',

  primary: '#3F6B60',
  primaryPressed: '#32584F',
  primaryStrong: '#2B5148',
  primarySoft: '#E2EDE8',
  onPrimary: '#FFFFFF',
  secondary: '#9EC2B4',

  text: '#1B2A25',
  textSecondary: '#4E5D57',
  textTertiary: '#5B6963',

  accent: '#C49250',
  accentSoft: '#F6EEE2',
  accentText: '#7D5825',
  success: '#468764',
  successSoft: '#E2F0E8',
  successText: '#2D6244',
  warning: '#C9923B',
  warningSoft: '#FAF0DE',
  warningText: '#825614',
  danger: '#B54848',
  dangerSoft: '#F8E8E6',
  dangerText: '#963535',

  track: '#E3EBE6',
  overlay: 'rgba(18, 30, 26, 0.42)',
  shadow: '#1B362F',
};

export const darkColors: ColorTokens = {
  // Strictly monotonic tonal elevation: darker recessed tracks -> lighter raised sheets.
  background: '#0F1412',
  surfaceMuted: '#151C19',
  surface: '#1B2420',
  surfaceRaised: '#232E2A',
  surfaceInverse: '#E6EFEA',
  onSurfaceInverse: '#141E1A',
  accentOnInverse: '#2B5148',
  dangerOnInverse: '#B54848',
  border: '#27332E',
  borderStrong: '#384741',
  borderControl: '#5A6C64',

  primary: '#86B8A8',
  primaryPressed: '#74A797',
  primaryStrong: '#B5D8CC',
  primarySoft: '#1D302A',
  onPrimary: '#0E1915',
  secondary: '#5B887A',

  text: '#E8EFEA',
  textSecondary: '#A6B6AF',
  textTertiary: '#889992',

  accent: '#D9B583',
  accentSoft: '#2C251C',
  accentText: '#E6C99E',
  success: '#7AC098',
  successSoft: '#192C22',
  successText: '#9AD2B2',
  warning: '#E0B46D',
  warningSoft: '#2E2618',
  warningText: '#EDCE96',
  danger: '#E28B8B',
  dangerSoft: '#341E1D',
  dangerText: '#F2AAAA',

  track: '#25312C',
  overlay: 'rgba(0, 0, 0, 0.6)',
  shadow: '#000000',
};

/**
 * Light-mode category hues tuned for >= 3.5:1 icon contrast on soft tints
 * while staying calm alongside the sage brand palette.
 */
export const categoryColors = {
  food: '#3F7F69',
  transport: '#4C6F99',
  shopping: '#AD6553',
  bills: '#A67A2E',
  health: '#5C8743',
  education: '#6E5FA1',
  entertainment: '#AE607E',
  housing: '#876B4B',
  other: '#697772',
} as const;

export const darkCategoryColors: Record<keyof typeof categoryColors, string> = {
  food: '#6DB39A',
  transport: '#7FA3CF',
  shopping: '#D99684',
  bills: '#DEB56A',
  health: '#94BF78',
  education: '#A394D1',
  entertainment: '#DC99B3',
  housing: '#BC9F7E',
  other: '#9CA9A4',
};
