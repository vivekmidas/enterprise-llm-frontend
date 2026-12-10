/**
 * Legacy JS theme reference mapped strictly to canonical CSS custom properties
 * defined in app/globals.css. Prefer Tailwind semantic utilities in new code.
 */
export const THEME = {
  mint: 'var(--foreground)',
  mintLight: 'var(--secondary)',
  mintBorder: 'var(--ring)',
  primary: 'var(--primary)',
  secondary: 'var(--secondary)',
  bg: 'var(--background)',
  card: 'var(--card)',
  border: 'var(--border)',
  textPrimary: 'var(--foreground)',
  textSecondary: 'var(--muted-foreground)',
  textMuted: 'var(--muted-foreground)',
};

export const theme = THEME;
export type Theme = typeof THEME;
