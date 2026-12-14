import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        fricly: {
          canvas: '#FFFEFA',
          ink: '#231B2C',
          lime: '#D8F781',
          lilac: '#EEE7FC',
          apricot: '#F7B58F',
          nav: '#F5F0E8',
        },
        nav: {
          surface: 'var(--nav-surface)', foreground: 'var(--nav-foreground)', muted: 'var(--nav-muted)', hover: 'var(--nav-hover)',
          selected: 'var(--nav-selected)', 'selected-foreground': 'var(--nav-selected-foreground)', focus: 'var(--nav-focus)', border: 'var(--nav-border)',
        },
      },
    },
  },
  plugins: [],
};

export default config;