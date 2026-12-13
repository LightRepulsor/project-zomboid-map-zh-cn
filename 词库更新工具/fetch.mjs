// node 词库更新工具/fetch.mjs           获取词库所需的公开文本，不下载瓦片
// node 词库更新工具/fetch.mjs --check   仅核对本机已有缓存，不联网、不写盘
import { execFileSync } from 'node:child_process';
import {
  existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync,
  renameSync, rmdirSync, unlinkSync
} from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('../', import.meta.url)));
const cache = join(root, '.cache');
const main = 'https://projectzomboidmap.com';
const tiles = 'https://tiles.projectzomboidmap.com';
const samples = [
  'adhesive-tape', 'alarm-clock', 'all', 'apron', 'bandage',
  'baseball-cap', 'battery', 'book', 'bottle', 'bowl',
  'bread', 'cabbage', 'canned-beans', 'car-battery', 'carpentry-i-a-guide-to-nailing',
  'category-food', 'claw-hammer', 'coffee', 'compass', 'digital-watch',
  'firefighter-jacket', 'first-aid-kit', 'fishing-net', 'fishing-rod', 'flashlight',
  'garbage-bag', 'gas-mask', 'generator-valutech', 'lighter', 'magazine',
  'military-backpack', 'nails', 'pancakes', 'peanut-butter', 'pillow',
  'plank', 'pot-of-soup', 'rope', 'sack', 'scissors',
  'screwdriver', 'sewing-kit', 't-shirt', 'umbrella', 'vinegar',
  'water-bottle'
];

function ensure(test, message) {
  if (!test) throw new Error(message);
}

function download(url, dest) {
  const u = new URL(url);
  ensure((u.origin === main || u.origin === tiles) && u.href === url && !u.username && !u.password,
    '无效的站点地址');
  // 禁用用户 curl 配置，拒绝所有重定向，绝不把站点提供的文本交给 shell。
  const status = execFileSync(process.platform === 'win32' ? 'curl.exe' : 'curl', [
    '--disable', '--proto', '=https', '--fail', '--silent', '--show-error',
    '--connect-timeout', '15', '--max-time', '50', '--retry', '1', '--retry-max-time', '70',
    '--max-filesize', '12582912', '--output', dest, '--write-out', '%{http_code}', '--url', url
  ], {encoding:'utf8', windowsHide:true, timeout:130000, stdio:['ignore','pipe','pipe']});
  ensure(status.trim() === '200', '请求返回 HTTP ' + status + '，未跟随重定向。');
}

