/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        'ns-bg': '#0A0E1A',
        'ns-surface': '#111827',
        'ns-card': '#1A2235',
        'ns-card-elevated': '#1F2A40',
        'ns-teal': '#00BFA5',
        'ns-teal-light': '#5DF2D6',
        'ns-teal-dark': '#008E76',
        'ns-purple': '#7C4DFF',
        'ns-purple-light': '#B47CFF',
        'ns-blue': '#0D9CFF',
        'ns-blue-light': '#5BC8FF',
        'ns-success': '#00E676',
        'ns-warning': '#FFAB00',
        'ns-error': '#FF5252',
        'ns-critical': '#FF1744',
      },
      fontFamily: {
        sans: ['Plus Jakarta Sans', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace'],
      },
    },
  },
  plugins: [],
}
