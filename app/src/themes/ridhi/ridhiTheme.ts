/*
 * ERP 2.0's own look, built on Astryx's white "neutral" theme (18 Dec, Ravi):
 * one indigo brand colour, a light grey band behind the six section tabs with
 * a thick indigo line under the chosen one, and a soft grey page so the white
 * cards stand out instead of white sitting on white.
 *
 * After changing this file run `npm run theme` to rebuild it.
 */
import { defineTheme } from '@astryxdesign/core/theme'
import { neutralTheme } from '@astryxdesign/theme-neutral/built'

/* the computer's own clear office letters, nothing to download (Ravi, 24 Dec: "the font is not good"):
 * Segoe UI on Windows, Roboto on Android, San Francisco on Apple */
const OFFICE_FONT = '"Segoe UI Variable Text", "Segoe UI", Roboto, -apple-system, BlinkMacSystemFont, Arial, sans-serif'

export const ridhiTheme = defineTheme({
  name: 'ridhi',
  extends: neutralTheme,
  tokens: {
    '--font-family-body': OFFICE_FONT,
    '--font-family-heading': OFFICE_FONT,
    '--color-accent': ['#4F46E5', '#8B85F5'],
    '--color-text-accent': ['#4338CA', '#A5A0F8'],
    '--color-icon-accent': ['#4F46E5', '#A5A0F8'],
    '--color-accent-muted': ['#4F46E51F', '#8B85F52E'],
    '--color-background-body': ['#F4F5F9', '#111114'],
  },
  components: {
    'nav-icon': {
      base: { backgroundColor: 'var(--color-accent)', color: 'var(--color-on-accent)', borderRadius: '10px' },
    },
    'tab-list': {
      base: {
        /* the tabs sit inside the white top bar, on the same line as the name (Ravi, 18 Dec) */
        backgroundColor: 'transparent',
        alignSelf: 'stretch',
      },
    },
    tab: {
      base: {
        color: 'var(--color-text-secondary)',
        ':hover': { color: 'var(--color-text-primary)', backgroundColor: 'transparent' },
      },
      selected: { color: 'var(--color-text-accent)', fontWeight: 'var(--font-weight-semibold)' },
    },
    'tab-indicator': {
      base: { height: '3px', borderRadius: '3px 3px 0 0', backgroundColor: 'var(--color-accent)' },
    },
    card: {
      base: { borderRadius: '16px' },
      /* the soft indigo tile behind each section's icon, beside its title */
      'variant:accent': { backgroundColor: 'var(--color-accent-muted)', borderColor: 'transparent' },
    },
    'app-shell': {
      base: { backgroundColor: 'var(--color-background-body)' },
    },
    'layout-content': {
      base: { backgroundColor: 'var(--color-background-body)' },
    },
    'app-shell-header': {
      base: { backgroundColor: 'var(--color-background-surface)' },
    },
  },
})
