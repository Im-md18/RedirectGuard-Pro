(() => {
  'use strict';
  // Per-site opt-in. Cancel eligible page-initiated cross-origin navigations before they leave.
  const URLConstructor = window.URL;
  function outside(value) {
    try { const url = new URLConstructor(value, document.baseURI); return /^https?:$/.test(url.protocol) && url.origin !== location.origin; }
    catch { return false; }
  }
  function cancelExternalLink(event) {
    const node = event.composedPath().find(n => n && (n.tagName === 'A' || n.tagName === 'AREA') && n.hasAttribute('href'));
    if (node && outside(node.href)) { event.preventDefault(); event.stopImmediatePropagation(); }
  }
  window.addEventListener('click', cancelExternalLink, true);
  window.addEventListener('auxclick', cancelExternalLink, true);
  if (window.navigation) window.navigation.addEventListener('navigate', event => {
    if (event.cancelable && event.navigationType !== 'traverse' && outside(event.destination.url)) event.preventDefault();
  });
})();
