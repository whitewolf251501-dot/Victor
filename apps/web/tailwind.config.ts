import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: 'class',
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        background: 'var(--background)',
        foreground: 'var(--foreground)',
        card: {
          DEFAULT: 'var(--card)',
          foreground: 'var(--card-foreground)',
        },
        popover: {
          DEFAULT: 'var(--popover)',
          foreground: 'var(--popover-foreground)',
        },
        primary: {
          DEFAULT: 'var(--primary)',
          foreground: 'var(--primary-foreground)',
        },
        secondary: {
          DEFAULT: 'var(--secondary)',
          foreground: 'var(--secondary-foreground)',
        },
        muted: {
          DEFAULT: 'var(--muted)',
          foreground: 'var(--muted-foreground)',
        },
        accent: {
          DEFAULT: 'var(--accent)',
          foreground: 'var(--accent-foreground)',
        },
        destructive: 'var(--destructive)',
        border: 'var(--border)',
        input: 'var(--input)',
        ring: 'var(--ring)',
        surface: 'var(--surface)',
        'surface-2': 'var(--surface-2)',
        elevated: 'var(--elevated)',
        subtle: 'var(--subtle)',
        cyan: 'var(--cyan)',
        violet: 'var(--violet)',
        success: 'var(--success)',
        warning: 'var(--warning)',
        danger: 'var(--danger)',
        vic: {
          black: 'var(--vic-black)',
          dark: 'var(--vic-dark)',
          surface: 'var(--vic-surface)',
          border: 'var(--vic-border)',
          accent: 'var(--vic-accent)',
          purple: 'var(--vic-purple)',
          green: 'var(--vic-green)',
          red: 'var(--vic-red)',
          gold: 'var(--vic-gold)',
          text: 'var(--vic-text)',
          muted: 'var(--vic-muted)',
        },
        hud: {
          dark: '#0d1117',
          border: '#1f293d',
          accent: '#38bdf8',
          amber: '#f59e0b',
          danger: '#ef4444',
          success: '#10b981',
        },
      },
      fontFamily: {
        sans: ['var(--font-inter)', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'monospace'],
      },
    },
  },
  plugins: [],
};

export default config;
