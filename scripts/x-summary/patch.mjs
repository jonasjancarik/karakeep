// Adapt upstream release bundles without rebuilding unrelated Karakeep services.
import { execFileSync } from "node:child_process";
import { globSync, readFileSync, writeFileSync } from "node:fs";

import { xArchiveSummaryInput, xListDescription } from "./xArchive.ts";

const extractor = "(" + xArchiveSummaryInput.toString() + ")";

function patch(pattern, marker, changes) {
  const files = globSync(pattern).filter((file) =>
    readFileSync(file, "utf8").includes(marker),
  );
  if (files.length !== 1) throw Error("Unexpected bundles for " + pattern);
  const [file] = files;
  let source = readFileSync(file, "utf8");
  for (const [before, after] of changes) {
    if (source.split(before).length !== 2) {
      throw Error("Review upstream changes in " + file + " near " + before);
    }
    source = source.replace(before, () => after);
  }
  writeFileSync(file, source);
  execFileSync("node", ["--check", file]);
}

const dist = "/app/apps/workers/dist/";
const linkColumns = "\n\t\t},\n\t\twith: {\n\t\t\tlink: { columns: {";
patch(
  dist + "inferenceWorker*.js",
  "const textToSummarize = buildSummarizationInput",
  [
    [
      "userId: true,\n\t\t\ttype: true" + linkColumns,
      "userId: true, note: true,\n\t\t\ttype: true" + linkColumns,
    ],
    [
      "const linkPlainTextContent = bookmarkData.type",
      "const archivedPost = bookmarkData.link && " +
        extractor +
        "(bookmarkData.link.url,bookmarkData.note); const linkPlainTextContent = !archivedPost && bookmarkData.type",
    ],
    [
      "const textToSummarize = buildSummarizationInput",
      "const textToSummarize = archivedPost ?? buildSummarizationInput",
    ],
  ],
);

const withLink = ",\n\t\t\twith: {\n\t\t\t\tlink: { columns: {";
patch(dist + "trpc*.js", "const bookmarkDetails = buildSummarizationInput", [
  [
    "columns: { type: true }" + withLink,
    "columns: { type: true, note: true }" + withLink,
  ],
  [
    "const linkPlainTextContent = bookmark.type",
    "const archivedPost = bookmark.link && " +
      extractor +
      "(bookmark.link.url,bookmark.note); const linkPlainTextContent = !archivedPost && bookmark.type",
  ],
  [
    "const bookmarkDetails = buildSummarizationInput",
    "const bookmarkDetails = archivedPost ?? buildSummarizationInput",
  ],
]);

const chunks = "/app/apps/web/.next/server/chunks/";
const query =
  "columns:{type:!0},with:{link:{columns:{title:!0,description:!0,htmlContent:!0,contentAssetId:!0,publisher:!0,author:!0,url:!0}}";
for (const [dir, row, content, details] of [
  ["", "s", "i", "n"],
  ["ssr/", "d", "e", "f"],
]) {
  patch(chunks + dir + "*.js", "Nothing to summarize for this bookmark", [
    [query, query.replace("type:!0", "type:!0,note:!0")],
    [
      `let ${content}=${row}.type===`,
      `let archivedPost=${row}.link&&${extractor}(${row}.link.url,${row}.note),${content}=!archivedPost&&${row}.type===`,
    ],
    [
      `??"":"",${details}=function(`,
      `??"":"",${details}=archivedPost??function(`,
    ],
  ]);
}

// Replace only the X renderer, leaving other preview modes intact.
import { createHash } from "node:crypto";
import { basename, dirname } from "node:path";
import { renameSync } from "node:fs";
import { createXPreview } from "./xPreview.ts";

