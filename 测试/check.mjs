// No browser or network required. The shipped dictionaries and runtime are tested together.
import {readFileSync,existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
const ext=fileURLToPath(new URL('../浏览器扩展/',import.meta.url));
const read=p=>readFileSync(join(ext,p),'utf8');
const mv=JSON.parse(read('manifest.json'));
assert.equal(mv.manifest_version,3);
assert.deepEqual(mv.permissions,['storage']);
for(const group of mv.content_scripts) {
  assert.deepEqual(group.matches,['https://projectzomboidmap.com/*']);
  for(const file of group.css||[])assert.ok(read(file).length);
}
const scripts=[mv.background.service_worker,...mv.content_scripts.flatMap(c=>c.js)];
for(const file of scripts){
  execFileSync(process.execPath,['--check',join(ext,file)],{windowsHide:true});
  assert.doesNotMatch(read(file),/\b(?:XMLHttpRequest|fetch|eval|sendBeacon|WebSocket)\s*\(/);
}
for(const file of Object.values(mv.icons))assert.ok(existsSync(join(ext,file)));
globalThis.location={pathname:'/',hash:'#10754x9926x25'};
globalThis.chrome={storage:{local:{get:async settings=>settings}}};
for(const name of ['init','ui','places','items','item-phrases','extra','translate','search'])await import('../浏览器扩展/'+name+'.js');
const z=globalThis.PZZH;
for(const [en,cn] of Object.entries(z.places.dict))assert.equal(z.translate(z.normalize(en)),z.extra.text[en]||cn,en);
assert.ok(z.places.rows.every(r=>Number.isFinite(r[3])&&Number.isFinite(r[4])));
assert.equal(z.items.rows.length,new Set(z.items.rows.map(r=>r[0])).size);
for(const row of z.items.rows)assert.match(row[0],/^[a-z0-9-]+$/);
for(const [query,expected] of Object.entries({
  马镇:'Muldraugh',玫瑰镇:'Rosewood',玫瑰木:'Rosewood',河畔:'Riverside',河边镇:'Riverside',西点:'West Point',路城:'Louisville',
  警局:'Police Station',油站:'Gas Station',玫瑰镇消防局:'Rosewood Fire Station',警局西点:'West Point Police Station',
  水瓶:'Water Bottle',矿泉水:'Water Bottle',绷带:'Bandage',橡树街:'Oak St'
}))assert.equal(z.resolve(query,true).key,expected,query);
assert.equal(z.resolve('渔夫帽',true).choices.length,2);
assert.equal(z.resolve('北主街',true).choices.length,2);
assert.ok(z.resolve('地下室',true).choices.every(x=>x.point));
assert.equal(z.resolve('水瓶',false).choices[0].slug,'water-bottle');
assert.equal(z.translate('Rosewood · Basement 1 · 1.6 km'),'罗斯伍德 · 地下 1 层 · 1.6 千米');
assert.equal(z.translate('Buy for $5 monthly'),'每月支付 $5');
assert.equal(z.translate('Logged in as test@example.org'),'当前登录邮箱为 test@example.org');
assert.equal(z.translate('Base.WaterBottle'),'Base.WaterBottle');
assert.equal(z.translate('Cell 14x33'),'区块 14x33');
assert.equal(z.itemPhrase('10 (Gasoline)'),'10（汽油）');
assert.equal(z.itemPhrase('1 in 20'),'1/20');
console.log('本机检查通过，已核对扩展权限、脚本、地点、搜索、动态句式及物品链接。');

