// Runs in the site's main world. No extension API calls, account data or network access.
(() => {
  'use strict';
  if (location.pathname !== '/') return;
  const native = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
  // Only the map's own search box needs the English lookup key. Keep the visible IME text
  // untouched. The map checks the query again when its street and item data finish loading.
  document.addEventListener('pzzh-bind', event => {
    const input = event.target;
    if (!(input instanceof HTMLInputElement) || input.type !== 'search' ||
        input.getAttribute('aria-controls') !== 'search-listbox' ||
        Object.hasOwn(input, 'value') || !native?.get || !native.set) return;
    Object.defineProperty(input, 'value', {
      configurable: true, enumerable: native.enumerable,
      get() {
        const raw = native.get.call(this);
        return raw && this.dataset.pzzhRaw === raw ? (this.dataset.pzzhKey || raw) : raw;
      },
      set(value) {
        delete this.dataset.pzzhRaw;
        delete this.dataset.pzzhKey;
        native.set.call(this, value);
        this.dispatchEvent(new Event('pzzh-picked', { bubbles: true }));
      }
    });
  }, true);

  // The viewer draws road names on both the visible layer and a detached cache.
  // Only translate known labels, and measure the very same text that is drawn.
  document.addEventListener('pzzh-canvas', event => {
    if (typeof event.detail !== 'string' || event.detail.length > 1000000) return;
    let config;
    try { config = JSON.parse(event.detail); } catch { return; }
    if (!Array.isArray(config?.roads)) return;
    const names = new Map(config.roads.filter(r => Array.isArray(r) && typeof r[0] === 'string' && typeof r[1] === 'string'));
    const proto = CanvasRenderingContext2D.prototype;
    const localize = (ctx, text) => {
      if (typeof text !== 'string') return text;
      const canvas = ctx.canvas;
      if (text === 'Possible basement' && canvas.classList.contains('basements-canvas')) return config.basement;
      if (text.startsWith('Cell ') && canvas.classList.contains('grid-canvas')) return config.cell + text.slice(4);
      if (names.has(text) && (canvas.classList.contains('streets-canvas') ||
          (!canvas.isConnected && !canvas.className && ctx.textAlign === 'center' && ctx.textBaseline === 'middle'))) return names.get(text);
      return text;
    };
    for (const method of ['fillText', 'strokeText', 'measureText']) {
      const original = proto[method];
      proto[method] = function (...args) {
        if (args.length && this instanceof CanvasRenderingContext2D) args[0] = localize(this, args[0]);
        return Reflect.apply(original, this, args);
      };
    }
  }, { once: true });
})();
