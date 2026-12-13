import {readFileSync,writeFileSync,existsSync,statSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
const base=fileURLToPath(new URL('../',import.meta.url));
const file=name=>join(base,'.cache',name);
const read=name=>readFileSync(file(name),'utf8');
const parse=name=>JSON.parse(read(name+'.json'));
const ui=parse('ui-coverage'),p=parse('places-coverage'),i=parse('items-coverage');
const m=parse('manifest'),a=i.抽样;
if(!a)throw Error('请先运行 items.mjs --audit');
const version=read('map.js').match(/["']maps\/(b42\.[\d.]+(?:-[\w-]+)?)["']/)?.[1];
const date=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Hong_Kong'});
const clean=arr=>arr.length?arr.map(s=>'- '+String(s).replace(/[<>]/g,'')).join('\n'):'无';
const report=[
  '# B42 互动地图简体中文汉化检查报告',
  '',
  date+' · 地图 '+version+' · 物品库 '+i.网站游戏版本+'（'+m.dataVersion+'）',
  '',
  '## 全量索引核对',
  '',
  '| 项目 | 已匹配 | 基数 |',
  '|---|---:|---:|',
  '| 地图界面语言键 | '+ui.界面已匹配键数+' | '+ui.界面语言包总键数+' |',
  '| 地图首页和隐私页独立文本 | '+ui.静态页已匹配文本数+' | '+ui.首页及隐私页文本数+' |',
  '| 地名、地点类别和道路名称 | '+p.已译名称+' | '+(p.地名及地点类别+p.独立街道名)+' |',
  '| 物品页面名称 | '+i.已译物品名+' | '+i.物品页面+' |',
  '| 物品分类 | '+i.已译分类+' | '+i.物品分类+' |',
  '',
  '地图包含 '+p.地图点位+' 个地点、'+p.地下室候选点+' 个地下室候选入口和 '+p.街道线段+' 段道路。'+p.独立街道名+' 个不同街名按位置归并成 '+p.街道检索结果+' 条可定位道路，共计 '+p.可搜索坐标+' 行坐标。地下室以实际存档为准。',
  '',
  '站点清单包含 '+m.counts.items+' 条底层物品记录，对外提供 '+i.物品页面+' 个检索页面。同名物品可能共用页面。用本机中英词库配对 '+i.游戏中英物品ID配对数+' 个 ID 和 '+i.游戏中英配方键配对数+' 个配方键，'+i.含不同简中变体的同名页面+' 个物品页面有多种简中变体。优先采用官方译文，另补站点专用名、街名、俗称和通用名。',
  '',
  '## 物品内容抽样',
  '',
  '样本共 '+a.网页数+' 页，包括 '+a.物品详情页数+' 个详情页和物品库首页、分类页、总索引。按源文去重，排除纯数字、程序 ID、语言自称和字母索引。以下统计有重叠。',
  '',
  '| 样本 | 已匹配 | 基数 |',
  '|---|---:|---:|',
  ...['全部可译文本','属性名','配方名','刷新来源'].map(k=>'| '+k+' | '+a[k].匹配+' | '+a[k].去重总数+' |'),
  '',
  '名称匹配表示词库中有译文。站方列出的 '+i.网站清单配方数+' 条配方及全部物品详情没有逐一实机核对。尚未验证的页面和组合文本仍可能漏译。译名可能随游戏或站点版本变化。',
  '',
  '## 未匹配清单',
  '',
  '### 地图与静态页面',
  clean([...ui.未匹配界面键,...ui.未匹配静态文本,...ui.未检查页面,...p.未译清单]),
  '',
  '### 物品与抽样详情',
  clean([...new Set([...i.未译物品名,...i.未译分类名,...a.全部可译文本.未匹配,...a.属性名.未匹配,...a.配方名.未匹配,...a.刷新来源.未匹配])]),
  '',
  '### 有意保留的内容',
  '原画和贴图内英文、语言菜单中各语种的自称、专有品牌、工具名、外部网站、缩写、路径、物品 ID、快捷键、坐标、人物名、个人输入和第三方嵌入内容。同译名搜索候选会附英文原名供区分。',
  '',
  '## 浏览器验证',''
];
const dir=join(base,'浏览器扩展');
const changed=Math.max(...readdirSync(dir).map(f=>statSync(join(dir,f)).mtimeMs));
let testList='';
for(const name of ['chrome','edge']){
  const src=name+'-test',sample=name+'-samples';
  if(!existsSync(file(src+'.json'))||!existsSync(file(sample+'.json')))continue;
  const live=parse(src),local=parse(sample);
  if(!live.complete||!live.tiles||live.errors.length||local.errors.length||local.missing.length||
     Math.min(statSync(file(src+'.json')).mtimeMs,statSync(file(sample+'.json')).mtimeMs)<changed)continue;
  const title=name==='chrome'?'Chrome':'Edge';
  report.push('- **'+title+' '+live.version+'** 通过 '+live.tests.length+' 组原站测试。另在临时浏览器配置下离线载入 '+local.pages+' 份 HTML 样本，核对了 '+local.linkedItems+' 处物品链接显示和详情页复制字段。');
  testList=live.tests.join('、');
}
if(testList)report.push('','实测项目包括'+testList+'。');
else report.push('本轮重建后没有对应版本的完整浏览器复测记录。');
report.push('','交互测试使用新建临时配置并限制外部请求。账号、反馈和 GPS 仅检查弹窗与操作界面，没有发送邮件或表单、连接个人存档或测试账号间实时同步。','',
  '## 数据来源','','[原站地图](https://projectzomboidmap.com/) · [物品库](https://projectzomboidmap.com/items/) · [隐私说明](https://projectzomboidmap.com/privacy/) · 本机游戏 EN 与 CN 语言文件','');
writeFileSync(join(base,'汉化检查报告.md'),report.join('\n'),'utf8');

