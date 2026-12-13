// Uses only Node built-ins and the Windows-provided curl.exe for an explicit online refresh.
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {readFileSync,writeFileSync,existsSync,statSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const base=fileURLToPath(new URL('../',import.meta.url));
const tool = name=>join(base,'词库更新工具',name+'.mjs');
const mode=process.argv[2]||'--offline';
if(!['--online','--offline'].includes(mode)) throw Error('请使用 --online 或 --offline');
function run(path,...args){
  execFileSync(process.execPath,[path,...args],{cwd:base,stdio:'inherit',windowsHide:true});
}
const dicts=['ui','places','items'].map(s=>join(base,'浏览器扩展',s+'.js'));
const before=Array.from(dicts,p=>existsSync(p)?readFileSync(p):null);
try {
  const trans=process.env.PZ_TRANSLATE || join(process.env.PZ_GAME_DIR || process.env.PZ_GAME ||
    'D:/Steam/steamapps/common/ProjectZomboid','media/lua/shared/Translate');
  if(!existsSync(join(trans,'CN','ItemName.json')))throw Error('未找到游戏简中词库，请先设置 PZ_GAME_DIR。');
  if(mode==='--offline' && !existsSync(join(base,'.cache','index.html')))throw Error('缺少缓存，首次重建请使用 --online。使用扩展本身不需要重建。');
  run(tool('fetch'),...(mode==='--online'?[]:['--check']));
  run(tool('ui'));run(tool('places'));run(tool('items'),'--audit');
  for(const p of dicts)if(statSync(p).size<1000)throw Error('生成的词库过小，请核对站点格式。');
  run(join(base,'测试','check.mjs'));
  run(tool('report'));
  console.log('词库已重建。请在浏览器扩展管理页重新加载扩展，再刷新地图。');
} catch (e) {
  // Preserve the known working version if the site schema or game vocabulary has changed.
  for(const [i,p] of dicts.entries()){
    if(before[i]&&(!existsSync(p)||!before[i].equals(readFileSync(p))))writeFileSync(p,before[i]);
  }
  console.error('重建中止，原有扩展词库已保留。'+e.message);
  process.exitCode=1;
}

