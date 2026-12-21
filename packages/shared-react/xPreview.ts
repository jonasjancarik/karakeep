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
    return h(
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
  };
}
