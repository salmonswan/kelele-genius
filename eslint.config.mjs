import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Agent scratch directories. Both hold throwaway checkouts of this same
    // repository, so without these two lines `npm run lint` reports every
    // problem in every copy: it measured 313502 problems, of which 3004 were
    // from .claude alone, which made the command useless rather than noisy.
    ".claude/**",
    ".superpowers/**",
  ]),
]);

export default eslintConfig;
