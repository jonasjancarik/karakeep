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

// Older timeline imports include a byline, engagement counts and capture notes.
// Keep the original note intact and clean only the single-line list excerpt.
export function xListDescription(
  archived: string | null,
  description?: string | null,
) {
  const fallback = description?.trim();
  if (!archived) return fallback;
  const author = archived.match(/^Author: (@\w+)\nContent: /);
  if (!author) return fallback;
  let body = archived.slice(author[0].length);
  const legacy =
    /\n\n(?:Text captured from |Media files are not included in this text archive\.)/.test(
      body,
    );
  if (legacy) {
    const lines = body.split("\n");
    if (lines[1]?.trim() === author[1]) {
      lines.splice(0, 2);
      if (lines[0] === "·") lines.splice(0, 2);
    } else if (lines[0].endsWith("(" + author[1] + ")")) {
      lines.shift();
    }
    body = lines
      .join("\n")
      .split(
        /\n\n(?:Text captured from |Media files are not included in this text archive\.|Source links:)/,
      )[0]
      .split(/\n\d{1,2}:\d{2} [AP]M · /)[0]
      .replace(/(?:\n[\d,.]+[KMB]?){2,}\s*$/, "")
      .replace(/^(?:Subscribe|Show translation)\n/, "");
  }
  const text = body
    .split("\n\nLinks shown on X:")[0]
    .replace(/\n\[Post text truncated in the X timeline\.\]$/, "")
    .replace(/\s+/g, " ")
    .trim();
  if (
    !text ||
    text.startsWith("[No post text was visible.") ||
    /^Replying to (@\w+)( and @\w+)*$/.test(text)
  ) {
    return fallback || "No post text was archived.";
  }
  return text;
}

// A post screenshot often contains only X's sign-in page. Keep screenshots
// available as attachments, but never use them as X post thumbnails.
export function xThumbnail(link: {
  url: string;
  imageAssetId?: string | null;
  imageUrl?: string | null;
}) {
  if (
    !/^https?:\/\/(?:(?:www|mobile)\.)?(?:x|twitter)\.com\/(?:\w+|i\/web)\/status\/\d+(?:[/?#]|$)/i.test(
      link.url,
    )
  )
    return null;
  const generic = link.imageUrl?.startsWith(
    "https://abs.twimg.com/x-web/assets/og/default-og.",
  );
  if (link.imageAssetId && !generic) {
    return { assetId: link.imageAssetId, localAsset: true as const };
  }
  if (link.imageUrl?.startsWith("https://pbs.twimg.com/")) {
    return { url: link.imageUrl, localAsset: false as const };
  }
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><rect width="96" height="96" fill="#14171a"/><path fill="#fff" d="M20 21h17l14 19 16-19h6L54 44l22 31H59L44 54 26 75h-6l21-25zm9 5 33 44h5L34 26z"/></svg>';
  return {
    url: "data:image/svg+xml," + encodeURIComponent(svg),
    localAsset: false as const,
  };
}
