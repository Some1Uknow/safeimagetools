import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    ignores: [
      ".astro/**",
      ".secrets/**",
      ".secrets/**",
      "dist/**",
      "test-results/**",
      "playwright-report/**",
      "node_modules/**",
      "tmp/**",
      "lib/vendor/**",
      "public/**",
      "reports/**",
      "geo-visibility/**",
      "videos/**",
    ],
  },
  ...tseslint.configs.recommended,
);
