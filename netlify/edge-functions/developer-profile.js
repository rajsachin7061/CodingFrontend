// Social crawlers may not run React. Use only the published metadata projection.
const escape = text => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");

export function profileHead(html, origin, profile) {
  const title = escape(profile ? (profile.displayName || "@" + profile.handle) + " | CodeSnipers" : "Profile unavailable");
  const description = escape(profile?.headline || "Developer profile on CodeSnipers");
  const url = profile ? escape(origin + "/u/" + profile.handle) : "";
  const tags = [
    "<title>" + title + "</title>",
    '<meta name="robots" content="' + (profile ? "index,follow" : "noindex,nofollow") + '">',
    '<meta name="description" content="' + description + '">',
    '<meta property="og:type" content="profile">',
    '<meta property="og:title" content="' + title + '">',
    '<meta property="og:description" content="' + description + '">',
    '<meta name="twitter:title" content="' + title + '">',
    '<meta name="twitter:description" content="' + description + '">',
    ...(url ? ['<link rel="canonical" href="' + url + '">', '<meta property="og:url" content="' + url + '">'] : []),
  ];
  return html.replace(/<title>[^<]*<\/title>/i, "")
    .replace(/<(?:link|meta)\s+[^>]*(?:rel|name|property)=["'](?:canonical|description|robots|og:(?:type|title|description|url)|twitter:(?:title|description))["'][^>]*>/gi, "")
    .replace("</head>", () => tags.join("\n") + "\n</head>");
}

export default async function developerPage(request, context) {
  const url = new URL(request.url);
  const match = url.pathname.match(/^\/u\/([a-z0-9_-]{3,30})\/?$/i);
  if (!match) return new Response("Profile unavailable.", { status: 404, headers: { "X-Robots-Tag": "noindex" } });
  const [page, metadata] = await Promise.all([
    context.next(),
    fetch(new URL("/api/public/profiles/" + match[1] + "?meta=1", url), { signal: AbortSignal.timeout(5000) })
      .catch(() => null),
  ]);
  const data = metadata?.ok ? await metadata.json().catch(() => null) : null;
  const headers = new Headers(page.headers);
  for (const key of ["content-length", "content-encoding", "etag", "last-modified"]) headers.delete(key);
  headers.set("Cache-Control", "private, no-store");
  headers.set("Content-Type", "text/html; charset=utf-8");
  const status = data ? 200 : metadata?.status === 404 ? 404 : 503;
  return new Response(profileHead(await page.text(), url.origin, data), { headers, status });
}

export const config = { path: "/u/*" };
