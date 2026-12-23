import type { Config } from 'tailwindcss';

// Cores da identidade LuxeClean. Os valores ficam em app/globals.css (claro e escuro).
const c = (v: string) => `rgb(var(--${v}) / <alpha-value>)`;

const config: Config = {
  darkMode: 'class',
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: c('bg'),
        fg: c('fg'),
        card: c('card'),
        muted: c('muted'),
        'muted-fg': c('muted-fg'),
        accent: c('accent'),
        primary: c('primary'),
        'primary-fg': c('primary-fg'),
        hl: c('hl'),
        'hl-fg': c('hl-fg'),
        ok: c('ok'),
        'ok-soft': c('ok-soft'),
        warn: c('warn'),
        'warn-soft': c('warn-soft'),
        bad: c('bad'),
        'bad-soft': c('bad-soft'),
        onstatus: c('onstatus'),
        side: c('side'),
        'side-fg': c('side-fg'),
        line: 'rgb(var(--line) / 0.22)',
        'line-input': 'rgb(var(--line) / 0.30)',
      },
      fontFamily: {
        sans: ['Manrope', 'system-ui', 'sans-serif'],
        display: ['Sora', 'Manrope', 'system-ui', 'sans-serif'],
      },
      borderRadius: { DEFAULT: '1rem' },
      boxShadow: {
        soft: '0 1px 2px rgba(0,0,0,0.04), 0 8px 24px -12px rgba(0,0,0,0.08)',
        glow: '0 10px 24px -12px rgba(15,69,65,0.45)',
      },
    },
  },
  plugins: [],
};
export default config;
