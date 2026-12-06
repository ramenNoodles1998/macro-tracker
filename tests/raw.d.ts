/**
 * Vite serves `?raw` imports as the file's text. Declared locally because
 * tsconfig's `types` array excludes `vite/client`, and adding it (or @types/node)
 * would mean a new dependency just to read two files in a test.
 */
declare module "*?raw" {
  const content: string;
  export default content;
}
