import type { Config } from 'tailwindcss';
export default {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: { extend: { colors: { brand: { 50: '#eef7f1', 100: '#d6ecdd', 600: '#0b6b3a', 700: '#08552e', 900: '#05341c' } } } },
  plugins: [],
} satisfies Config;
