/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#1f1a14',
        slate: '#4d4a44',
        sand: '#f7f1ea',
        dune: '#e6dccf',
        sage: '#2f6f6d',
        pine: '#1f4f4c',
        amber: '#f2b866',
        coral: '#ee8c65',
        lagoon: '#b7d9d1',
      },
      fontFamily: {
        display: ['"Playfair Display"', '"Space Grotesk"', 'serif'],
        body: ['"Spline Sans"', 'sans-serif'],
      },
      boxShadow: {
        soft: '0 20px 40px -30px rgba(47, 37, 24, 0.45)',
        float: '0 14px 40px -20px rgba(47, 37, 24, 0.4)',
      },
      keyframes: {
        fadeUp: {
          '0%': { opacity: 0, transform: 'translateY(14px)' },
          '100%': { opacity: 1, transform: 'translateY(0)' },
        },
        floatSlow: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-10px)' },
        },
        shimmer: {
          '0%': { backgroundPosition: '0% 50%' },
          '100%': { backgroundPosition: '200% 50%' },
        },
      },
      animation: {
        'fade-up': 'fadeUp 600ms ease-out both',
        'float-slow': 'floatSlow 14s ease-in-out infinite',
        shimmer: 'shimmer 6s ease-in-out infinite',
      },
      backgroundImage: {
        glow: 'radial-gradient(circle at top, rgba(238, 140, 101, 0.25), transparent 65%)',
      },
    },
  },
  plugins: [],
}
