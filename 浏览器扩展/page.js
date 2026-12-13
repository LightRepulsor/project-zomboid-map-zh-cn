(() => {
  'use strict';
  const z=globalThis.PZZH;
  const foreign=/^\/(?:es|pt|fr|de|tr|ru|pl|th|uk)(?=\/|$)/;
  const isForeign=()=>foreign.test(location.pathname);
  const englishPath=()=>location.pathname.replace(foreign,'')||'/';
  const ignored='script,style,template,kbd,pre,code,svg,iframe,canvas,[contenteditable],'+
      '.pos-name,.pd-name,.pc-coords,.ad-slot > *,[data-fuse],.pzzh-results,.pzzh-choose,#lang-nav .lang-item';
  const attrs=['aria-label','placeholder','title','alt','aria-description','aria-valuetext'];
  const changed=new WeakMap();
  let enabled=false, ready=false;
  async function change(value) {
    await chrome.storage.local.set({enabled:value});
    if (isForeign()) location.assign(englishPath()+location.search+location.hash);
    else location.reload();
  }
  chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
    if (msg?.type!=='pz-zh-toggle')return;
    reply({ok:true});
    change(!enabled);
  });
  function menu(nav) {
    if (!nav || nav.querySelector('.pzzh-choose'))return;
    const link=document.createElement('a');
    link.className='lang-item pzzh-choose'+(enabled?' active':'');
    link.lang='zh-Hans';
    link.href=englishPath()+location.search+location.hash;
    const glyph=document.createElement('span');
    glyph.className='pzzh-mark';glyph.textContent='中';
    const name=document.createElement('span');
    name.className='lang-name';
    name.textContent='简体中文';
    link.append(glyph,name);
    if(enabled){
      nav.querySelector('[aria-current]')?.removeAttribute('aria-current');
      nav.querySelector('.active')?.classList.remove('active');
      link.setAttribute('aria-current','true');
    }
    nav.prepend(link);
  }
  document.addEventListener('click',e=>{
    const el=e.target.closest?.('#lang-nav .lang-item');
    if(!el||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||e.button!==0)return;
    if(el.classList.contains('pzzh-choose')){
      e.preventDefault();e.stopImmediatePropagation();
      if(!enabled)change(true);
      else document.querySelector('.lang-toggle[aria-expanded=true]')?.click();
    } else if(enabled) {
      e.preventDefault();e.stopImmediatePropagation();
      chrome.storage.local.set({enabled:false}).then(()=>{
        const url=new URL(el.href,location.href);
        if(url.origin!==location.origin)return;
        url.hash=location.hash;
        url.search=location.search;
        if(url.href===location.href)location.reload();else location.assign(url.href);
      });
    }
  },true);
  function localizeValue(raw,el){
    if(!raw || !/[a-z]/i.test(raw))return raw;
    const key=z.normalize(raw);
    let result;
    if(el.closest('.pos-char') && !key.startsWith('Center on ')){
      result=key.replace(/ · Dead$/,' · 已死亡');
    } else {
      result=z.translate(key,el);
    }
    if(!result || result===key)return raw;
    return raw.slice(0,raw.length-raw.trimStart().length)+result+raw.slice(raw.trimEnd().length);
  }
  function text(node){
    const el=node.parentElement,raw=node.data;
    if(!el||!raw||changed.get(node)===raw||el.matches('textarea')||el.closest(ignored))return;
    const result=localizeValue(raw,el);
    // This hint is compared to the original string by the site's dismissal timer.
    if(el.matches('.pos-modal .fb-status') && raw.startsWith('No folder picked.')){
      el.dataset.pzzhHint=result;
      return;
    }
    if(result!==raw){changed.set(node,result);node.data=result;}
  }
  function attributes(el,one){
    if(!el || el.closest(ignored))return;
    for(const key of one?[one]:attrs){
      const raw=el.getAttribute(key);
      if(!raw)continue;
      const result=localizeValue(raw,el);
      if(raw!==result)el.setAttribute(key,result);
    }
  }
  function scan(root) {
    if(root.nodeType===Node.TEXT_NODE){text(root);return;}
    if(root.nodeType!==Node.ELEMENT_NODE||root.closest(ignored))return;
    attributes(root);
    const walk=document.createTreeWalker(root,NodeFilter.SHOW_ELEMENT|NodeFilter.SHOW_TEXT,{
      acceptNode:n=>n.nodeType===1&&n.matches(ignored)?NodeFilter.FILTER_REJECT:NodeFilter.FILTER_ACCEPT
    });
    while(walk.nextNode()){
      const n=walk.currentNode;
      if(n.nodeType===Node.TEXT_NODE)text(n);
      else if(n.matches('[title],[aria-label],[placeholder],[alt],[aria-description],[aria-valuetext]'))attributes(n);
    }
  }
  function start(){
    if(!ready||!document.documentElement)return;
    if(enabled) {
      document.documentElement.dataset.pzzh='1';
      document.documentElement.lang='zh-Hans';
      if(z.isMap)z.canvas();
      if(z.isMap||z.isItems)z.useSearch();
    }
    const observer=new MutationObserver(records=>{
      const roots=new Set();
      for (const r of records) {
        if(r.type==='attributes'){
          if(enabled)attributes(r.target,r.attributeName);
          continue;
        }
        if(r.type==='characterData'){
          if(enabled && r.target.isConnected)text(r.target);
          continue;
        }
        if(r.target.dataset?.pzzhHint&&!r.target.textContent.startsWith('No folder picked.'))delete r.target.dataset.pzzhHint;
        for (const n of r.addedNodes) {
          if(!n.isConnected)continue;
          if (n.id==='lang-nav')menu(n);
          if(enabled)roots.add(n);
        }
      }
      for(const root of roots)if(!roots.has(root.parentNode))scan(root);
    });
    observer.observe(document.documentElement,{childList:true,subtree:true,characterData:enabled,...(enabled?{attributes:true,attributeFilter:attrs}:{})});
    const finish=()=>{
      menu(document.getElementById('lang-nav'));
      if(!enabled)return;
      document.documentElement.lang='zh-Hans';
      scan(document.documentElement);
      // The site's URL query may have populated an input before our listener was registered.
      const q=document.activeElement;
      if(q?.matches('input[data-search]')&&/\p{Script=Han}/u.test(q.value))
        q.dispatchEvent(new Event('input',{bubbles:true}));
    };
    if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',finish,{once:true});
    else finish();
  }
  z.settings.then(prefs=>{
    enabled=prefs.enabled!==false&&!isForeign();
    ready=true;
    if (document.documentElement)start();
    else {
      const init=new MutationObserver(()=>{if(document.documentElement){init.disconnect();start();}});
      init.observe(document,{childList:true});
    }
  });
})();
