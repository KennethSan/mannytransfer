import type { Config } from "tailwindcss";
import forms from "@tailwindcss/forms";

const config: Config = {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: "#4F46E5",
          light: "#818CF8",
          dark: "#3730A3"
        },
        accent: "#F59E0B",
        background: "#0B1120",
        surface: "#111C2D"
      },
      fontFamily: {
        sans: ["'Inter var'", "system-ui", "sans-serif"]
      }
    }
  },
  plugins: [forms]
};

export default config;
