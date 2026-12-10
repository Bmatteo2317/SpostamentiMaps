import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        sand: "#f7f6f3",
        ink: {
          DEFAULT: "#111827",
          soft: "#475467",
          mute: "#7a8699",
        },
        brand: {
          50: "#eef8f5",
          100: "#d7ede7",
          200: "#b0dad0",
          300: "#7cc0b2",
          400: "#45a294",
          500: "#1f8878",
          600: "#126c60",
          700: "#10574e",
          800: "#0f4540",
          900: "#0d3a35",
        },
      },
      boxShadow: {
        card: "0 1px 2px rgba(17, 24, 39, 0.04), 0 8px 24px -16px rgba(17, 24, 39, 0.18)",
        lift: "0 2px 4px rgba(17, 24, 39, 0.04), 0 16px 32px -20px rgba(17, 24, 39, 0.28)",
      },
      keyframes: {
        expand: {
          from: { opacity: "0", transform: "translateY(-4px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
      },
      animation: {
        expand: "expand 0.18s ease-out both",
      },
      fontFamily: {
        sans: [
          "ui-sans-serif",
          "system-ui",
          "-apple-system",
          "Segoe UI",
          "Roboto",
          "Helvetica Neue",
          "Arial",
          "sans-serif",
        ],
      },
    },
  },
  plugins: [],
};

export default config;
