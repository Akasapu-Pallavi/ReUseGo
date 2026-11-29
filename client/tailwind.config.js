/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#f2faf1',
          100: '#e4f3e2',
          200: '#cde9cb',
          300: '#a9d8ae',
          400: '#70bd83',
          500: '#16834a',
          600: '#126d3e',
          700: '#125834',
          900: '#123b2b',
        },
        lime: { 100: '#eff8d7', 300: '#d8ef9b', 500: '#b7e65a' },
        teal: { 100: '#d9f5ef', 300: '#70d7c9', 500: '#16b8a6' },
        eco: { background: '#f5faf4', ink: '#18352a', warm: '#fff1c2' },
      },
      boxShadow: {
        glow: '0 16px 45px rgba(34, 73, 48, 0.08)',
        card: '0 10px 30px rgba(34, 73, 48, 0.06)',
      },
    },
  },
  plugins: [],
};
