import type { Config } from 'tailwindcss'

const config: Config = {
  content: [
    './app/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        forest: {
          50: '#f4f7f4',
          100: '#e6ede6',
          200: '#cbdacb',
          300: '#a6bea6',
          400: '#7b9c7c',
          500: '#5b7f5d',
          600: '#46664a',
          700: '#38503c',
          800: '#22331f',
          900: '#17261a',
          950: '#0c1710',
        },
        gold: {
          50: '#fbf7ec',
          100: '#f5ecd3',
          200: '#ecd9a6',
          300: '#e0c274', // light brass — for text on dark backgrounds
          400: '#cfa84c',
          500: '#b8871f', // primary accent (matches --gold)
          600: '#9a6f14', // hover / text on light backgrounds (AA)
          700: '#7d5a10',
          800: '#614509',
          900: '#4a3407',
        },
        cream: '#faf9f4',
      },
      fontFamily: {
        display: ['var(--font-playfair)'],
        body: ['var(--font-lato)'],
      },
    },
  },
  plugins: [],
}
export default config
