(() => {
  'use strict';
  // This intentionally does not disguise modified browser APIs.
  const blockedDomains = new Set(/* DOMAINS */);
  const nativeOpen = window.open;
  const nativeURL = window.URL;
  const currentOrigin = () => location.origin;
  let intent = null;
  function parse(value) {
    try { return new nativeURL(String(value), document.baseURI); } catch { return null; }
  }
  function isBlocked(url) {
    if (!url || !/^https?:$/.test(url.protocol)) return false;
    let host = url.hostname.toLowerCase().replace(/\.$/, '');
    while (host) {
      if (blockedDomains.has(host)) return true;
      const dot = host.indexOf('.');
      if (dot < 0) break;
      host = host.slice(dot + 1);
    }
    return false;
  }
  function capture(event) {
    const anchor = event.composedPath().find(node => node && (node.tagName === 'A' || node.tagName === 'AREA') && node.hasAttribute('href'));
    const url = anchor ? parse(anchor.href) : null;
    const target = anchor ? String(anchor.target || '').toLowerCase() : '';
    const syntheticPopup = !event.isTrusted && !!url && /^https?:$/.test(url.protocol) && url.origin !== currentOrigin() && target !== '' && !['_self','_parent','_top'].includes(target);
    if (isBlocked(url) || syntheticPopup) {
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    if (!event.isTrusted) return;
    intent = {url: url && url.href, time: performance.now()};
    // Expire the explicit link intent at the end of this event's task.
    const token = intent;
    setTimeout(() => { if (intent === token) intent = null; }, 0);
  }
  window.addEventListener('click', capture, true);
  window.addEventListener('auxclick', capture, true);
  function guardedOpen(url, target, features) {
    const dest = (url === undefined || url === '' || url === null) ? null : parse(url);
    if (isBlocked(dest)) return null;
    const active = navigator.userActivation?.isActive === true;
    const directLink = active && !!dest && /^https?:$/.test(dest.protocol) && intent?.url === dest.href && performance.now() - intent.time < 1000;
    const sameOrigin = active && !!dest && /^https?:$/.test(dest.protocol) && dest.origin === currentOrigin();
    // Cross-site, empty, data/blob and delayed opens require an explicit matching link.
    if (!directLink && !sameOrigin) return null;
    return Reflect.apply(nativeOpen, this, arguments);
  }
  try { window.open = guardedOpen; } catch { /* browser may make it non-writable */ }
})();
