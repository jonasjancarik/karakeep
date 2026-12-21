// The release adapter embeds this same factory in both Next.js bundles.
export function createXPreview(
  React: typeof import("react"),
  extract: (url: string, note?: string | null) => string | null,
) {
  const h = React.createElement;
  type Post = {
    author: string;
    date: string;
    body: import("react").ReactNode[];
  };

  async function load(
    url: string,
    id: string,
    signal: AbortSignal,
  ): Promise<Post> {
    const endpoint = new URL("https://publish.x.com/oembed");
    endpoint.searchParams.set("url", url);
    endpoint.searchParams.set("omit_script", "true");
    endpoint.searchParams.set("dnt", "true");
    const response = await fetch(endpoint, {
      signal,
      credentials: "omit",
      referrerPolicy: "no-referrer",
    });
    if (!response.ok) throw Error("X unavailable");
    const data = await response.json();
    if (typeof data.html !== "string" || typeof data.author_name !== "string") {
      throw Error("Invalid X response");
    }
    // Parse inertly. Never attach the supplied HTML or run the widget script.
    const template = document.createElement("template");
    template.innerHTML = data.html;
    const quote = template.content.querySelector("blockquote.twitter-tweet");
    const paragraph = quote?.querySelector("p");
    const permalink = quote?.lastElementChild;
    const href = permalink?.getAttribute("href")?.split(/[?#]/)[0];
    if (!paragraph?.textContent?.trim() || !href?.endsWith("/status/" + id)) {
      throw Error("Missing X post");
    }
    const body = Array.from(paragraph.childNodes, (node, key) => {
      if (node.nodeName === "BR") return "\n";
      if (node instanceof HTMLAnchorElement && node.protocol === "https:") {
        return h(
          "a",
          {
            key,
            href: node.href,
            target: "_blank",
            rel: "noopener noreferrer",
            style: { color: "#1681c4", textDecoration: "underline" },
          },
          node.textContent,
        );
      }
      return node.nodeType === Node.TEXT_NODE ? node.textContent : null;
    });
    if (!body.some((item) => (typeof item === "string" ? item.trim() : item))) {
      throw Error("Empty X post");
    }
    return {
      author: data.author_name,
      date: permalink?.textContent ?? "",
      body,
    };
  }

  return function XPost({
    url,
    note,
    id,
  }: {
    url: string;
    note?: string | null;
    id: string;
  }) {
    const [post, setPost] = React.useState<Post | null>();
    const frame = React.useRef<HTMLIFrameElement>(null);
    const [height, setHeight] = React.useState<number | null>(0);

    // Keep the text visible until this particular X frame confirms a render.
    React.useEffect(() => {
      const element = frame.current;
      if (!element || !/^\d+$/.test(id)) return;
      const widget = new URL("https://platform.twitter.com/embed/Tweet.html");
      widget.searchParams.set("id", id);
      widget.searchParams.set("dnt", "true");
      widget.searchParams.set("lang", "en");
      widget.searchParams.set(
        "theme",
        document.documentElement.classList.contains("dark") ? "dark" : "light",
      );
      let rendered = false;
      let size = 0;
      const timer = setTimeout(fail, 10000);

      function cleanup() {
        clearTimeout(timer);
        window.removeEventListener("message", receive);
      }
      function fail() {
        cleanup();
        setHeight(null);
      }
      function receive(event: MessageEvent) {
        if (
          event.origin !== widget.origin ||
          event.source !== element?.contentWindow
        )
          return;
        const message = event.data?.["twttr.embed"];
        const params = message?.params?.[0];
        if (params?.data?.tweet_id !== id) return;
        switch (message.method) {
          case "twttr.private.no_results":
            return fail();
          case "twttr.private.rendered":
            rendered = true;
            break;
          case "twttr.private.resize":
            if (Number.isFinite(params.height) && params.height > 0) {
              size = Math.min(6000, Math.ceil(params.height));
            }
            break;
          default:
            return;
        }
        if (rendered && size) {
          clearTimeout(timer);
          setHeight(size);
        }
      }
      window.addEventListener("message", receive);
      element.src = widget.href;
      return cleanup;
    }, [id]);

    const archived = extract(url, note)
      ?.split("\nContent: ")
      .slice(1)
      .join("\nContent: ");
    const handle = url.match(/\/([^/]+)\/status\//)?.[1];
    const canonical = "https://x.com/" + (handle || "i/web") + "/status/" + id;
    React.useEffect(() => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      let active = true;
      load(canonical, id, controller.signal)
        .then((result) => {
          if (active) setPost(result);
        })
        .catch(() => {
          if (active) setPost(null);
        })
        .finally(() => clearTimeout(timer));
      return () => {
        active = false;
        clearTimeout(timer);
        controller.abort();
      };
    }, [canonical, id]);

    const author = handle && handle !== "web" ? "@" + handle : "X";
    const text = h(
      "article",
      {
        className: "rounded-xl border p-4",
        style: { width: "100%", maxWidth: 550, overflowWrap: "anywhere" },
      },
      h("strong", null, post ? post.author + " · " + author : author),
      h(
        "p",
        {
          style: { whiteSpace: "pre-wrap", margin: "12px 0", lineHeight: 1.55 },
        },
        post?.body ??
          archived ??
          (post === null ? "This post couldn't be loaded." : "Loading post…"),
      ),
      h(
        "footer",
        { className: "text-muted-foreground text-sm" },
        post?.date || (archived ? "Archived copy" : ""),
        h(
          "a",
          {
            href: canonical,
            target: "_blank",
            rel: "noopener noreferrer",
            style: { marginLeft: 12, textDecoration: "underline" },
          },
          "View on X",
        ),
      ),
    );
    return h(
      "div",
      {
        style: {
          width: "100%",
          maxWidth: 550,
          position: "relative",
          overflow: "hidden",
        },
      },
      height !== null &&
        h("iframe", {
          ref: frame,
          title: "Post on X",
          sandbox:
            "allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-presentation",
          referrerPolicy: "no-referrer",
          tabIndex: height ? 0 : -1,
          "aria-hidden": !height,
          allow: "fullscreen; picture-in-picture",
          style: {
            display: "block",
            width: "100%",
            border: 0,
            height: height || 550,
            position: height ? "relative" : "absolute",
            opacity: height ? 1 : 0,
            pointerEvents: height ? "auto" : "none",
          },
        }),
      !height && text,
    );
  };
}
