import { svelte } from "@sveltejs/vite-plugin-svelte";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../..", import.meta.url));
export default {
  plugins: [svelte()],
  resolve: { alias: { "@appulsauce/snap-guides": `${root}src/core/index.ts` } },
  server: { port: 5198, strictPort: true, fs: { allow: [root] } },
};
