import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        // Official Diskominfotik Riau / PETUAH brand tokens
        petuah: {
          navy: "#1F2A6B",
          blue: "#154B96",
          blueHover: "#103C7A",
          cyan: "#1A96D6",
          bg: "#F4F7FB",
          surface: "#FFFFFF",
          tint: "#EBF3FC",
          head: "#EEF4FA",
          border: "#C8DCEF",
          inputBorder: "#CFDCEB",
          ink: "#16213E",
          muted: "#5B6B82",
          ramp1: "#DCEEFB",
          ramp2: "#9FD0F0",
          ramp3: "#4DA9E0",
          ramp4: "#154B96",
          ramp5: "#1F2A6B",
        },
        // Compatibility aliases mapped to Diskominfotik PETUAH tokens
        dash: {
          bg: "#F4F7FB",
          surface: "#FFFFFF",
          blue: "#154B96",
          blueHover: "#103C7A",
          blueTint: "#EBF3FC",
          ink: "#16213E",
          muted: "#5B6B82",
          tablehead: "#EEF4FA",
          border: "#C8DCEF",
          inputBorder: "#CFDCEB",
          green: "#0E9F6E",
          amber: "#D97706",
          red: "#DC2626",
          lavenderBg: "#EBF3FC",
          lavenderIcon: "#1F2A6B",
          amberBg: "#FEF3C7",
          amberIcon: "#D97706",
          mintBg: "#E1F5EE",
          mintIcon: "#0E9F6E",
          coralBg: "#FEE2E2",
          coralIcon: "#DC2626",
        },
        civic: {
          50: "#EBF3FC",
          100: "#DCEEFB",
          500: "#1A96D6",
          600: "#154B96",
          700: "#154B96",
          800: "#103C7A",
          900: "#1F2A6B",
        },
        amberwarn: {
          50: "#FEF3C7",
          500: "#D97706",
          600: "#B45309",
        },
      },
      boxShadow: {
        dash: "0px 8px 30px 0px rgba(31, 42, 107, 0.06)",
        "dash-sm": "0px 2px 10px 0px rgba(31, 42, 107, 0.05)",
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
