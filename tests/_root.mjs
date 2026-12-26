// Repo-root helper for tests (CI class A, run 51991103792).
//
// Some suites imported the product via hardcoded absolute URLs like
// pathToFileURL('E:/pc-manager/src/...'), which only resolve on one machine
// (ERR_MODULE_NOT_FOUND anywhere else). This module derives the repo root from
// its own location, so tests run from any checkout path. Import srcUrl and
// pass it a repo-relative path with forward slashes:
//
//   import { srcUrl } from './_root.mjs';
//   const routes = await import(srcUrl('src/cloud/routes.mjs').href);
//
// srcUrl returns the same URL object pathToFileURL returns, so existing
// ".href" call sites keep working unchanged.
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function srcUrl(repoRelPath) {
  return pathToFileURL(path.join(REPO_ROOT, ...String(repoRelPath).split('/')));
}
