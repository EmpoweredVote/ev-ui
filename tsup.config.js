/** @type {import('tsup').Options} */
export default {
  // dev-sign-in is its own file so an app can import it behind a dev check and
  // a production build never contains it (security audit F6-04).
  entry: { index: "src/index.js", session: "src/session.js", "dev-sign-in": "src/dev/DevSignIn.jsx", bobit: "src/bobit/index.js" },
  format: ["esm", "cjs"],
  dts: false,
  splitting: false,
  sourcemap: true,
  clean: true,
  external: ["react", "react-dom", "@react-spring/web"],
  target: "es2019",

  jsx: "transform",
  esbuildOptions(options) {
    options.loader = {
      ".jsx": "jsx",
      ".js": "jsx", // if any JSX slips into .js, handle it
      ...(options.loader || {}),
    };
    options.jsxFactory = "React.createElement";
    options.jsxFragment = "React.Fragment";
  },
};