// 每个文件名都来自本地固定列表。所有路径片段只接受单一资源名或版本号。
function inspect(dir, online, files) {
  function take(name, route, host = main) {
    const path = join(dir,name);
    files.push(name);
    try {
      if (online) {
        console.log('获取 ' + name);
        download(host + route,path);
      }
      const file = lstatSync(path);
      ensure(file.isFile() && file.size > 0 && file.size <= 12582912,'文件大小或类型异常');
      const data = new TextDecoder('utf-8',{fatal:true}).decode(readFileSync(path));
      if (name.endsWith('.json')) return JSON.parse(data);
      if (name.endsWith('.html')) {
        ensure(/<title>[^<]*Project Zomboid/i.test(data) && /<\/html>/i.test(data),
          '页面未完整返回，请检查站点访问情况');
      } else ensure(!/^\s*</.test(data),'脚本或样式返回了非预期网页');
      return data;
    } catch (e) {
      throw new Error(name + ' 获取或读取失败。' + e.message);
    }
  }
  const home = take('index.html','/');
  const script = home.match(/<script\b[^>]*\bsrc=["'](\/assets\/index-[\w-]+\.js)["']/i)?.[1];
  const style = home.match(/<link\b[^>]*\bhref=["'](\/assets\/index-[\w-]+\.css)["']/i)?.[1];
  ensure(script && style && home.includes('id="about-title"'), '首页缺少预期的地图脚本、样式或标题');
  const map = take('map.js',script);
  const version = map.match(/["']maps\/(b42\.[\d.]+(?:-[\w-]+)?)["']/)?.[1];
  const basement = map.match(/import\(\s*["']\.\/(basementSpots-[\w-]+\.js)["']\s*\)/)?.[1];
  ensure(version && basement && map.includes(tiles) && map.includes('streets/marks.json')
    && map.includes('kind:"city"') && map.includes('kind:"spot"') && map.includes('locale:"en"'),
    '地图脚本不含预期的 B42 版本、地名或地下室信息');
  ensure(take('map.css',style).includes('.map-labels'), '地图样式中缺少地标规则');
  const raw = take('basement.js','/assets/'+basement);
  const coords = raw.match(/=\s*(\[\s*\[[\s\d.eE+,\]\[-]+\]\s*\])\s*;/)?.[1];
  ensure(raw.includes('BASEMENT_SPOTS') && coords && JSON.parse(coords).every(b =>
    Array.isArray(b) && b.length === 6 && b.every(Number.isFinite)), '地下室坐标数据格式变更');
  const roads = take('streets.json','/maps/'+version+'/streets/marks.json',tiles);
  ensure(Array.isArray(roads) && roads.length && roads.every(r=>
    r?.type === 'polyline' && typeof r.name === 'string' && r.name.trim() &&
    Array.isArray(r.points) && r.points.length > 1 &&
    r.points.every(p=>Number.isFinite(p?.x) && Number.isFinite(p?.y))), '街道数据格式变更');
  const privacy = take('privacy.html','/privacy/');
  ensure(/<h1[^>]*>\s*Privacy\s*<\/h1>/i.test(privacy), '隐私页标题缺失');

  const manifest = take('manifest.json','/items-data/manifest.json');
  const {dataVersion,assets,buildId,counts} = manifest;
  ensure(typeof dataVersion === 'string' && /^[\w-]{1,64}$/.test(dataVersion)
    && typeof buildId === 'string' && /^[\w-]{1,64}$/.test(buildId)
    && /^\/assets\/items(?:-[\w-]+)?\.js$/.test(assets?.js)
    && Number.isInteger(counts?.pages) && counts.pages > 0, '物品清单路径或版本号异常');
  const searchPath = '/items-data/'+dataVersion+'/search.en.json';
  const search = take('search.json',searchPath);
  ensure(Array.isArray(search) && search.length === counts.pages && search.every(r=>Array.isArray(r)
    && typeof r[0] === 'string' && /^[a-z0-9-]+$/i.test(r[0]) && typeof r[1] === 'string' && r[1].trim()),
    '物品英文索引和清单不匹配');
  const itemsJS = take('items.js',assets.js+'?v='+buildId);
  ensure(itemsJS.includes('input[data-search]'), '物品搜索脚本格式变更');

  function item(name, route, type) {
    const html = take(name,route);
    ensure(html.includes('rel="canonical" href="'+main+route+'"')
      && html.includes('items-body page-'+type)
      && html.includes('data-search-url="'+searchPath+'"')
      && html.includes(assets.js+'?v='+buildId),
      name + ' 的页面类型、地址或物品库版本不符');
  }
  item('items.html','/items/','hub');
  item('gas.html','/items/gas-can/','item');
  for (const slug of samples) {
    const category = slug === 'category-food';
    item('item-tests/'+slug+'.html',category ? '/items/category/food/' : '/items/'+slug+'/',
      category ? 'category' : slug === 'all' ? 'all' : 'item');
  }
  console.log('缓存校验通过，共 '+files.length+' 个文件。地图 '+version+'，物品库 '+dataVersion+
    '，物品索引 '+search.length+' 条，街道线段 '+roads.length+' 条。');
}

function safeDirectory(dir) {
  if (!existsSync(dir)) mkdirSync(dir);
  ensure(lstatSync(dir).isDirectory(),'缓存目录类型异常，未写入 '+dir);
}

function refresh() {
  const dir = mkdtempSync(join(root,'.fetch-'));
  const files = [], saved = [], changed = [];
  let retain = false;
  try {
    for (const sub of ['item-tests','previous','previous/item-tests']) mkdirSync(join(dir,sub));
    inspect(dir,true,files);
    safeDirectory(cache);
    safeDirectory(join(cache,'item-tests'));
    // 仅替换受管理的缓存文件，保留各词库生成的报告和其他调试资料。
    for (const file of files) {
      const dst = join(cache,file);
      ensure(!existsSync(dst) || lstatSync(dst).isFile(), '缓存目标不是普通文件 '+file);
    }
    try {
      for (const file of files) {
        const dst = join(cache,file);
        if (existsSync(dst)) {
          renameSync(dst,join(dir,'previous',file));
          saved.push(file);
        }
        renameSync(join(dir,file),dst);
        changed.push(file);
      }
    } catch (e) {
      try {
        for (const file of changed.reverse()) renameSync(join(cache,file),join(dir,file));
        for (const file of saved.reverse()) renameSync(join(dir,'previous',file),join(cache,file));
      } catch (restore) {
        retain = true;
        throw new Error('还原缓存失败。已保留备份 '+join(dir,'previous')+'。'+restore.message);
      }
      throw e;
    }
    console.log('已更新缓存，尚未重建汉化词库。');
  } finally {
    // 不递归删除目录。只清理自己创建的文件和已知空目录。
    if (!retain && dirname(dir) === root) {
      try {
        for (const file of files) for (const part of ['','previous']) {
          const p = join(dir,part,file);
          if (existsSync(p)) unlinkSync(p);
        }
        for (const sub of ['item-tests','previous/item-tests','previous','']) {
          const p = join(dir,sub);
          if (existsSync(p)) rmdirSync(p);
        }
      } catch (error) {
        console.warn('临时文件清理未完成。'+error.message);
      }
    }
  }
}

try {
  const args = process.argv.slice(2);
  if (args.length === 1 && args[0] === '--check') inspect(cache,false,[]);
  else if (!args.length) refresh();
  else throw new Error('仅支持 --check（离线核对）或不带参数（联网刷新）。');
} catch (error) {
  console.error('缓存检查或刷新中止。'+error.message);
  process.exitCode = 1;
}
