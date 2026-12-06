/**
 * NCTB Kids design tokens.
 *
 * `colors` and `shadows` keep their original keys so existing imports
 * (AppHeader, VideoActivity, LeaderboardV2Screen, ...) keep working.
 * New screens and components should use `palette`, `type`, `space`,
 * `radius` and `touch` instead of hard-coded values.
 */

export const colors = {
  background: '#FFFDF7',
  surface: '#FFFFFF',
  ink: '#2D2A26',
  muted: '#72808E',
  green: '#58C800',
  greenDark: '#357A00',
  blue: '#10B6EF',
  orange: '#FF8A00',
  yellow: '#FFD43B',
  red: '#FF5B5B',
  border: '#D8E1E8',
  locked: '#E9ECEF',
};

/** One palette for the learner experience (purple is what the lesson screens already use). */
export const palette = {
  brand: '#7653BD',
  brandDark: '#5B3D9C',
  brandSoft: '#EEE6FF',

  success: '#2E9E3A',
  successDark: '#1F7A2A',
  successSoft: '#DFF5DB',

  warning: '#B26A00',
  warningSoft: '#FFF0C8',

  danger: '#D93F3F',
  dangerSoft: '#FFE3E3',

  info: '#1F6F99',
  infoSoft: '#E9F5FF',

  bg: '#F8F5FB',
  card: '#FFFFFF',
  line: '#E6E0E9',
  ink: '#201C22',
  inkSoft: '#5E5662', // 6.6:1 on white (the old #817984 was ~4:1)
  disabled: '#D2CCD6',
  onBrand: '#FFFFFF',
};

/**
 * Type scale. Learner-facing text should never go below `small` (14).
 * Use `body` or larger for anything a child has to read.
 */
export const type = {
  caption: 13, // badges, counters only
  small: 14,
  body: 17,
  bodyLarge: 19,
  button: 19,
  title: 22,
  heading: 28,
  display: 34,
} as const;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

export const radius = { sm: 12, md: 18, lg: 26, pill: 999 } as const;

/** Minimum touch sizes. Young children need larger targets than the 44px adult guideline. */
export const touch = { min: 48, comfortable: 56, primary: 64 } as const;

export const shadows = {
  card: {
    elevation: 4,
    shadowColor: '#1B2430',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.18,
    shadowRadius: 4,
  },
  soft: {
    elevation: 2,
    shadowColor: '#1B2430',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
};
