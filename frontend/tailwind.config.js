export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: { ink: '#10222B', paper: '#F5F8F7', teal: { DEFAULT: '#0F766E', dark: '#0B5551', soft: '#D9EEEB' }, saffron: '#E59E2C', alert: '#B3261E', line: '#D5E0DD' },
      fontFamily: { sans: ['"Atkinson Hyperlegible"', '"Noto Sans"', 'system-ui', 'sans-serif'] }
    }
  },
  plugins: []
};
