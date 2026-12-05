import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        canvas: "#F7F6F2",
        surface: "#FFFFFF",
        ink: "#14191F",
        muted: "#59626D",
        line: "#E6E3DC",
        accent: {
          DEFAULT: "#0F766E",
          light: "#CCFBF1",
          dark: "#115E59",
        },
        warm: {
          DEFAULT: "#B45309",
          light: "#FEF3C7",
        },
      },
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "monospace"],
      },
      boxShadow: {
        card: "0 1px 2px rgba(20, 25, 31, 0.04), 0 4px 12px rgba(20, 25, 31, 0.03)",
      },
    },
  },
  plugins: [],
};

export default config;
