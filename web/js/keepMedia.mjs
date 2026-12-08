// A re-render must not replace media that already loaded: fresh elements have no size until they load
// again, so the list collapses and the browser clamps the scroll position towards the top.
const keyOf = (el) => [el.tagName, ...['src', 'class', 'style', 'alt'].map((a) => el.getAttribute(a))].join('|');

export function setHtmlKeepingMedia(container, html) {
  const loaded = new Map();
  for (const el of container.querySelectorAll('img[src], video[src]')) {
    const key = keyOf(el);
    if (!loaded.has(key)) loaded.set(key, []);
    loaded.get(key).push(el);
  }
  container.innerHTML = html;
  for (const el of container.querySelectorAll('img[src], video[src]')) {
    const old = loaded.get(keyOf(el))?.shift();
    if (old) el.replaceWith(old);
  }
}
