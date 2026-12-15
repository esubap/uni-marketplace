/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: [
          '"Plus Jakarta Sans"',
          '"Inter"',
          '"Noto Sans Ethiopic"',
          'system-ui',
          'sans-serif',
        ],
      },
      colors: {
        navy: {
          950: '#070C18',
          900: '#0B1324',
          850: '#101B33',
          800: '#162442',
          700: '#21335C',
        },
        market: {
          teal: '#0D9488',
          cyan: '#0284C7',
          emerald: '#059669',
        },
      },
      boxShadow: {
        glow: '0 12px 32px -12px rgba(13, 148, 136, 0.35)',
        card: '0 6px 24px -8px rgba(15, 23, 42, 0.08)',
      },
      keyframes: {
        'fade-up': {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
      },
      animation: {
        'fade-up': 'fade-up 0.3s ease-out both',
      },
    },
  },
  plugins: [],
};
