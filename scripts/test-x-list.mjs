import assert from "node:assert/strict";
import test from "node:test";

import {
  xArchiveSummaryInput,
  xListDescription,
} from "../packages/shared/xArchive.ts";

const url = "https://x.com/example/status/123";
const header =
  "Imported from @reader's X likes on 2025-01-02.\nSource: " + url + "\n\n";
const excerpt = (note, description) =>
  xListDescription(xArchiveSummaryInput(url, note), description);

test("prefers archived text with or without a scraped description", () => {
  for (const old of [null, "Login", "Truncated…"]) {
    assert.equal(excerpt(header + "First\n\nSecond", old), "First Second");
  }
});

test("cleans legacy timeline metadata without deleting ordinary numbers", () => {
  assert.equal(
    excerpt(
      header +
        "Example\n@example\n·\nOct 12\nHello\n2\n3.5K\n\nText captured from X.",
    ),
    "Hello",
  );
  assert.equal(excerpt(header + "Values\n12\n34"), "Values 12 34");
});

test("preserves descriptions for private notes, wrong sources and empty posts", () => {
  for (const note of [
    "Private",
    header.replace("123", "456") + "Other post",
    header,
  ]) {
    assert.equal(excerpt(note, " Original "), "Original");
  }
});

test("explains an explicitly missing caption without inventing post text", () => {
  const note =
    header + "[No post text was visible. Media text has not been transcribed.]";
  assert.equal(excerpt(note, null), "No post text was archived.");
  assert.equal(excerpt(note, "Existing caption"), "Existing caption");
});
