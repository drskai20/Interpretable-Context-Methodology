/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,html}'],
  theme: {
    extend: {
      colors: {
        bone: '#F7F2E8',
        sand: '#EFE6D6',
        cream: '#FBF7EF',
        espresso: '#2A1A12',
        ink: '#14110F',
        rust: '#B5562A',
        marigold: '#FA8F21',
        teal: '#17666B',
        muted: '#7A6A5C',
        line: '#D9CDBB',
      },
      fontFamily: {
        display: ['"Instrument Serif"', 'Georgia', 'serif'],
        sans: ['"Inter Tight"', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        offset: '4px 4px 0 0 rgba(42, 26, 18, 1)',
        'offset-sm': '2px 2px 0 0 rgba(42, 26, 18, 1)',
        offsetXl: '8px 8px 0 0 rgba(42, 26, 18, 1)',
        lift: '0 30px 70px -35px rgba(42, 26, 18, 0.45)',
      },
      borderRadius: {
        '4xl': '2rem',
      },
      opacity: {
        8: '0.08',
        12: '0.12',
        15: '0.15',
        18: '0.18',
        22: '0.22',
        35: '0.35',
        45: '0.45',
        55: '0.55',
        65: '0.65',
        85: '0.85',
      },
      animation: {
        'fade-up': 'fadeUp 0.6s cubic-bezier(0.22, 1, 0.36, 1) both',
        blink: 'blink 1.1s steps(2, start) infinite',
        'pulse-soft': 'pulseSoft 2.2s ease-in-out infinite',
      },
      keyframes: {
        fadeUp: {
          from: { opacity: '0', transform: 'translateY(12px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        blink: {
          to: { visibility: 'hidden' },
        },
        pulseSoft: {
          '0%, 100%': { opacity: '0.55' },
          '50%': { opacity: '1' },
        },
      },
    },
  },
  plugins: [],
};
