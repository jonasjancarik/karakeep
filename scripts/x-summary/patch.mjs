// Adapt upstream release bundles without rebuilding unrelated Karakeep services.
import { execFileSync } from "node:child_process";
import { globSync, readFileSync, writeFileSync } from "node:fs";

import { xArchiveSummaryInput } from "./xArchive.ts";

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
patch(dist + "inferenceWorker*.js", "const textToSummarize = buildSummarizationInput", [
  ["userId: true,\n\t\t\ttype: true" + linkColumns,
   "userId: true, note: true,\n\t\t\ttype: true" + linkColumns],
  ["const linkPlainTextContent = bookmarkData.type",
   "const archivedPost = bookmarkData.link && " + extractor +
   "(bookmarkData.link.url,bookmarkData.note); const linkPlainTextContent = !archivedPost && bookmarkData.type"],
  ["const textToSummarize = buildSummarizationInput",
   "const textToSummarize = archivedPost ?? buildSummarizationInput"],
]);

const withLink = ",\n\t\t\twith: {\n\t\t\t\tlink: { columns: {";
patch(dist + "trpc*.js", "const bookmarkDetails = buildSummarizationInput", [
  ["columns: { type: true }" + withLink, "columns: { type: true, note: true }" + withLink],
  ["const linkPlainTextContent = bookmark.type",
   "const archivedPost = bookmark.link && " + extractor +
   "(bookmark.link.url,bookmark.note); const linkPlainTextContent = !archivedPost && bookmark.type"],
  ["const bookmarkDetails = buildSummarizationInput",
   "const bookmarkDetails = archivedPost ?? buildSummarizationInput"],
]);

const chunks = "/app/apps/web/.next/server/chunks/";
const query = "columns:{type:!0},with:{link:{columns:{title:!0,description:!0,htmlContent:!0,contentAssetId:!0,publisher:!0,author:!0,url:!0}}";
for (const [dir, row, content, details] of [
  ["", "s", "i", "n"],
  ["ssr/", "d", "e", "f"],
]) {
  patch(chunks + dir + "*.js", "Nothing to summarize for this bookmark", [
    [query, query.replace("type:!0", "type:!0,note:!0")],
    [`let ${content}=${row}.type===`,
     `let archivedPost=${row}.link&&${extractor}(${row}.link.url,${row}.note),${content}=!archivedPost&&${row}.type===`],
    [`??"":"",${details}=function(`, `??"":"",${details}=archivedPost??function(`],
  ]);
}
