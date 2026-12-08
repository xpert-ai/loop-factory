import { build } from "esbuild";
import { execFileSync } from "node:child_process";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { resolve, dirname } from "node:path";
import { createRequire } from "node:module";

const root = fileURLToPath(new URL("..", import.meta.url));
const require = createRequire(import.meta.url);
const output = resolve(root, "dist/remote-components/accounts");
await mkdir(output, { recursive: true });
const previous = process.argv.includes("--check")
  ? await Promise.all(
      ["app.js", "app.css"].map((file) =>
        readFile(resolve(output, file), "utf8")
      )
    )
  : null;
const result = await build({
  entryPoints: [resolve(root, "remote-components/accounts/src/main.tsx")],
  bundle: true,
  write: false,
  format: "iife",
  platform: "browser",
  target: "es2022",
  minify: true,
  jsx: "automatic",
  alias: {
    "@xpert-ai/plugin-shadcn-ui/theme": resolve(root, "../shadcn-ui/src/theme.ts"),
    "@xpert-ai/plugin-shadcn-ui/i18n": resolve(root, "../shadcn-ui/src/i18n.tsx"),
    "@xpert-ai/plugin-shadcn-ui": resolve(
      root,
      "../shadcn-ui/src/index.ts"
    ),
    react: require.resolve("react"),
    "react-dom/client": require.resolve("react-dom/client"),
    "react-dom": require.resolve("react-dom"),
    "react/jsx-runtime": require.resolve("react/jsx-runtime"),
  },
  define: { "process.env.NODE_ENV": '"production"' },
  legalComments: "inline",
});
await writeFile(resolve(output, "app.js"), result.outputFiles[0].text);
execFileSync(
  process.execPath,
  [
    resolve(
      dirname(require.resolve("@tailwindcss/cli/package.json")),
      "dist/index.mjs"
    ),
    "-i",
    resolve(root, "remote-components/accounts/src/styles.css"),
    "-o",
    resolve(output, "app.css"),
    "--minify",
  ],
  { cwd: root, stdio: "inherit" }
);
if (previous) {
  const next = await Promise.all(
    ["app.js", "app.css"].map((file) => readFile(resolve(output, file), "utf8"))
  );
  if (next.some((value, index) => value !== previous[index]))
    throw new Error(
      "Generated remote assets were stale. Review the build output."
    );
}

await writeFile(resolve(output, "SHADCN-LICENSE"), await readFile(resolve(root, "../shadcn-ui/LICENSE")));

await build({ entryPoints: [resolve(root, 'src/contracts.ts')], outfile: resolve(root, 'dist/contracts.cjs'), bundle: true, platform: 'node', format: 'cjs', target: 'node22', packages: 'external' });
