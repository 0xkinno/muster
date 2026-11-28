/** Muster's own palette (DESIGN.md). Light theme first: ash paper and lilac glow. */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        paper: "#F6F4EF", "paper-deep": "#ECE8E0",
        lilac: { 100: "#F1ECFC", 200: "#E2D8F8", 300: "#C9B8F2" },
        iris: "#5B3FD6", ink: "#17141F", slate: "#4C475C",
        verdigris: "#1E7564", seal: "#B8382A", brass: "#A9802F",
      },
      fontFamily: {
        display: ['"Fraunces Variable"', "Georgia", "serif"],
        ui: ['"Geist Variable"', "system-ui", "sans-serif"],
        mono: ['"JetBrains Mono"', "ui-monospace", "monospace"],
      },
      boxShadow: { glow: "0 0 0 1px rgba(91,63,214,.35), 0 8px 30px rgba(91,63,214,.18)", card: "0 10px 40px -12px rgba(91,63,214,.22)" },
      letterSpacing: { caps: "0.14em" },
    },
  },
  plugins: [],
};
