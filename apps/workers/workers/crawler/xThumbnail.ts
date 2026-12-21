import type { Browser } from "playwright";

// This function is also embedded in the pinned release worker and reused by
// the one-off archive backfill. Only send a public status ID to the widget.
export async function resolveXThumbnail(
  url: string,
  current: string | null | undefined,
  browser: Browser | undefined,
  signal?: AbortSignal,
) {
  const id =
    /^https?:\/\/(?:(?:www|mobile)\.)?(?:x|twitter)\.com\/(?:\w+|i\/web)\/status\/(\d+)(?:[/?#]|$)/i.exec(
      url,
    )?.[1];
  if (!id) return current;
  const media =
    /^https:\/\/pbs\.twimg\.com\/(?:media|amplify_video_thumb|ext_tw_video_thumb|tweet_video_thumb)\//;
  const avatar = /^https:\/\/pbs\.twimg\.com\/profile_images\//;
  const fallback =
    current && /^https:\/\/pbs\.twimg\.com\//.test(current) ? current : null;
  if (!browser || (current && media.test(current))) return fallback;

  const context = await browser
    .newContext({ serviceWorkers: "block" })
    .catch(() => null);
  if (!context) return fallback;
  const close = () => context.close().catch(() => {});
  signal?.addEventListener("abort", close, { once: true });
  try {
    signal?.throwIfAborted();
    const page = await context.newPage();
    // The widget requests video posters as CSS backgrounds on some clients.
    // Observe the public image URLs without transferring the full media.
    let profile: string | undefined;
    let finish!: (value: string | null) => void;
    const result = new Promise<string | null>((resolve) => {
      finish = resolve;
    });
    const timer = setTimeout(() => finish(null), 12000);
    let grace: ReturnType<typeof setTimeout> | undefined;
    page.once("close", () => {
      clearTimeout(timer);
      clearTimeout(grace);
      finish(null);
    });
    await page.route("**/*", (route) => {
      const request = route.request();
      const host = new URL(request.url()).hostname;
      if (media.test(request.url())) finish(request.url());
      if (!profile && avatar.test(request.url())) {
        profile = request.url();
        grace = setTimeout(() => finish(null), 1800);
      }
      if (
        ["media", "font", "image"].includes(request.resourceType()) ||
        !/^(?:platform\.twitter\.com|(?:cdn\.syndication|syndication|abs|pbs)\.twimg\.com)$/.test(
          host,
        )
      ) {
        return route.abort();
      }
      return route.continue();
    });
    await page.goto(
      "https://platform.twitter.com/embed/Tweet.html?conversation=none&dnt=true&lang=en&id=" +
        id,
      { waitUntil: "domcontentloaded", timeout: 10000 },
    );
    const photo = await result;
    return (
      photo ?? fallback ?? profile?.replace(/_normal\./, "_400x400.") ?? null
    );
  } catch {
    signal?.throwIfAborted();
    return fallback;
  } finally {
    signal?.removeEventListener("abort", close);
    await close();
  }
}
