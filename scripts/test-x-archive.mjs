import assert from "node:assert/strict";
import test from "node:test";

import { xArchiveSummaryInput } from "../packages/shared/xArchive.ts";

const url = "https://x.com/example/status/123";
const header = "Imported from @reader's X likes on 2025-01-02.";
const note = `${header}
Author: @example
Source: ${url}
Post published (UTC): 2025-01-01

First paragraph

Second paragraph`;

test("keeps the author and multiline text without import metadata", () => {
  assert.equal(
    xArchiveSummaryInput(url, note),
    "Author: @example\nContent: First paragraph\n\nSecond paragraph",
  );
});

test("supports older bookmark exports and CRLF", () => {
  const old = header.replace("likes", "bookmarks") +
    `\r\n\r\nPost published: 2025-01-01\r\nSource: ${url}\r\n\r\nExample`;
  assert.equal(xArchiveSummaryInput(url, old), "Author: @example\nContent: Example");
});

test("ignores ordinary notes, mismatched sources, other hosts and empty posts", () => {
  assert.equal(xArchiveSummaryInput(url, null), null);
  assert.equal(xArchiveSummaryInput(url, "My notes\n" + note), null);
  assert.equal(xArchiveSummaryInput(url + "1", note), null);
  const other = url.replace("x.com", "example.com");
  assert.equal(xArchiveSummaryInput(other, note.replace(url, other)), null);
  assert.equal(xArchiveSummaryInput(url, header + "\nSource: " + url + "\n\n "), null);
});
