// 只按文本解析站点公开的数据，绝不导入或执行网页脚本。
import {readFileSync, writeFileSync, mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const cache = join(root, '.cache');
const src = join(root, '词库更新工具');
const out = join(root, '浏览器扩展');
const read = (dir, file) => readFileSync(join(dir,file), 'utf8').replace(/^\uFEFF/, '');
const normalize = s => s.trim().replace(/\s+/gu, ' ');
const isCN = s => /\p{Script=Han}/u.test(s);

function glossary(file) {
  const table = new Map();
  for (const line of read(src, file).split(/\r?\n/)) {
    if (!line.trim() || line.startsWith('#')) continue;
    const [en,zh,aliases='', ...rest] = line.split('\t').map(normalize);
    if (!en || !zh || !isCN(zh) || rest.length) throw Error(file + ' 格式错误：' + line);
    if (table.has(en)) throw Error(file + ' 重复词条：' + en);
    table.set(en,[zh,aliases]);
  }
  return table;
}

const places = glossary('地点.tsv'), streets = glossary('街道.tsv');
const map = read(cache,'map.js');
const marks = JSON.parse(read(cache,'streets.json'));
const basement = read(cache,'basement.js').match(/=\s*(\[\s*\[[\s\d.eE+,\]\[-]+\]\s*\])\s*;/)?.[1];
if (!basement) throw Error('地下室数据格式变更，请检查 .cache/basement.js');
const boxes = JSON.parse(basement);
const dict = Object.create(null), rows = [], missing = new Set(), counts = Object.create(null);
const city = [], used = new Set(), usedRoads = new Set();
let merged = 0;
function add(name, x, y, kind, town='', floor=0) {
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isInteger(floor)) throw Error('无效坐标：' + name);
  const en = normalize(name), road = ['street','highway','railway'].includes(kind);
  const tr = (road ? streets : places).get(en);
  const [zh,aliases] = tr ?? [en,''];
  (road ? usedRoads : used).add(en);
  if (!tr) missing.add(en);
  else {
    if (dict[en] && dict[en] !== zh) throw Error('译名冲突：' + en);
    dict[en] = dict[name] = zh;
    if (en === 'Sledgehammer') dict['Possible sledgehammer'] = zh;
  }
  rows.push([en,zh,aliases,x,y,kind,town,...(floor ? [floor] : [])]);
  counts[kind] = (counts[kind] || 0) + 1;
  if (kind === 'town' || kind === 'city') city.push({en,x,y});
}

// 当前站点使用三个坐标数组（地名、地标、分类地点）；还包含多行地名及 7e3 等数字。
const point = /\{name:("(?:[^"\\]|\\.)*"|\x60[^\x60$\\]+\x60),x:([-\d.e+]+),y:([-\d.e+]+),kind:"([a-z]+)"(?:,rot:[-\d.e+]+)?(?:,town:("(?:[^"\\]|\\.)*"))?(?:,floor:(-?\d+))?\}/g;
for (const [,text,x,y,kind,town,floor] of map.matchAll(point)) {
  const name = text[0] === '"' ? JSON.parse(text) : text.slice(1,-1);
  add(name,+x,+y,kind,town ? JSON.parse(town) : '',+(floor || 0));
}
const points = rows.length;
const expected = [...map.matchAll(/\{name:[^{}]{1,220},x:[^,}]+,y:[^,}]+,kind:"[a-z]+"/g)].length;
if (expected !== points || !counts.city || !counts.town || !counts.spot || !counts.poi || !counts.river || points < 1000) {
  throw Error('站点地图数据格式变更，请检查 .cache/map.js（解析 ' + points + '，预期 ' + expected + '）。');
}
function nearest(x,y) {
  const howFar = t => Math.hypot(x-t.x,y-t.y);
  return city.reduce((a,b)=>howFar(a) <= howFar(b) ? a : b).en;
}

// 模拟原站搜索范围：同名街道的线段仅在边界框间距不超过 400 格时归组。
// 不同城镇中的同名街道不可合并。长道路不强行指定城镇。
const roadNames = new Map();
for (const m of marks) {
  if (m.type !== 'polyline' || !m.name || !m.points?.length) throw Error('无效街道记录');
  const xs = m.points.map(p=>p.x), ys = m.points.map(p=>p.y);
  if (![...xs,...ys].every(Number.isFinite)) throw Error('无效街道坐标：' + m.name);
  const name = normalize(m.name);
  if (!roadNames.has(name)) roadNames.set(name,[]);
  roadNames.get(name).push([Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)]);
}
if (!roadNames.size) throw Error('街道数据为空');
const gap = (a,b,i) => Math.max(0,Math.max(a[i],b[i])-Math.min(a[i+2],b[i+2]));
for (const [name,segments] of roadNames) {
  const todo = new Set(segments);
  while (todo.size) {
    const group = [todo.values().next().value];
    todo.delete(group[0]);
    for (const a of group) for (const b of todo) {
      if (Math.hypot(gap(a,b,0),gap(a,b,1)) <= 400) {
        todo.delete(b);
        group.push(b);
      }
    }
    const [l,t,r,b] = [0,1,2,3].map(i => (i<2 ? Math.min : Math.max)(...group.map(seg=>seg[i])));
    const x = (l+r)/2, y = (t+b)/2;
    const kind = /\brail(road|way)?\b|\bline\b/i.test(name) ? 'railway' :
      /\bhighway\b|\bhwy\b|\broute\b|\binterstate\b|^(ky|us|i)-\d/i.test(name) ? 'highway' : 'street';
    add(name, x, y, kind, Math.hypot(r-l,b-t)<1500 ? nearest(x,y) : '');
    merged++;
  }
}

// 标注仅表示可能有地下室，实际生成取决于存档。优先使用入口格。
for (const box of boxes) {
  if (box.length !== 6 || !box.every(Number.isFinite)) throw Error('无效地下室范围');
  const [l,t,w,h,dx,dy] = box;
  const x = l + (dx>=0 ? dx : Math.floor(w/2)), y = t + (dx>=0 ? dy : Math.floor(h/2));
  add('Possible basement',x,y,'basement',nearest(x,y));
}

const stats = {
  '地图点位':points, '地下室候选点':boxes.length, '街道线段':marks.length,
  '街道检索结果':merged, '地名及地点类别':used.size, '独立街道名':usedRoads.size,
  '可搜索坐标':rows.length, '已译名称':used.size+usedRoads.size-missing.size,
  '未译名称':missing.size, '分类统计':counts
};
const report = {...stats,'未译清单':[...missing].sort()};
mkdirSync(out,{recursive:true});
writeFileSync(join(out,'places.js'),'globalThis.PZZH.places = ' + JSON.stringify({dict,rows,stats}) + ';\n');
writeFileSync(join(cache,'places-coverage.json'),JSON.stringify(report,null,2) + '\n');
console.log('地图词库',JSON.stringify(stats));
