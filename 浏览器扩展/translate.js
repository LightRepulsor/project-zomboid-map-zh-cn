(() => {
  'use strict';
  const z = globalThis.PZZH;
  const table = obj => new Map(Object.entries(obj).map(([key, value]) => [z.normalize(key), value]));
  const ui = table(z.ui.dict), places = table(z.places.dict), items = table(z.items.dict);
  const extra = table(z.extra.text);
  const slugs = new Map(z.items.rows.map(([slug, en, cn]) => [slug, {en,cn}]));
  const lookupPlace = name => extra.get(name) || places.get(name);
  const lookupItem = name => extra.get(name) || items.get(name);
  const isItemPage = z.isItems;
  const literal = s => s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  const variables = /\{([a-zA-Z]+)\}/g;
  // Data is never interpreted as HTML. Placeholder text is copied verbatim.
  const patterns = [];
  for (const [from, to] of new Map([...ui, ...extra])) {
    if (!from.includes('{') || from.includes('<')) continue;
    const keys = [];
    const source = from.split(variables).map((piece, i) => {
      if (i%2 === 0) return literal(piece);
      keys.push(piece);
      return /^(n|s|m|[cr]?[xy])$/.test(piece) ? '([\\d.,−-]+)' : '(.+?)';
    }).join('');
    if (keys.length) patterns.push([new RegExp('^'+source+'$'),keys,to]);
  }
  patterns.sort((a,b) => b[0].source.length - a[0].source.length);
  function phrase(text, el, depth=0) {
    if (!text || depth>3) return text;
    if (text === 'G' && !el?.closest('.lvl-badge')) return text;
    if (text === 'Bug' && el?.closest('.fb-type')) return '故障';
    if (el?.matches('.coord-dim')) return text.replace(/, Cell /g, '，区块 ').replace(/, Rel /g, '，相对坐标 ');
    if (el?.closest('.map-label, .fc-label, .search-item:not(a)')) {
      const place=lookupPlace(text);
      if(place) return place;
    }
    if (el?.closest('a.search-item, a[href*="/items/"], .page-item h1, .page-item .crumbs')) {
      const a = el.closest('a');
      const slug = (a?.pathname || location.pathname).match(/^\/items\/([^/]+)\/?$/)?.[1];
      const entry = slugs.get(slug);
      if (entry && text === entry.en) {
        const ids = !a && document.querySelectorAll('.ids code');
        const id = ids?.length === 1 ? ids[0].textContent.trim() : null;
        return extra.get(text) || (id && z.items.ids[id]) || entry.cn;
      }
    }
    const override = extra.get(text);
    if (override) return override;
    if (isItemPage) {
      const translated = lookupItem(text) || z.itemPhrase(text);
      if (translated && translated !== text) return translated;
    }
    const direct = ui.get(text) || places.get(text) || items.get(text);
    if (direct) return direct;
    const sub = s => phrase(s,el,depth+1);
    if (text.includes(' · ') && !text.startsWith('Search the item database for ')) {
      return text.split(' · ').map(sub).join(' · ');
    }
    if (text.includes(', ') && el?.closest('.search-item, .fc-label, .search-input')) {
      return text.split(', ').map(sub).join('，');
    }
    if (text.length < 1100) {
      for (const [rx,keys,to] of patterns) {
        const m = rx.exec(text);
        if (!m) continue;
        return to.replace(variables, (token,key) => {
          const val = m[keys.indexOf(key)+1];
          if (!val) return token;
          if (key==='query') {
            const input = document.querySelector('#ui .search-input');
            return input?.dataset.pzzhKey === val ? input.value : val;
          }
          return val;
        });
      }
    }
    return text;
  }
  z.translate = phrase;
  z.canvas = () => {
    const roads = new Map();
    for (const [en,cn,,, ,type] of z.places.rows) {
      if (['street','highway','railway'].includes(type)) roads.set(en,extra.get(en)||cn);
    }
    document.dispatchEvent(new CustomEvent('pzzh-canvas',{detail: JSON.stringify({
      roads:[...roads], cell:phrase('Cell'), basement:phrase('Possible basement')
    })}));
  };
})();
