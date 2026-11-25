export const theme = {
  colors: {
    primary: '#2D7D56',
    primarySoft: '#E4F2E9',
    background: '#F8F9F6',
    surface: '#FFFFFF',
    textPrimary: '#19231D',
    textSecondary: '#626F65',
    border: '#E3E8E2',
  },
  spacing: {
    xs: 4,
    sm: 8,
    md: 12,
    lg: 16,
    xl: 24,
    '2xl': 32,
  },
  radii: {
    sm: 8,
    md: 12,
    lg: 16,
    xl: 24,
    full: 9999,
  },
  fontSizes: {
    caption: 12,
    label: 14,
    body: 16,
    heading: 20,
    title: 28,
  },
  fontWeights: {
    regular: '400',
    medium: '500',
    semibold: '600',
    bold: '700',
  },
} as const;
