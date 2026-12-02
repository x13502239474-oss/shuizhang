/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        paper: { DEFAULT: '#F7F4ED', deep: '#F0EBDF', card: '#FFFDF8', sunk: '#EFEADF' },
        ink: { DEFAULT: '#242423', soft: '#46463F', mute: '#86837A', faint: '#B7B2A5' },
        line: { DEFAULT: '#E4DFD2', strong: '#D3CBBA' },
        moss: { DEFAULT: '#3E5C4B', deep: '#2C4437', light: '#5E7C6A', pale: '#E9EFE9' },
        navy: { DEFAULT: '#33465B', deep: '#243346', light: '#5A6E86', pale: '#E8ECF1' },
        clay: { DEFAULT: '#A2593F', pale: '#F6EDE8' },
      },
      fontFamily: {
        serif: ['"Noto Serif SC"', '"Source Han Serif SC"', '"Songti SC"', '"SimSun"', 'serif'],
        sans: [
          '-apple-system',
          'BlinkMacSystemFont',
          '"PingFang SC"',
          '"Hiragino Sans GB"',
          '"Microsoft YaHei"',
          'system-ui',
          'sans-serif',
        ],
      },
      boxShadow: {
        soft: '0 1px 2px rgba(36,36,35,0.04), 0 10px 30px -16px rgba(36,36,35,0.18)',
        lift: '0 2px 6px rgba(36,36,35,0.06), 0 18px 40px -20px rgba(36,36,35,0.28)',
      },
      borderRadius: { xl2: '1.25rem' },
      letterSpacing: { wide2: '0.18em' },
    },
  },
  plugins: [],
}
