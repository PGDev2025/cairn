/** Counts outbound requests so the Privacy page can show the truth. */
let requests = 0;

if (typeof window !== "undefined") {
  const origFetch = window.fetch.bind(window);
  window.fetch = (...args: Parameters<typeof fetch>) => {
    requests++;
    return origFetch(...args);
  };
  const origOpen = XMLHttpRequest.prototype.open as (...args: unknown[]) => void;
  XMLHttpRequest.prototype.open = function (this: XMLHttpRequest, ...args: unknown[]) {
    requests++;
    return origOpen.apply(this, args);
  } as typeof XMLHttpRequest.prototype.open;
}

export const requestCount = (): number => requests;
