import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";

import { xArchiveSummaryInput } from "./xArchive.ts";

// Exercise the actual summary expressions without invoking AI or opening the DB.
const dist = "/app/apps/workers/dist/";
const chunks = "/app/apps/web/.next/server/chunks/";
const url = "https://x.com/example/status/123";
const note = `Imported from @reader's X likes on 2026-01-02.
Author: @example
Source: ${url}
Post published (UTC): 2026-01-01

Benchmarking OCR tools`;
const row = { type: "link", link: { url, description: "Log in" }, note };
const AsyncFunction = (async () => {}).constructor;
for (const [pattern, start, end, result, selection] of [
  [dist + "inferenceWorker*.js", "const archivedPost =", "if (!textToSummarize)", "textToSummarize", "userId: true, note: true"],
  [dist + "trpc*.js", "const archivedPost =", "if (!bookmarkDetails)", "bookmarkDetails", "type: true, note: true"],
  [chunks + "*.js", "let archivedPost=", ";if(!n)throw", "n", "type:!0,note:!0"],
  [chunks + "ssr/*.js", "let archivedPost=", ";if(!f)throw", "f", "type:!0,note:!0"],
]) {
  const files = globSync(pattern).filter((file) =>
    readFileSync(file, "utf8").includes(xArchiveSummaryInput.toString()),
  );
  assert.equal(files.length, 1, "Missing or ambiguous X summary fix in " + pattern);
  const source = readFileSync(files[0], "utf8");
  const a = source.indexOf(start);
  const b = source.indexOf(end, a);
  assert.ok(a >= 0 && b > a && source.slice(0, a).includes(selection), files[0]);
  const run = new AsyncFunction("bookmarkData", "bookmark", "s", "d",
    source.slice(a, b) + ";return " + result);
  assert.equal(await run(row, row, row, row), "Author: @example\nContent: Benchmarking OCR tools");
  console.log("X summary verified", files[0]);
}
