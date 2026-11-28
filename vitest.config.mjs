import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { transformWithOxc } from "vite";

// src/icons.js holds JSX in a .js file (tsup treats .js as jsx too), so
// compile it as JSX here as well.
const jsxInJs = {
  name: "jsx-in-js",
  enforce: "pre",
  transform(code, id) {
    if (!/\/src\/icons\.js$/.test(id)) return null;
    return transformWithOxc(code, id, { lang: "jsx", jsx: { runtime: "automatic" } });
  },
};

export default defineConfig({
  plugins: [jsxInJs, react()],
  resolve: {
    // react, react-dom and @react-spring/web are peer dependencies, so a
    // consumer's copy can end up alongside the one installed here. Two React
    // instances make every hook return null, so force a single copy.
    dedupe: ["react", "react-dom", "@react-spring/web", "@floating-ui/react"],
  },
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.{js,jsx}"],
    css: false,
  },
});
