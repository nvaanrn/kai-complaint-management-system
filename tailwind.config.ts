import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/lib/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        kai: {
          navy: "#262262",
          "navy-hover": "#1a1f4d",
          "navy-soft": "#eef1f8",
          sidebar: "#14183d",
          "sidebar-hover": "#1e2454",
          "sidebar-border": "#282e66",
          orange: "#f15a22",
          accent: "#c2410c",
          ink: "#0f172a",
          muted: "#475569",
          subtle: "#64748b",
          surface: "#f8fafc",
          border: "#cbd5e1",
        },
        status: {
          new: {
            bg: "#fffbeb",
            text: "#92400e",
            border: "#fde68a",
            dot: "#d97706",
          },
          progress: {
            bg: "#f0f9ff",
            text: "#075985",
            border: "#bae6fd",
            dot: "#0284c7",
          },
          verify: {
            bg: "#faf5ff",
            text: "#581c87",
            border: "#e9d5ff",
            dot: "#9333ea",
          },
          verified: {
            bg: "#ecfdf5",
            text: "#065f46",
            border: "#a7f3d0",
            dot: "#059669",
          },
          overdue: {
            bg: "#fff1f2",
            text: "#9f1239",
            border: "#fecdd3",
            dot: "#e11d48",
          },
        },
      },
      fontSize: {
        "ui-xs": ["0.75rem", { lineHeight: "1.125rem" }],
        "ui-sm": ["0.875rem", { lineHeight: "1.25rem" }],
        "ui-base": ["0.9375rem", { lineHeight: "1.375rem" }],
        "ui-title": ["1.125rem", { lineHeight: "1.625rem" }],
      },
      boxShadow: {
        card: "0 1px 2px 0 rgb(15 23 42 / 0.05)",
        modal: "0 20px 25px -5px rgb(15 23 42 / 0.14), 0 8px 10px -6px rgb(15 23 42 / 0.08)",
      },
    },
  },
  plugins: [],
};
export default config;
