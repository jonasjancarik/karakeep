import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";

import { xArchiveSummaryInput, xListDescription } from "./xArchive.ts";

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
  [
    dist + "inferenceWorker*.js",
    "const archivedPost =",
    "if (!textToSummarize)",
    "textToSummarize",
    "userId: true, note: true",
  ],
  [
    dist + "trpc*.js",
    "const archivedPost =",
    "if (!bookmarkDetails)",
    "bookmarkDetails",
    "type: true, note: true",
  ],
  [
    chunks + "*.js",
    "let archivedPost=",
    ";if(!n)throw",
    "n",
    "type:!0,note:!0",
  ],
  [
    chunks + "ssr/*.js",
    "let archivedPost=",
    ";if(!f)throw",
    "f",
    "type:!0,note:!0",
  ],
]) {
  const files = globSync(pattern).filter((file) => {
    const source = readFileSync(file, "utf8");
    return (
      source.includes(start) && source.includes(xArchiveSummaryInput.toString())
    );
  });
  assert.equal(
    files.length,
    1,
    "Missing or ambiguous X summary fix in " + pattern,
  );
  const source = readFileSync(files[0], "utf8");
  const a = source.indexOf(start);
  const b = source.indexOf(end, a);
  assert.ok(
    a >= 0 && b > a && source.slice(0, a).includes(selection),
    files[0],
  );
  const run = new AsyncFunction(
    "bookmarkData",
    "bookmark",
    "s",
    "d",
    source.slice(a, b) + ";return " + result,
  );
  assert.equal(
    await run(row, row, row, row),
    "Author: @example\nContent: Benchmarking OCR tools",
  );
  console.log("X summary verified", files[0]);
}

import { createXPreview } from "./xPreview.ts";
import { basename } from "node:path";

for (const pattern of [
  "/app/apps/web/.next/static/chunks/x-preview-*.js",
  chunks + "ssr/*.js",
]) {
  const files = globSync(pattern).filter((file) =>
    readFileSync(file, "utf8").includes("const ArchiveXPost="),
  );
  assert.equal(files.length, 1, "Missing X preview in " + pattern);
  const source = readFileSync(files[0], "utf8");
  assert.ok(
    source.includes(createXPreview.toString()),
    "Missing X media widget",
  );
  assert.ok(source.includes(xArchiveSummaryInput.toString()));
  assert.match(
    source,
    /\.jsx\)\(ArchiveXPost,\{id:\w+,url:\w+\.content\.url,note:\w+\.note\}/,
  );
  if (pattern.includes("static/")) {
    const manifests = globSync(
      "/app/apps/web/.next/server/app/**/*client-reference-manifest.js",
    );
    assert.equal(
      manifests.filter((p) =>
        readFileSync(p, "utf8").includes(basename(files[0])),
      ).length,
      2,
    );
  }
  console.log("X preview verified", files[0]);
}

// Exercise the offline render without network access or a browser.
const Preview = createXPreview(
  {
    createElement: (tag, props, ...children) => ({ tag, props, children }),
    useRef: () => ({ current: null }),
    useState: (initial) => [initial ?? null, () => {}],
    useEffect: () => {},
  },
  xArchiveSummaryInput,
);
const offline = (text) =>
  JSON.stringify(Preview({ url, note: text, id: "123" }));
assert.match(offline(note), /Archived copy/);
assert.match(offline(note), /Benchmarking OCR tools/);
assert.doesNotMatch(offline("private note"), /private note/);
assert.ok(createXPreview.toString().includes("https://publish.x.com/oembed"));
assert.match(offline(note), /"tag":"iframe"/);
assert.ok(
  createXPreview
    .toString()
    .includes("https://platform.twitter.com/embed/Tweet.html"),
);
console.log("X widget and preview fallback verified");

