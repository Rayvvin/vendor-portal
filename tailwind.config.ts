import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],
  content: ["./index.html", "./src/**/*.{js,jsx,ts,tsx,html}"],
  theme: {
    extend: {
      colors: {
        canvas: "hsl(var(--canvas) / <alpha-value>)",
        ink: "hsl(var(--ink) / <alpha-value>)",
        surface: {
          DEFAULT: "hsl(var(--surface) / <alpha-value>)",
          raised: "hsl(var(--surface-raised) / <alpha-value>)",
          subtle: "hsl(var(--surface-subtle) / <alpha-value>)",
        },
        line: {
          DEFAULT: "hsl(var(--line) / <alpha-value>)",
          strong: "hsl(var(--line-strong) / <alpha-value>)",
        },
        muted: {
          DEFAULT: "hsl(var(--muted) / <alpha-value>)",
          ink: "hsl(var(--muted-ink) / <alpha-value>)",
        },
        brand: {
          DEFAULT: "hsl(var(--brand) / <alpha-value>)",
          ink: "hsl(var(--brand-ink) / <alpha-value>)",
          pine: "#09322C",
          teal: "#2C7865",
          sage: "#1E6B5A",
          mint: "#E7F4EF",
          saffron: "#D96B27",
          cream: "#F8F9F7",
        },
        danger: {
          DEFAULT: "hsl(var(--danger) / <alpha-value>)",
          ink: "hsl(var(--danger-ink) / <alpha-value>)",
        },
      },
      fontFamily: {
        display: ['"Bricolage Grotesque"', "system-ui", "sans-serif"],
        sans: ['"DM Sans"', "system-ui", "-apple-system", "sans-serif"],
        mono: ['"IBM Plex Mono"', "ui-monospace", "SFMono-Regular", "monospace"],
      },
      boxShadow: {
        hairline: "0 1px 2px rgba(9, 50, 44, 0.04)",
        sheet: "0 16px 40px -12px rgba(9, 50, 44, 0.16)",
      },
    },
  },
  plugins: [],
};

export default config;
