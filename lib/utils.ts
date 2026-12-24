import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

// Register custom MD3 typography roles and component shape aliases so twMerge
// never strips text-title/text-headline as text colors or fails to deduplicate rounded-* tokens.
const customTwMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      'font-size': [{ text: ['display', 'headline', 'title', 'body', 'label'] }],
      rounded: [
        {
          rounded: [
            'button',
            'icon-button',
            'card',
            'field',
            'dialog',
            'menu',
            'chip',
            'tooltip',
            'table',
            'message',
          ],
        },
      ],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return customTwMerge(clsx(inputs));
}

export const COLOR_PALETTE = [
  { bg: 'rgba(99,102,241,0.12)', border: 'rgba(99,102,241,0.25)', text: '#6366f1' }, // Indigo
  { bg: 'rgba(16,185,129,0.12)', border: 'rgba(16,185,129,0.25)', text: '#10b981' }, // Emerald
  { bg: 'rgba(245,158,11,0.12)', border: 'rgba(245,158,11,0.25)', text: '#d97706' }, // Amber
  { bg: 'rgba(239,68,68,0.12)', border: 'rgba(239,68,68,0.25)', text: '#ef4444' }, // Red
  { bg: 'rgba(168,85,247,0.12)', border: 'rgba(168,85,247,0.25)', text: '#a855f7' }, // Purple
  { bg: 'rgba(6,182,212,0.12)', border: 'rgba(6,182,212,0.25)', text: '#0891b2' }, // Cyan
  { bg: 'rgba(236,72,153,0.12)', border: 'rgba(236,72,153,0.25)', text: '#ec4899' }, // Pink
  { bg: 'rgba(34,197,94,0.12)', border: 'rgba(34,197,94,0.25)', text: '#16a34a' }, // Green
];

export function toSentenceCase(str: string): string {
  if (!str) return '';
  const trimmed = str.trimStart();
  if (!trimmed) return str;
  const leadingSpaces = str.slice(0, str.length - trimmed.length);
  return leadingSpaces + trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

/** Uppercases the first letter of each word while preserving existing casing (e.g. MySQL, API, OAuth). */
export function toTitleCase(str: string): string {
  if (!str) return '';
  return str.replace(/(^|[\s(/\-_])[a-z]/g, (match) => match.toUpperCase());
}

/** Converts a snake_case or kebab-case identifier into a Title Case display label. */
export function formatIdentifierToTitleCase(str: string): string {
  if (!str) return '';
  const cleaned = str.replace(/[_-]+/g, ' ').trim();
  if (!cleaned) return '';
  return toTitleCase(cleaned);
}

export function formatIdentifierToSentenceCase(str: string): string {
  if (!str) return '';
  const cleaned = str.replace(/[_-]+/g, ' ').trim();
  if (!cleaned) return '';
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

export function toIdCase(str: string, delimiter: '_' | '-' = '_'): string {
  if (!str) return '';
  return str
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, delimiter)
    .replace(new RegExp(`^\\${delimiter}+|\\${delimiter}+$`, 'g'), '');
}

export interface SlugifyOptions {
  /** Allow hyphens (`-`) alongside letters, digits, and underscores. Default: true. */
  allowHyphen?: boolean;
  /** Strip leading non-letter chars so result starts with `[a-z]`. Default: true. */
  requireLeadingLetter?: boolean;
  /** Trim leading and trailing underscores. Default: false. */
  trimUnderscores?: boolean;
  /** Fallback prefix when a non-empty slug doesn't start with `[a-z]`. */
  fallbackPrefix?: string;
  /** Max output length. Default: 64. */
  maxLength?: number;
}

/** Normalize a display name into a snake/kebab identifier (default: starts with `[a-z]`, max 64 chars). */
export function slugify(val: string, options: SlugifyOptions = {}): string {
  const {
    allowHyphen = true,
    requireLeadingLetter = true,
    trimUnderscores = false,
    fallbackPrefix,
    maxLength = 64,
  } = options;

  let result = val
    .toLowerCase()
    .trim()
    .replace(allowHyphen ? /[^a-z0-9_-]+/g : /[^a-z0-9_]+/g, '_');

  if (trimUnderscores) {
    result = result.replace(/^_+|_+$/g, '');
  }

  if (fallbackPrefix) {
    if (!result) return '';
    return (/^[a-z]/.test(result) ? result : `${fallbackPrefix}${result}`).slice(0, maxLength);
  }

  if (requireLeadingLetter) {
    result = result.replace(/^[^a-z]+/, '');
  }

  return result.slice(0, maxLength);
}

export function toTagCase(tag: string): string {
  return (tag || '').trim().toUpperCase();
}

export function parseTagsInput(tagsStr: string): string[] {
  if (!tagsStr) return [];
  return tagsStr
    .split(',')
    .map((t) => t.trim().toUpperCase())
    .filter(Boolean);
}
