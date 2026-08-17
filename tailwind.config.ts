import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/app/**/*.{ts,tsx}",
    "./src/components/**/*.{ts,tsx}"
  ],
  theme: {
    extend: {
      colors: {
        ink: {
          950: "#0A0F1E",
          900: "#0F1526",
          800: "#161D33"
        },
        brand: {
          50: "#EEFBF4",
          100: "#D6F5E3",
          200: "#AEEBC9",
          300: "#7CDBA9",
          400: "#45C384",
          500: "#1FA867",
          600: "#158752",
          700: "#136B44",
          800: "#125538",
          900: "#0F452F"
        },
        sand: {
          50: "#FBF9F5",
          100: "#F3EEE3"
        }
      },
      fontFamily: {
        sans: ["ui-sans-serif", "system-ui", "-apple-system", "Segoe UI", "Roboto", "sans-serif"]
      },
      boxShadow: {
        card: "0 1px 2px rgba(15, 23, 42, 0.06), 0 1px 1px rgba(15,23,42,0.04)"
      },
      borderRadius: {
        xl2: "1rem"
      }
    }
  },
  plugins: []
};

export default config;