const next = "/app/apps/web/.next/";
for (const [dir, react, jsx, tweet, bookmark, id, register] of [
  ["static/chunks/", "a", "r", "rO", "e", "t", "eY"],
  ["server/chunks/ssr/", "d", "c", "cG", "a", "b", "aZ"],
]) {
  const marker = register + '.register({id:"x",name:"X (Twitter)"';
  const pattern = next + dir + "*.js";
  const factory =
    "const ArchiveXPost=(" +
    createXPreview.toString() +
    ")(" +
    react +
    "," +
    extractor +
    ");";
  patch(pattern, marker, [
    ["," + marker, ";" + factory + marker],
    [
      `(0,${jsx}.jsx)(${tweet},{id:${id}})`,
      `(0,${jsx}.jsx)(ArchiveXPost,{id:${id},url:${bookmark}.content.url,note:${bookmark}.note},${id})`,
    ],
  ]);
  if (dir !== "static/chunks/") continue;
  fingerprint(pattern, marker, "x-preview", 2);
}

// The list renderer is shared by the dashboard, lists, search, tags and feeds.
for (const [dir, row] of [
  ["static/chunks/", "e"],
  ["server/chunks/ssr/", "a"],
]) {
  const pattern = next + dir + "*.js";
  const original = row + ".content.description?.trim()";
  const marker = "/*x-list-description*/";
  const replacement =
    marker +
    "(" +
    xListDescription.toString() +
    ")(" +
    extractor +
    "(" +
    row +
    ".content.url," +
    row +
    ".note)," +
    row +
    ".content.description)/*end-x-list*/";
  patch(pattern, original, [[original, replacement]]);
  if (dir === "static/chunks/") fingerprint(pattern, marker, "x-list", 7);
}

function fingerprint(pattern, marker, prefix, expected) {
  // Next serves immutable chunks. Give modified bytes a new URL in both routes.
  const file = globSync(pattern).find((path) =>
    readFileSync(path, "utf8").includes(marker),
  );
  const hash = createHash("sha256")
    .update(readFileSync(file))
    .digest("hex")
    .slice(0, 20);
  const name = prefix + "-" + hash + ".js";
  let references = 0;
  for (const manifest of globSync(
    next + "server/app/**/*client-reference-manifest.js",
  )) {
    const source = readFileSync(manifest, "utf8");
    if (!source.includes(basename(file))) continue;
    writeFileSync(manifest, source.replaceAll(basename(file), name));
    references++;
  }
  if (references !== expected)
    throw Error("Review " + prefix + " chunk references");
  renameSync(file, dirname(file) + "/" + name);
}

import { xThumbnail } from "./xArchive.ts";
import { resolveXThumbnail } from "./xThumbnail.ts";

const beforeImage =
  'const imageUrl = meta.image?.startsWith("data:") ? null : meta.image;';
patch(dist + "crawlerWorker-*.js", beforeImage, [
  [
    beforeImage,
    "if (serverConfig.crawler.downloadBannerImage) meta.image = await (" +
      resolveXThumbnail.toString() +
      ")(ctx.url, meta.image, getGlobalBrowser(), abortSignal);\n\t\t" +
      beforeImage,
  ],
]);

// Both private and public lists import shared thumbnail helpers.
for (const [dir, row, prefix, count] of [
  ["static/chunks/", "t", "thumbs", 37],
  ["static/chunks/", "e", "public-thumbs", 1],
  ["server/chunks/ssr/", "a", "server-thumbs", 0],
  ["server/chunks/ssr/", "a", "asset-thumbs", 0],
]) {
  const pattern = next + dir + "*.js";
  const marker = "/*x-" + prefix + "*/";
  const start =
    prefix === "asset-thumbs"
      ? "return "
      : prefix === "server-thumbs"
        ? "let b="
        : "";
  const old =
    start +
    row +
    ".imageAssetId?{assetId:" +
    row +
    ".imageAssetId,localAsset:!0}:" +
    row +
    ".screenshotAssetId?";
  patch(pattern, old, [
    [
      old,
      start +
        marker +
        "(" +
        xThumbnail.toString() +
        ")(" +
        row +
        ")??(" +
        old.slice(start.length),
    ],
    [
      row + ".imageUrl,localAsset:!1}:null",
      row + ".imageUrl,localAsset:!1}:null)/*end-thumbnail*/",
    ],
  ]);
  if (count) fingerprint(pattern, marker, "x-" + prefix, count);
}
