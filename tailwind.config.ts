import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "rgb(var(--color-ink) / <alpha-value>)",
        canvas: "rgb(var(--color-canvas) / <alpha-value>)",
        frame: "rgb(var(--color-frame) / <alpha-value>)",
        tray: "rgb(var(--color-tray) / <alpha-value>)",
        line: "rgb(var(--color-line) / <alpha-value>)",
        muted: "rgb(var(--color-muted) / <alpha-value>)",
        forest: { DEFAULT: "#24527a", deep: "#13293d", soft: "#356a99" },
        mint: "#7db3db",
        sand: "#e6d6a3",
        mist: "#bfcbd1",
        lilac: "#b1add8",
      },
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
        display: ["var(--font-display)", "system-ui", "sans-serif"],
        serif: ["var(--font-serif)", "Georgia", "serif"],
        bricolage: ["var(--font-bricolage)", "system-ui", "sans-serif"],
        literata: ["var(--font-literata)", "Georgia", "serif"],
      },
      boxShadow: {
        card: "var(--shadow-card)",
        pill: "var(--shadow-pill)",
      },
    },
  },
  plugins: [],
};

export default config;
