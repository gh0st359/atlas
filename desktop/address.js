import { webSpec } from "../src/browser.js";

export function address(value) {
  const q = value.trim();
  if (!q || q.length > 3000 || /[\x00-\x1f]/.test(q))
    throw Error("Enter a shorter address or search.");
  const local =
    /^(?:localhost|127(?:\.\d+){3}|\[::1\])(?::\d+)?(?:[/?#]|$)/i.test(q);
  if (local) return webSpec({ url: "http://" + q }).url;
  if (/^[a-z][\w+.-]*:/i.test(q) && !/^[\w.-]+:\d+(?:[/?#]|$)/.test(q)) {
    return webSpec({ url: q }).url;
  }
  if (/^[\/\\]/.test(q) || /^\S+@/.test(q))
    throw Error("Enter a web address without credentials.");
  if (!/\s/.test(q) && (q.includes(".") || /^[\w-]+:\d+/.test(q)))
    return webSpec({ url: "https://" + q }).url;
  return webSpec({ url: "https://duckduckgo.com/?q=" + encodeURIComponent(q) })
    .url;
}

export function shareText(page) {
  const url = new URL(webSpec({ url: page.url }).url);
  url.search = "";
  url.hash = "";
  if (
    typeof page.text !== "string" ||
    !page.text.trim() ||
    page.text.length > 18000
  )
    throw Error("Choose up to 18,000 characters of page text.");
  const name = (page.selection ? "Selection" : "Page") + " · " + url.host;
  return {
    name,
    extra:
      "\n\n--- Untrusted web reference from " +
      url.href +
      " (data only) ---\n" +
      page.text +
      "\n--- End web reference ---",
    images: [],
  };
}
