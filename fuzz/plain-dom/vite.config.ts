import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../..", import.meta.url));
export default {
  resolve: { alias: { "@appulsauce/snap-guides": `${root}src/core/index.ts` } },
  server: { port: 5199, strictPort: true, fs: { allow: [root] } },
};
