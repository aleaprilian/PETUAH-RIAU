import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        // DashStack Light Style 1 brand & neutral tokens
        dash: {
          bg: "#F5F6FA",
          surface: "#FFFFFF",
          blue: "#4880FF",
          blueHover: "#376BF0",
          blueTint: "#EDF2FF",
          ink: "#202224",
          muted: "#606060",
          tablehead: "#F1F4F9",
          border: "#E0E0E0",
          inputBorder: "#D5D5D5",
          green: "#00B69B",
          amber: "#FCBE2D",
          red: "#FD5454",
          lavenderBg: "#E5E4FF",
          lavenderIcon: "#8280FF",
          amberBg: "#FFF3D6",
          amberIcon: "#FEC53D",
          mintBg: "#D9F7E8",
          mintIcon: "#4AD991",
          coralBg: "#FFEDE8",
          coralIcon: "#FF9066",
        },
        // Keep civic alias mapped to DashStack blue for backwards compatibility
        civic: {
          50: "#EDF2FF",
          100: "#DBE5FF",
          500: "#4880FF",
          600: "#3B73F5",
          700: "#4880FF",
          800: "#3160D8",
          900: "#2447A6",
        },
        amberwarn: {
          50: "#FFF8E6",
          500: "#FCBE2D",
          600: "#D99A00",
        },
      },
      boxShadow: {
        dash: "6px 6px 54px 0px rgba(0, 0, 0, 0.05)",
        "dash-sm": "0px 2px 12px 0px rgba(0, 0, 0, 0.04)",
      },
      fontFamily: {
        sans: ["var(--font-nunito)", "system-ui", "sans-serif"],
        mono: ["var(--font-jetbrains)", "ui-monospace", "monospace"],
      },
    },
  },
  plugins: [],
};

export default config;
