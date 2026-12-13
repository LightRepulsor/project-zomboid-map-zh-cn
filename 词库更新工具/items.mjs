// Node 20+，运行前由更新程序准备 .cache/search.json 和 .cache/manifest.json。
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const tools = fileURLToPath(new URL('./', import.meta.url));
const root = resolve(tools, '..'), cache = join(root, '.cache'), output = join(root, '浏览器扩展');
const read = p => readFileSync(p, 'utf8').replace(/^\uFEFF/, '');
const json = p => JSON.parse(read(p));
const game = process.env.PZ_GAME_DIR || process.env.PZ_GAME || 'D:/Steam/steamapps/common/ProjectZomboid';
const trans = process.env.PZ_TRANSLATE || join(game, 'media', 'lua', 'shared', 'Translate');
const get = (name, lang) => json(join(trans, lang, name + '.json'));
if (!existsSync(join(trans, 'CN', 'ItemName.json'))) throw new Error('找不到游戏翻译文件。请把环境变量 PZ_GAME_DIR 设置为 ProjectZomboid 的安装目录，再运行更新程序。');
const index = json(join(cache, 'search.json'));
const manifest = json(join(cache, 'manifest.json'));
if (!Array.isArray(index) || index.length !== manifest.counts.pages || index.some(x => !Array.isArray(x) || !/^[a-z0-9-]+$/.test(x[0]) || !x[1])) throw new Error('物品索引记录数或格式与网站清单不符，请重新获取英文版本数据。');
const uniq = values => [...new Set(values)];
const plain = s => s.replace(/<br\s*\/?>/gi, ' ').replace(/\s+/g, ' ').trim();
const dict = Object.create(null), category = new Set(), recipes = new Map();
const han = s => /[\u3400-\u9fff]/u.test(s || '');
const aliases = Object.create(null);
function entries(file) {
  return read(join(tools, file)).split(/\r?\n/).filter(s => s.trim() && !s.startsWith('#')).map((line, i) => {
    const eq = line.indexOf('=');
    if (eq < 1 || !line.slice(eq + 1)) throw new Error(file + ' 中第 ' + (i+1) + ' 项无效');
    return [line.slice(0, eq), ...line.slice(eq + 1).split('|')];
  });
}
function fromGame(file, allowed) {
  const en = get(file, 'EN'), cn = get(file, 'CN');
  for (const [key, val] of Object.entries(en)) {
    if (!allowed.test(key) || !val || !cn[key]) continue;
    const s = plain(val), z = plain(cn[key]);
    if (file === 'Recipes') recipes.set(key, [s, z]);
    if (!han(z) || s.length < 2 || !/[a-z]/i.test(s) || /<|%[1-9]/.test(s + z)) continue;
    if (key.startsWith('IGUI_ItemCat_')) category.add(s);
    dict[s] ??= z;
    const parts = val.split(/<br\s*\/?>/i), zh = cn[key].split(/<br\s*\/?>/i);
    if (parts.length === zh.length && parts.length > 1) parts.forEach((p,i) => {
      if (p.trim().length > 1 && han(zh[i])) dict[plain(p)] ??= plain(zh[i]);
    });
  }
}
fromGame('IG_UI', /^IGUI_(?:ItemCat_|SearchMode_(?:Categories_|Zone_Names_)|perks_|CraftingCategories_|CraftCategory_|ContainerTitle_|ItemType_)/);
fromGame('Tooltip', /^Tooltip_/);
fromGame('Fluids', /^Fluid_Name_/);
fromGame('EvolvedRecipeName', /./);
fromGame('Recipes', /./);
for (const file of ['items-ui.txt','items-locations.txt','items-tags.txt']) for (const [s,z] of entries(file)) dict[s] = z;
for (const [size,zh] of Object.entries({small:'小',medium:'中',large:'大'})) {
  for (const [key,value] of Object.entries({leathercrude:'未加工兽皮',leatherfur:'带毛兽皮',leathercrudetanned:'鞣制皮革',leatherfurtanned:'带毛鞣制皮革'})) dict[key + size] = value + '（' + zh + '）';
}
for (const [team, color] of Object.entries({Black:'黑',Blue:'蓝',White:'白',Red:'红',Green:'绿',Pink:'粉',Teal:'青'})) {
  dict['Ice Hockey ' + team] = '冰球运动员（' + color + '）';
  dict['Ice Hockey ' + team + ' Goalie'] = '冰球守门员（' + color + '）';
  dict['Shell Suit ' + team] = '运动套装（' + color + '）';
}
for (const variant of ['', '01', '02', '03', '04', '05', '06']) for (const [period, zh] of [['',''], [' Mid','（中期）'], [' Late','（后期）']]) {
  dict['Survivalist' + variant + period] = '生存主义者' + variant + zh;
  if (variant && !period) {
    dict['Generic' + variant] = '普通居民' + variant;
    dict['Jockey' + variant] = '骑师' + variant;
  }
}
for (const s of category) dict['More in ' + s] = '更多' + dict[s] + '类物品';