for (const [pattern, row] of [
  ["/app/apps/web/.next/static/chunks/x-list-*.js", "e"],
  [chunks + "ssr/*.js", "a"],
]) {
  const files = globSync(pattern).filter((file) =>
    readFileSync(file, "utf8").includes("/*x-list-description*/"),
  );
  assert.equal(files.length, 1, "Missing X list descriptions");
  const code = readFileSync(files[0], "utf8")
    .split("/*x-list-description*/")[1]
    .split("/*end-x-list*/")[0];
  assert.ok(code.includes(xListDescription.toString()));
  assert.ok(code.includes(xArchiveSummaryInput.toString()));
  const render = new Function(row, "return " + code);
  const content = { url, description: "Login prompt" };
  assert.equal(render({ note, content }), "Benchmarking OCR tools");
  assert.equal(render({ note, content: { url } }), "Benchmarking OCR tools");
  assert.equal(render({ note: "Private", content }), "Login prompt");
  if (pattern.includes("static/")) {
    const manifests = globSync(
      "/app/apps/web/.next/server/app/**/*client-reference-manifest.js",
    );
    assert.equal(
      manifests.filter((p) =>
        readFileSync(p, "utf8").includes(basename(files[0])),
      ).length,
      7,
    );
  }
  console.log("X list descriptions verified", files[0]);
}

import { xThumbnail } from "./xArchive.ts";
import { resolveXThumbnail } from "./xThumbnail.ts";

const worker = globSync(dist + "crawlerWorker-*.js").filter((file) =>
  readFileSync(file, "utf8").includes(resolveXThumbnail.toString()),
);
assert.equal(worker.length, 1, "Missing X thumbnail worker");
const crawler = readFileSync(worker[0], "utf8");
assert.ok(
  crawler.includes(")(ctx.url, meta.image, getGlobalBrowser(), abortSignal)"),
);
assert.ok(crawler.includes("downloadAndStoreBanner(ctx, meta.image)"));
assert.ok(
  crawler.indexOf(resolveXThumbnail.toString()) <
    crawler.indexOf("downloadAndStoreBanner(ctx, meta.image)"),
);
const generic = "https://abs.twimg.com/x-web/assets/og/default-og.example.jpg";
assert.equal(await resolveXThumbnail(url, generic), null);
const media = "https://pbs.twimg.com/media/example.jpg";
assert.equal(await resolveXThumbnail(url, media), media);
const manifests = globSync(
  "/app/apps/web/.next/server/app/**/*client-reference-manifest.js",
);
for (const [prefix, row, count] of [
  ["thumbs", "t", 37],
  ["public-thumbs", "e", 1],
  ["server-thumbs", "a", 0],
  ["asset-thumbs", "a", 0],
]) {
  const pattern = count
    ? "/app/apps/web/.next/static/chunks/x-" + prefix + "-*.js"
    : chunks + "ssr/*.js";
  const marker = "/*x-" + prefix + "*/";
  const files = globSync(pattern).filter((file) =>
    readFileSync(file, "utf8").includes(marker),
  );
  assert.equal(files.length, 1, "Missing X thumbnail selector " + prefix);
  const code = readFileSync(files[0], "utf8")
    .split(marker)[1]
    .split("/*end-thumbnail*/")[0];
  assert.ok(code.includes(xThumbnail.toString()));
  const pick = new Function(row, "return " + code);
  const link = { url, screenshotAssetId: "login" };
  assert.match(pick(link).url, /^data:image\/svg/);
  assert.match(
    pick({ ...link, imageAssetId: "generic", imageUrl: generic }).url,
    /^data:image\/svg/,
  );
  assert.equal(pick({ ...link, imageUrl: media }).url, media);
  assert.equal(pick({ ...link, imageAssetId: "cache" }).assetId, "cache");
  assert.equal(pick({ ...link, url: "https://example.org" }).assetId, "login");
  if (count)
    assert.equal(
      manifests.filter((p) =>
        readFileSync(p, "utf8").includes(basename(files[0])),
      ).length,
      count,
    );
  console.log("X thumbnail verified", files[0]);
}
