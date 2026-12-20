/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  safelist: ['icon-blue', 'icon-cyan', 'icon-violet', 'icon-amber', 'badge-green', 'badge-orange', 'badge-red', 'badge-blue', 'badge-purple', 'badge-slate', 'btn-primary', 'btn-secondary', 'btn-ghost', 'btn-danger', 'btn-sm'],
  theme: {
    extend: {
      colors: {
        navy: { 950: '#0d291f', 900: '#12372A' },
        brand: { 50: '#f0f6ef', 100: '#dfebdf', 500: '#237641', 600: '#166534', 700: '#12372A', gold: '#D4AF37', wood: '#4A2C20', ivory: '#FAF8F3' }
      },
      fontFamily: { sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'], display: ['Playfair Display', 'Georgia', 'serif'] }
    }
  },
  plugins: []
};