const en = get('ItemName', 'EN'), ids = get('ItemName', 'CN');
const byName = new Map(), variants = [];
for (const [id, name] of Object.entries(en)) {
  if (!han(ids[id])) continue;
  if (!byName.has(name)) byName.set(name, new Set());
  byName.get(name).add(ids[id]);
}
const generic = Object.create(null);
for (const [s, zh, alias] of entries('items-names.txt')) { generic[s] = zh; aliases[s] = alias; }
const keyOf = name => name.replace(/[^a-z0-9]/gi, '').toLowerCase();
for (const [name, values] of byName) {
  const list = [...values].sort((a,b) => a.length-b.length);
  let value = generic[name] ?? list[0];
  if (!generic[name] && list.length > 1) value = value.replace(/ *\(左\)| *\(右\)/g, '').replace(/, (?:左|右)\)/, ')');
  dict[name] = value;
  dict[plain(name)] = value;
  if (list.length > 1) variants.push(name);
  const norm = keyOf(name);
  if (norm.length > 2 && norm.length < 28) dict[norm] ??= value;
}
for (const [s,z] of Object.entries(generic)) if (!byName.has(s)) dict[s] = z;
const missing = [];
const rows = index.map(([slug, name]) => {
  const zh = dict[name];
  if (!han(zh)) missing.push(name);
  const aliasesText = uniq([aliases[name],...(byName.get(name) || [])].filter(t => t && t !== zh)).join(' ');
  return aliasesText ? [slug, name, zh || name, aliasesText] : [slug, name, zh || name];
});
const categories = new Set(index.map(r=>r[3]));
const categoryName = cat => ({instrument:'Musical Instrument','instrument-weapon':'Musical Instrument / Weapon','broken-weapon':'Weapon - Broken','weapon-improvised':'Weapon - Improvised','weapon-crafted':'Weapon - Crafted','weapon-part':'Weapon Part'})[cat] || cat.split('-').map((w,i)=>w==='weapon'&&i?' / Weapon':(i?' ':'')+w[0].toUpperCase()+w.slice(1)).join('');
const missingCategories = [...categories].map(categoryName).filter(name=>!dict[name]);
const stats = {
  '网站数据版本':manifest.dataVersion, '网站游戏版本':manifest.game,
  '物品页面':rows.length, '已译物品名':rows.length - missing.length,
  '含不同简中变体的同名页面':rows.filter(r => variants.includes(r[1])).length,
  '游戏中英物品ID配对数':Object.keys(en).filter(id=>han(ids[id])).length,
  '物品分类':categories.size, '已译分类': categories.size - missingCategories.length,
  '游戏中英配方键配对数':recipes.size, '网站清单配方数':manifest.counts.recipes
};
const items = { dict, ids, rows, stats };
const encoded = JSON.stringify(items).replaceAll('\u2028', '\\u2028').replaceAll('\u2029','\\u2029');
writeFileSync(join(output, 'items.js'),'// 由词库更新工具/items.mjs 生成。修改源词表后可重新生成。\nglobalThis.PZZH.items = '+encoded+';\n');
const report = { ...stats, '未译物品名':missing, '未译分类名':missingCategories };
if (process.argv.includes('--audit')) {
  globalThis.PZZH = {items};
  // 只执行本地扩展的句式函数。缓存的 HTML 仅作为纯文本，绝不加载其中的脚本。
  await import('../浏览器扩展/item-phrases.js');
  report['抽样'] = audit(globalThis.PZZH.itemPhrase);
}
writeFileSync(join(cache,'items-coverage.json'), JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report));

// 对固定的物品库页面做离线文本覆盖检查。排除物品 ID、数字、字母索引和语言菜单。
function audit(translate) {
  const sampleDir = join(cache,'item-tests');
  const files = [join(cache,'items.html'), join(cache,'gas.html')];
  const allowed = new Set(['all', 'category-food', ...index.map(r=>r[0])]);
  for (const file of readdirSync(sampleDir)) if (file.endsWith('.html') && allowed.has(file.slice(0,-5))) files.push(join(sampleDir,file));
  const decode = s => plain(s.replace(/&quot;/g,'"').replace(/&#39;|&#x27;|&apos;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&nbsp;|&#160;/g,' ').replace(/&amp;/g,'&'));
  const ok = s => /[A-Za-z]/.test(s) && !/^(?:Base\.|[A-Z]$|ID$|[xX]\d+(?:\.\d+)?$|English$|Español$|Português$|Français$|Deutsch$|Türkçe$|Polski$)/.test(s);
  const groups = { '全部可译文本':new Set(), '属性名':new Set(), '刷新来源':new Set(), '配方名':new Set() };
  for (const f of files) {
    const html = read(f).replace(/<(script|style|svg|code)\b[^>]*>[\s\S]*?<\/\1>/gi, '');
    const capture = (key,re) => {
      for (const m of html.matchAll(re)) {
        const s = decode(m[1]);
        if (ok(s)) groups[key].add(s);
      }
    };
    capture('属性名', /(?:<dt>|class="(?:g-k|card-k)">)([^<]+)/g);
    capture('刷新来源', /class="loot-name">([^<]+)/g);
    capture('配方名', /(?:<h3><span>|class="used-recipe">)([^<]+)/g);
    capture('全部可译文本', /(?:title|aria-label|placeholder|data-(?:empty|loading|copied|too-short|cooldown|unavailable|sending|sent|failed))="([^"]+)"/g);
    for (const val of html.replace(/<[^>]+>/g,'|').split('|')) {
      const s = decode(val);
      if (ok(s)) groups['全部可译文本'].add(s);
    }
  }
  const report = {'网页数':files.length,'物品详情页数':files.length-3};
  for (const [key, group] of Object.entries(groups)) {
    const absent = [...group].filter(s => {
      const z = translate(s);
      return !z || z === s || (!han(z) && !/^\d+\/\d+$/.test(z));
    });
    report[key] = { '去重总数':group.size, '匹配':group.size-absent.length, '未匹配':absent };
  }
  return report;
}
