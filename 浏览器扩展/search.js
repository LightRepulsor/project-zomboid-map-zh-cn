(() => {
  'use strict';
  const z = globalThis.PZZH;
  const tidy = str => str.normalize('NFKC').toLowerCase().replace(/[\s，,·\-_()（）]/gu,'');
  const types = {city:'城市',town:'城镇',street:'街道',railway:'铁路',highway:'公路',spot:'地点',poi:'地标',river:'河流',lake:'湖泊',forest:'森林',basement:'地下室',item:'物品'};
  const nativeMap = '#ui input.search-input';
  const inputs = nativeMap+',input[data-search].search-input';
  const roads = new Set(['street','highway','railway']);
  let mapIndex, itemIndex, towns;
  function keys(cn, aliases, extra) {
    return [...new Set([cn,...[aliases,extra].flat().filter(Boolean).flatMap(x=>String(x).split(/[\s|,，]+/))].map(tidy).filter(Boolean))];
  }
  function prepare(){
    if(itemIndex) return;
    const {aliases, text}=z.extra;
    itemIndex=z.items.rows.map(([slug,en,cn,alias])=>({
      en,cn:text[en]||cn,type:'item',slug,keys:keys(text[en]||cn,alias,aliases[slug])
    }));
    if(!z.isMap) return;
    const unique = new Map();
    for(const [en,cn,alias,x,y,type,town,floor=0] of z.places.rows) {
      const id=type+'/'+en;
      if (!unique.has(id)) unique.set(id,{en,cn:text[en]||cn,type,keys:keys(text[en]||cn,alias,aliases[en]),points:[]});
      unique.get(id).points.push({x,y,town,floor});
    }
    mapIndex=[...unique.values()];
    towns=mapIndex.filter(e=>e.type==='city'||e.type==='town').flatMap(e=>e.keys.map(k=>[k,e.en])).sort((a,b)=>b[0].length-a[0].length);
  }
  const score = (entry,q) => {
    let best=Infinity;
    for (const key of entry.keys) {
      if (key===q) return 0;
      if (key.startsWith(q)) best=Math.min(best,1);
      else if (key.includes(q)) best=Math.min(best,2);
    }
    return best;
  };
  function ranked(list,q) {
    const hits=[];
    for(const e of list){
      const s=score(e,q);
      if(s!==Infinity)hits.push({e,s});
    }
    return hits.sort((a,b)=>a.s-b.s||a.e.cn.length-b.e.cn.length||a.e.cn.localeCompare(b.e.cn,'zh-CN'));
  }
  function pointChoices(place,town) {
    const [,cx,cy]=location.hash.match(/^#(\d+)x(\d+)/)||[null,10620,9550];
    const dist=p=>Math.hypot(p.x-cx,p.y-cy);
    const points=place.points.filter(p=>!town||p.town===town).sort((a,b)=>dist(a)-dist(b));
    return points.slice(0,24).map(p=>({...place,point:p}));
  }
  function resolve(raw,onMap){
    prepare();
    const q=tidy(raw);
    if (!q) return {};
    const itemHits=ranked(itemIndex,q);
    const items=itemHits.map(({e})=>e);
    if(!onMap) return {choices:items.slice(0,24)};
    const local=ranked(mapIndex,q);
    let town,part;
    for(const [k,en] of towns){
      if (q.length<=k.length) continue;
      if(q.startsWith(k)) {town=en;part=q.slice(k.length);break;}
      if(q.endsWith(k)) {town=en;part=q.slice(0,-k.length);break;}
    }
    if (town && !local.some(h=>h.s===0)){
      const entries=ranked(mapIndex,part).filter(h=>h.e.points.some(p=>p.town===town));
      if(entries.length){local.splice(0,local.length,...entries);}
      else town=null;
    } else town=null;
    const place=local[0]?.e;
    const exactPlaces=local.filter(h=>h.s===0).map(h=>({...h.e,town}));
    const exactItems=itemHits.filter(h=>h.s===0).map(h=>h.e);
    // Different records may have the same official name or community nickname.
    if(new Set([...exactPlaces,...exactItems].map(e=>e.en)).size>1) {
      return {choices:[...exactPlaces,...exactItems]};
    }
    if (place?.type==='basement' || (town && roads.has(place?.type))) {
      // These have no native town filter. Use shareable map coordinates, never a tile URL.
      return {choices:pointChoices(place,town)};
    }
    if (place && (local[0].s===0 || (local.length===1 && !items.length))) {
      return {key:(town?town+' ':'')+place.en};
    }
    if (exactItems.length && !exactPlaces.length) return {key:exactItems[0].en};
    return {choices:[...local.slice(0,12).map(({e})=>({...e,town})),...items.slice(0,8)]};
  }
  z.resolve = resolve;
  z.useSearch = () => {
    const states=new WeakMap();
    const getInput=e=>e.target instanceof HTMLInputElement && e.target.matches(inputs)?e.target:null;
    function state(input) {
      if(states.has(input))return states.get(input);
      const id=input.getAttribute('aria-controls'), native=document.getElementById(id);
      if(!native)return;
      const onMap=input.matches(nativeMap);
      const list=document.createElement('div');
      list.id='pzzh-'+id;
      list.className='pzzh-results search-results glass';
      list.setAttribute('role','listbox');
      list.hidden=true;
      native.after(list);
      const s={input,native,onMap,id,list,selected:-1,choosing:false};
      states.set(input,s);
      if (onMap) input.dispatchEvent(new Event('pzzh-bind',{bubbles:true}));
      return s;
    }
    function hide(s) {
      if(!s.choosing)return;
      s.list.hidden=true;
      s.choosing=false;
      s.native.classList.remove('pzzh-muted');
      s.input.setAttribute('aria-controls',s.id);
      s.input.setAttribute('aria-expanded','false');
      s.input.removeAttribute('aria-activedescendant');
    }
    function mapKey(s,value,key) {
      if(!key){ delete s.input.dataset.pzzhRaw;delete s.input.dataset.pzzhKey;return; }
      s.input.dataset.pzzhRaw=value;
      s.input.dataset.pzzhKey=key;
    }
    function choose(s,entry){
      const {input}=s;
      if (!entry.point && (entry.type==='basement' || (entry.town&&roads.has(entry.type)))) {
        show(s,pointChoices(entry,entry.town));
        return;
      }
      const town=entry.town ? z.translate(entry.town) : '';
      hide(s);
      if (entry.point) {
        const {x,y,floor}=entry.point;
        input.value=entry.cn;
        input.blur();
        location.hash='#'+Math.round(x)+'x'+Math.round(y)+'x80'+(floor?'x'+floor:'');
      } else {
        input.value=town+entry.cn;
        // Re-enter native search with one unambiguous category, including map distance sorting.
        s.forced=(entry.town?entry.town+' ':'')+entry.en;
        input.dispatchEvent(new Event('input',{bubbles:true}));
      }
    }
    function highlight(s,n) {
      const els=s.list.querySelectorAll('[role="option"]');
      if(!els.length)return;
      s.selected=(n+els.length)%els.length;
      els.forEach((el,i)=>{
        el.classList.toggle('active',i===s.selected);
        el.setAttribute('aria-selected',String(i===s.selected));
      });
      const el=els[s.selected];
      s.input.setAttribute('aria-activedescendant',el.id);
      el.scrollIntoView({block:'nearest'});
    }
    function show(s,choices) {
      const {input,native,list,onMap}=s;
      s.choosing=true;
      s.selected=0;
      native.classList.add('pzzh-muted');
      list.replaceChildren();
      list.hidden=false;
      input.setAttribute('aria-controls',list.id);
      input.setAttribute('aria-expanded','true');
      input.removeAttribute('aria-activedescendant');
      if(!choices.length){
        const msg=document.createElement('div');
        msg.className='search-msg';
        msg.textContent=onMap?'未找到匹配的地点或物品':'未找到物品';
        list.append(msg);
        return;
      }
      choices.forEach((entry,i)=>{
        const node=document.createElement(entry.slug?'a':'button');
        node.className='search-item';
        node.id=list.id+'-'+i;
        node.setAttribute('role','option');
        if(entry.slug){
          node.href='/items/'+encodeURIComponent(entry.slug)+'/';
          if(onMap) { node.target='_blank';node.rel='noopener'; }
        } else {
          node.type='button';
          node.addEventListener('click',()=>choose(s,entry));
        }
        const label=document.createElement('span'),kind=document.createElement('span');
        label.className='si-name';kind.className='si-kind';
        label.textContent=entry.cn;
        const p=entry.point;
        kind.textContent=p?[z.translate(p.town),Math.round(p.x)+'×'+Math.round(p.y)].filter(Boolean).join(' · '):
          [entry.town&&z.translate(entry.town),types[entry.type]].filter(Boolean).join(' · ');
        if(!p&&choices.some(x=>x.cn===entry.cn&&x.en!==entry.en)){
          // Only show the original as a disambiguator when Chinese names coincide.
          kind.textContent=entry.en;
          node.title=entry.en;
          kind.classList.add('pzzh-distinct');
        }
        node.append(label,kind);
        node.addEventListener('mousedown',e=>e.preventDefault());
        list.append(node);
      });
      highlight(s,0);
    }
    function handle(event) {
      const input=getInput(event);
      if(!input)return;
      const s=state(input);
      if(!s)return;
      if (s.composing || event.isComposing) {
        if(event.type==='input')event.stopImmediatePropagation();
        return;
      }
      const raw=input.value;
      const forced=s.forced;
      s.forced=null;
      if(!forced && !/\p{Script=Han}/u.test(raw)){
        mapKey(s);hide(s);
        return;
      }
      const {key,choices}=forced?{key:forced}:resolve(raw,s.onMap);
      if(s.onMap && key){
        hide(s);mapKey(s,raw,key);
        return;
      }
      mapKey(s);
      if(event.type==='input')event.stopImmediatePropagation();
      show(s,choices||[]);
    }
    document.addEventListener('input',handle,true);
    document.addEventListener('focus',handle,true);
    document.addEventListener('pzzh-picked',e=>{
      const input=getInput(e);
      if(!input)return;
      const s=states.get(input);
      if(!s)return;
      hide(s);
      const raw=input.value;
      if(!raw) return;
      const cn=z.translate(z.normalize(raw),input);
      if(cn && cn!==raw){
        input.value=cn;
        mapKey(s,cn,raw);
      }
    },true);
    document.addEventListener('compositionstart',e=>{
      const input=getInput(e),s=input&&state(input);
      if(s){s.composing=true;hide(s);}
    },true);
    document.addEventListener('compositionend',e=>{
      const input=getInput(e),s=input&&state(input);
      if(s){s.composing=false;queueMicrotask(()=>input.dispatchEvent(new Event('input',{bubbles:true})));}
    },true);
    document.addEventListener('keydown',e=>{
      const input=getInput(e),s=input&&states.get(input);
      if(!s)return;
      if(e.isComposing||s.composing||e.keyCode===229){e.stopImmediatePropagation();return;}
      if(!s.choosing||!['ArrowUp','ArrowDown','Enter','Escape'].includes(e.key))return;
      e.preventDefault();e.stopImmediatePropagation();
      if(e.key==='Escape'){hide(s);input.value='';input.dispatchEvent(new Event('input',{bubbles:true}));}
      else if(e.key==='Enter')s.list.querySelector('[aria-selected="true"]')?.click();
      else highlight(s,s.selected+(e.key==='ArrowDown'?1:-1));
    },true);
    document.addEventListener('blur',e=>{
      const input=getInput(e),s=input&&states.get(input);
      if(!s)return;
      setTimeout(()=>{
        if(document.activeElement!==input&&!s.list.contains(document.activeElement))hide(s);
      },125);
    },true);
    document.addEventListener('click',e=>{
      if(!e.target.closest?.('.search-close'))return;
      const input=e.target.closest('.search-wrap')?.querySelector('.search-input');
      if(input&&states.has(input))hide(states.get(input));
    },true);
  };
})();
