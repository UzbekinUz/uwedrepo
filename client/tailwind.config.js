/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: { sans: ['"Inter Variable"', 'Inter', 'system-ui', 'sans-serif'] },
      colors: {
        // Dizayn tamoyillari: oq fon, to'q ko'k asosiy rang, bitta yashil aksent (faqat "bo'sh" va "tasdiqlandi")
        navy: { DEFAULT: '#12355B', 50: '#EEF3F9', 100: '#DCE6F2', 600: '#1A4677', 700: '#12355B', 800: '#0D2843' },
        ok: { DEFAULT: '#1E9E5A', 50: '#E8F6EE' },
        danger: { DEFAULT: '#D92D20', 50: '#FDECEA' },
        ink: '#0F172A',
        muted: '#64748B',
        surface: '#F4F6FA',
        line: '#E2E8F0',
      },
    },
  },
  plugins: [],
};
