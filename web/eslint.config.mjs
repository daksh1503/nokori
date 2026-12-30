import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier/flat";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  prettier,
  {
    // Security: no dynamic code execution, raw HTML or javascript: URLs.
    rules: {
      "no-eval": "error",
      "no-implied-eval": "error",
      "no-new-func": "error",
      "no-script-url": "error",
      "react/no-danger": "error",
      "react/jsx-no-script-url": "error",
      "react/jsx-no-target-blank": "error",
    },
  },
  {
    // SPEC §14: browser storage only through lib/storage.ts (allowlisted UI
    // preferences), and no JavaScript access to cookies.
    rules: {
      "no-restricted-globals": [
        "error",
        ...["localStorage", "sessionStorage", "indexedDB"].map((name) => ({
          name,
          message: "Use lib/storage.ts: browser storage may only hold allowlisted UI preferences.",
        })),
      ],
      "no-restricted-properties": [
        "error",
        ...["window", "globalThis", "self"].flatMap((object) =>
          ["localStorage", "sessionStorage", "indexedDB"].map((property) => ({
            object,
            property,
            message:
              "Use lib/storage.ts: browser storage may only hold allowlisted UI preferences.",
          })),
        ),
        {
          object: "document",
          property: "cookie",
          message: "The session cookie is httpOnly and set by the API. Don't touch cookies in JS.",
        },
      ],
    },
  },
  {
    files: ["lib/storage.ts"],
    rules: { "no-restricted-globals": "off", "no-restricted-properties": "off" },
  },
  {
    // Hard rule: no hard-coded user-facing strings. All UI text comes from
    // messages/en.json via next-intl.
    files: ["app/**/*.tsx", "components/**/*.tsx"],
    rules: {
      "react/jsx-no-literals": ["error", { noStrings: false, ignoreProps: true }],
    },
  },
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "coverage/**",
    "playwright-report/**",
    "test-results/**",
    "next-env.d.ts",
    "public/demo/wasm_exec.js", // part of Go
  ]),
]);

export default eslintConfig;
