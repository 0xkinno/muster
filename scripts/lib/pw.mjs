// Loads Playwright from the project, or from the globally installed copy that ships with the browsers.
import { createRequire } from "node:module";
export function loadPlaywright() {
  for (const base of [import.meta.url, "file:///opt/node22/lib/node_modules/"]) {
    try { return createRequire(base)("playwright"); } catch {}
  }
  throw new Error("playwright not found");
}
export function loadAxe() {
  for (const base of [import.meta.url, "file:///opt/node22/lib/node_modules/"]) {
    try { return createRequire(base)("axe-core"); } catch {}
  }
  return null;
}
