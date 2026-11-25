import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    ignores: [
      ".astro/**",
      ".vercel/**",
      ".secrets/**",
      ".vercel/**",
      ".secrets/**",
      "dist/**",
      "test-results/**",
      "playwright-report/**",
      "node_modules/**",
      "lib/vendor/**",
      "public/**",
      "reports/**",
      "geo-visibility/**",
      "videos/**",
    ],
  },
  ...tseslint.configs.recommended,
);
