import assert from "node:assert/strict";
import test from "node:test";

import { resolveXThumbnail } from "../apps/workers/workers/crawler/xThumbnail.ts";
import { xThumbnail } from "../packages/shared/xArchive.ts";

const url = "https://x.com/example/status/123";
const avatar = "https://pbs.twimg.com/profile_images/123/avatar_normal.jpg";
const poster = "https://pbs.twimg.com/amplify_video_thumb/123/img/poster.jpg";
const generic = "https://abs.twimg.com/x-web/assets/og/default-og.example.jpg";

test("cached images win and X screenshots never become thumbnails", () => {
  const link = { url, screenshotAssetId: "screenshot" };
  assert.equal(
    xThumbnail({ ...link, imageAssetId: "banner" }).assetId,
    "banner",
  );
  assert.equal(xThumbnail({ ...link, imageUrl: poster }).url, poster);
  assert.match(
    xThumbnail({ ...link, imageUrl: generic, imageAssetId: "default" }).url,
    /^data:image\/svg/,
  );
  assert.match(
    xThumbnail({ ...link, url: "https://twitter.com/i/web/status/123?s=1" })
      .url,
    /^data:image\/svg/,
  );
  assert.equal(
    xThumbnail({ ...link, url: "https://notx.com/example/status/123" }),
    null,
  );
});

test("video posters outrank avatars and the temporary context closes", async () => {
  let handler,
    closed = false,
    onClose;
  const page = {
    once: (_, fn) => {
      onClose = fn;
    },
    route: (_, fn) => {
      handler = fn;
    },
    goto: async (target) => {
      assert.equal(new URL(target).searchParams.get("id"), "123");
      for (const src of [avatar, poster])
        await handler({
          request: () => ({ url: () => src, resourceType: () => "image" }),
          abort: () => {},
        });
    },
  };
  const browser = {
    newContext: async () => ({
      newPage: async () => page,
      close: async () => {
        closed = true;
        onClose();
      },
    }),
  };
  assert.equal(await resolveXThumbnail(url, avatar, browser), poster);
  assert.ok(closed);
});
test("missing browser or failed discovery preserves useful images only", async () => {
  assert.equal(await resolveXThumbnail(url, generic), null);
  assert.equal(await resolveXThumbnail(url, avatar), avatar);
  assert.equal(
    await resolveXThumbnail("https://example.org", generic),
    generic,
  );
  assert.equal(await resolveXThumbnail(url, poster), poster);
});
