import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    ignores: [
      ".astro/**",
      "dist/**",
      "node_modules/**",
      "public/**",
      "videos/**",
    ],
  },
  ...tseslint.configs.recommended,
);
