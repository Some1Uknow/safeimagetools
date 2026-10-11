import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    ignores: [
      ".astro/**",
      "dist/**",
      "test-results/**",
      "playwright-report/**",
      "node_modules/**",
      "public/**",
      "videos/**",
    ],
  },
  ...tseslint.configs.recommended,
);
