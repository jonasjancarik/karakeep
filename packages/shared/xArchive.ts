// Only use the post body from a structured archive import. Other notes are private.
export function xArchiveSummaryInput(url: string, note?: string | null) {
  const author = /^https:\/\/x\.com\/(\w+)\/status\/\d+$/.exec(url)?.[1];
  if (!author || !note) return null;

  const normalized = note.replaceAll("\r\n", "\n");
  if (
    !/^Imported from @\w+'s X (?:likes|bookmarks) on \d{4}-\d{2}-\d{2}\.\n/.test(
      normalized,
    )
  ) {
    return null;
  }

  // Older exports put the publication date before Source.
  const source = "\nSource: " + url + "\n";
  const start = normalized.indexOf(source);
  if (start < 0) return null;
  const body = normalized
    .slice(start + source.length)
    .match(/^(?:Post published(?: \(UTC\))?: [^\n]+\n)?\n([\s\S]+)/)?.[1]
    ?.trim();
  return body ? "Author: @" + author + "\nContent: " + body : null;
}
