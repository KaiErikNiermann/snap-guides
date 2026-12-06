import { svelte } from "@sveltejs/vite-plugin-svelte";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../..", import.meta.url));
// No hot reload and no file watching: an edit to the repository while a fuzz
// run is going would swap modules under it, reset the board's state and read
// as a violation (seen 2026-12-06: a mid-run edit of src/core reset every node).
export default {
  plugins: [svelte()],
  resolve: { alias: { "@appulsauce/snap-guides": `${root}src/core/index.ts` } },
  server: { port: 5198, strictPort: true, fs: { allow: [root] }, hmr: false, watch: null },
};
