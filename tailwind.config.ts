import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{js,ts,jsx,tsx,mdx}", "./components/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: { extend: { colors: { ivory: "#f6f0e5", maroon: "#641f2b", gold: "#b39255", sage: "#65745c" } } },
  plugins: [],
};

export default config;
