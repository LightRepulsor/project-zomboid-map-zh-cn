// 在项目目录执行 node 词库更新工具/ui.mjs。输入只按数据解析，不运行任何站点脚本。
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const base = fileURLToPath(new URL('../', import.meta.url));
const read = (...parts) => readFileSync(join(base, ...parts), 'utf8').replace(/^\uFEFF/, '');
const norm = s => s.trim().replace(/\s+/gu, ' ');
const variables = s => (s.match(/\{\w+\}/g) || []).sort().join('|');

// 查找英语字典的起点。仅接受对象、字符串和普通属性名，拒绝表达式。
function messages(js) {
  const marker = /\{\s*locale\s*:\s*"en"\s*,\s*meta\s*:\s*\{/u.exec(js);
  if (!marker) throw Error('未找到地图英语语言包。请核对 .cache/map.js 的网站版本。');
  const token = /\s*("(?:[^"\\\x00-\x1f]|\\.)*"|[A-Za-z_$][\w$]*|[{}:,])/uy;
  token.lastIndex = marker.index;
  function next() {
    const start = token.lastIndex;
    const t = token.exec(js)?.[1];
    if (!t) throw Error('无法解析语言包，位置 ' + start);
    return t;
  }
  const entries = new Map();
  function parse(prefix) {
    for (let key = next(); key !== '}'; key = next()) {
      if (key.startsWith('"')) key = JSON.parse(key);
      if (next() !== ':') throw Error('属性无效 ' + key);
      const value = next(), path = prefix + key;
      if (value === '{') parse(path + '.');
      else if (value.startsWith('"')) entries.set(path, JSON.parse(value));
      else throw Error('不支持的词条格式 ' + path);
      const end = next();
      if (end === '}') return;
      if (end !== ',') throw Error('未识别的分隔符 ' + end);
    }
  }
  if (next() !== '{') throw Error('未找到词条');
  parse('');
  return [...entries].filter(([key]) => !/^(?:locale$|names\.|pois\.)/.test(key));
}

function entriesFromPage(html) {
  const cleaned = html.replace(/<!--[\s\S]*?-->|<(script|style|nav|svg|code)\b[^>]*>[\s\S]*?<\/\1>/gi, '');
  const title = cleaned.match(/<title>([\s\S]*?)<\/title>/i)?.[1] ?? '';
  const body = cleaned.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i)?.[1] ?? '';
  const fields = [...body.matchAll(/\b(?:aria-label|title|placeholder|alt)="([^"]+)"/gi)].map(m => m[1]);
  const ignore = /^(?:B42|OpenSeadragon|pzmap2dzi|aboutads\.info)$/;
  return [...new Set([title, ...fields, ...body.split(/<[^>]*>/g)]
    .map(s => norm(s.replaceAll('&amp;', '&').replaceAll('&#39;', "'")))
    .filter(s => /[a-z]/i.test(s) && !ignore.test(s)))];
}

const dict = Object.create(null);
for (const [i, line] of read('词库更新工具', 'ui.tsv').split(/\r?\n/).entries()) {
  if (!line.trim() || line.startsWith('#')) continue;
  const parts = line.split('\t').map(norm);
  const [en, zh] = parts;
  if (parts.length !== 2 || !en || !zh || variables(en) !== variables(zh)) {
    throw Error('词条或占位符无效，检查 ui.tsv 第 ' + (i + 1) + ' 行');
  }
  if (dict[en] && dict[en] !== zh) throw Error('同名词条译文冲突 ' + en);
  dict[en] = zh;
}

const source = messages(read('.cache', 'map.js'));
const missing = source.filter(([, en]) => !dict[norm(en)]).map(([key, en]) => key + '  ' + en);
const staticPages = ['index.html', 'privacy.html'];
const absent = staticPages.filter(file => !existsSync(join(base, '.cache', file)));
const samples = [...new Set(staticPages.filter(f => !absent.includes(f))
  .flatMap(file => entriesFromPage(read('.cache', file))))];
const pending = samples.filter(en => !dict[en]);
const stats = {
  界面语言包总键数: source.length,
  界面已匹配键数: source.length - missing.length,
  首页及隐私页文本数: samples.length,
  静态页已匹配文本数: samples.length - pending.length,
  界面词典条数: Object.keys(dict).length
};
const coverage = { ...stats, 未匹配界面键: missing, 未匹配静态文本: pending, 未检查页面: absent };
mkdirSync(join(base, '浏览器扩展'), {recursive: true});
writeFileSync(join(base, '浏览器扩展', 'ui.js'), 'globalThis.PZZH.ui = ' + JSON.stringify({dict, stats}) + ';\n');
writeFileSync(join(base, '.cache', 'ui-coverage.json'), JSON.stringify(coverage, null, 2) + '\n');
console.log(JSON.stringify(coverage, null, 2));
