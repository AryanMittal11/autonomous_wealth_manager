import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        bg: "#090d16",
        surface: "#111827",
        surfaceMuted: "#1a2333",
        border: "#233047",
        accent: "#3b82f6",
        emerald: { 450: "#10b981" },
      },
    },
  },
  plugins: [],
};

export default config;
