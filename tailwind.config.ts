import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        canvas: '#FFFDF7',
        borderDark: '#000000',
        arcade: {
          orange: '#FF4D00',
          cyan: '#00C2FF',
          yellow: '#FFD600',
          green: '#00E676',
          pink: '#FF1493',
          purple: '#9D00FF',
          aqua: '#00F5D4',
          amber: '#FF9100',
        },
      },
      fontFamily: {
        display: ['var(--font-space-grotesk)', 'sans-serif'],
        mono: ['var(--font-jetbrains-mono)', 'monospace'],
      },
      boxShadow: {
        'brutal-sm': '2px 2px 0px #000000',
        'brutal': '4px 4px 0px #000000',
        'brutal-md': '6px 6px 0px #000000',
        'brutal-lg': '8px 8px 0px #000000',
        'brutal-active': '1px 1px 0px #000000',
      },
    },
  },
  plugins: [],
};

export default config;
