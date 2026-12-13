// Exercise the real extension against the frozen HTML, without running third-party
// scripts or sending a single request to the site. Browser and site storage are temporary.
import {launch,root} from './browser.mjs';
import {join} from 'node:path';
import {readdirSync,readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const browser=process.argv[2]||'chrome';
const {ctx,page}=await launch(browser);
const cache=join(root,'.cache');
const files=['items.html','gas.html',...readdirSync(join(cache,'item-tests')).filter(x=>x.endsWith('.html')).map(x=>'item-tests/'+x)];
const matches=[],missing=new Set(),errors=[];
let html;
page.on('pageerror',e=>errors.push(e.message));
await ctx.route('**/*',route=>route.request().isNavigationRequest() ?
  route.fulfill({status:200,contentType:'text/html; charset=utf-8',body:html}):route.abort());
try {
  for(const file of files) {
    html=readFileSync(join(cache,file),'utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'')
      .replace(/<link\b[^>]*>/gi,'').replace(/<img\b[^>]*>/gi,'');
    const url=readFileSync(join(cache,file),'utf8').match(/<link rel="canonical" href="(https:\/\/projectzomboidmap\.com\/items\/[^"]*)"/)?.[1];
    assert.ok(url);
    await page.goto(url,{waitUntil:'domcontentloaded'});
    await page.locator('html[data-pzzh]').waitFor({state:'attached',timeout:3500});
    await page.waitForFunction(()=>document.querySelector('h1')?.textContent.match(/\p{Script=Han}/u),null,{timeout:3000});
    const {title,miss,items,wrongLinks,badIDs}=await page.evaluate(()=>{
      const text=new Set();
      const walk=document.createTreeWalker(document.documentElement,NodeFilter.SHOW_TEXT);
      function collect(raw) {
        const s=raw.trim();
        if(/[a-zA-Z]{2,}/u.test(s)&&!/\p{Script=Han}/u.test(s)&&!/^(?:Base\.|ID$|https?:|[0-9.,%/ ]+$)/.test(s))text.add(s);
      }
      while(walk.nextNode()){
        const el=walk.currentNode.parentElement;
        if(el && !el.closest('script,style,kbd,pre,code,svg,#lang-nav,.ad-slot,iframe'))collect(walk.currentNode.data);
      }
      for(const el of document.querySelectorAll('[title],[aria-label],[placeholder]')){
        if(!el.closest('#lang-nav,svg'))for(const a of ['title','aria-label','placeholder'])collect(el.getAttribute(a)||'');
      }
      const links=[...document.querySelectorAll('main a[href^="/items/"]')].filter(e=>/^\/items\/(?!all\/)[\w-]+\/$/.test(e.pathname));
      return {
        title:document.querySelector('h1').textContent,miss:[...text],items:links.length,
        wrongLinks:links.filter(a=>!/\p{Script=Han}/u.test(a.textContent)&&a.textContent.trim()).map(a=>a.pathname),
        badIDs:[...document.querySelectorAll('[data-copy]')].filter(x=>/\p{Script=Han}/u.test(x.dataset.copy)).length
      };
    });
    matches.push({file,title,items});
    for(const s of miss)missing.add(s);
    if(wrongLinks.length)errors.push({file,wrongLinks});
    if(badIDs)errors.push({file,badIDs});
  }
  const audit={browser,version:ctx.browser().version(),pages:matches.length,linkedItems:matches.reduce((a,b)=>a+b.items,0),missing:[...missing],errors};
  console.log(audit);
  writeFileSync(join(cache,browser+'-samples.json'),JSON.stringify(audit,null,2));
  assert.deepEqual(errors,[]);assert.deepEqual([...missing],[]);
} finally {await ctx.close()}

