import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // AutomationSEO reference palette (Dribbble landing + dashboard shot)
        primary: "#7C3AED",
        primaryLight: "#8B5CF6",
        primaryDark: "#6D28D9",
        primarySoft: "#EDE9FE",
        primaryPale: "#F5F3FF",
        sidebar: "#1E1033",
        sidebarHover: "#2A1847",
        sidebarActive: "#7C3AED",
        page: "#F7F5FA",
        ink: "#17112B",
        muted: "#6E6A80",
        line: "#EDEAF3",
        card: "#FFFFFF",
        green: "#16A34A",
        greenSoft: "#DCFCE7",
        greenRing: "#22C55E",
        amber: "#D97706",
        amberSoft: "#FEF3C7",
        red: "#DC2626",
        redSoft: "#FEE2E2",
        sky: "#2563EB",
        skySoft: "#DBEAFE",
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "-apple-system", "Segoe UI", "sans-serif"],
        display: ["Inter", "system-ui", "sans-serif"],
        mono: ["ui-monospace", "SF Mono", "Menlo", "Consolas", "monospace"],
      },
      boxShadow: {
        card: "0 1px 3px rgba(23,17,43,0.06), 0 8px 24px rgba(23,17,43,0.05)",
        pop: "0 12px 40px rgba(23,17,43,0.16)",
      },
    },
  },
  plugins: [],
};
export default config;
