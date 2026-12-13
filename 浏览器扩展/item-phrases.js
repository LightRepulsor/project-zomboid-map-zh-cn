/* 只接受物品库的单个文本节点，不改 HTML、物品 ID、数值和链接。 */
(() => {
  'use strict';
  const state = globalThis.PZZH;
  const dict = state.items.dict;
  const get = s => Object.hasOwn(dict, s) ? dict[s] : null;
  const term = s => get(s) ?? s;
  const list = s => s.split(/,\s*/).map(term).join('、');

  state.itemPhrase = text => {
    const exact = get(text);
    if (exact) return exact;
    let m;
    if ((m = text.match(/^(.+): Project Zomboid Build ([\d.]+) item stats, crafting and loot$/))) {
      return term(m[1]) + '｜《僵尸毁灭工程》B' + m[2] + ' 物品属性、制作与获取地点';
    }
    if ((m = text.match(/^(.+) items in Project Zomboid Build ([\d.]+) \(([\d,]+)\)$/))) {
      return term(m[1]) + '类（' + m[3] + '）｜《僵尸毁灭工程》B' + m[2];
    }
    if ((m = text.match(/^([\d,]+) (.+) items? in Project Zomboid Build ([\d.]+)\. Open an item for its full stats, recipes and loot places\.$/))) {
      return '《僵尸毁灭工程》B' + m[3] + ' 共有 ' + m[1] + ' 种“' + term(m[2]) + '”类物品。点击物品可查看完整属性、配方和获取地点。';
    }
    if ((m = text.match(/^Data version ([\w.-]+)$/))) return '数据版本 ' + m[1];
    if ((m = text.match(/^([\d,]+) items?$/))) return m[1] + ' 种物品';
    if ((m = text.match(/^([\d,]+) more$/))) return '另有 ' + m[1] + ' 项';
    if ((m = text.match(/^Show all ([\d,]+)$/))) return '显示全部 ' + m[1] + ' 项';
    if ((m = text.match(/^(\d+) versions of this item share the same stats and differ only in looks\.$/))) return '这件物品有 ' + m[1] + ' 种款式，属性相同，只有外观不同。';
    if ((m = text.match(/^(\d+) versions of this item share the name\. The columns show what differs\.$/))) return '共有 ' + m[1] + ' 种同名物品，差异见下表。';
    if ((m = text.match(/^Placed in (\d+) of the annotated map stashes\.$/))) return '在 ' + m[1] + ' 处带注释的地图所示藏匿点可以找到。';
    if ((m = text.match(/^(\d+) in (\d+)$/))) return m[1] + '/' + m[2];
    if ((m = text.match(/^(\d+(?:\.\d+)?) (day|days|hour|hours|min|minutes?|seconds?|sec|uses?|pages?)$/))) {
      return m[1] + ' ' + ({ day:'天', hour:'小时', min:'分钟', minute:'分钟', second:'秒', sec:'秒', use:'次', page:'页' })[m[2].replace(/s$/, '')];
    }
    if ((m = text.match(/^(.+) \(Levels? (\d+)(?: to (\d+))?\)$/)) && get(m[1])) return get(m[1]) + '（' + m[2] + (m[3] ? ' 至 ' + m[3] : '') + ' 级）';
    if ((m = text.match(/^Zones: (.+)$/))) return '区域：' + list(m[1]);
    if ((m = text.match(/^(\d+(?:\.\d+)?) \(([^()]+)\)$/))) return m[1] + '（' + list(m[2]) + '）';
    if ((m = text.match(/^(\d+(?:\.\d+)?) (any )?(.+)$/)) && get(m[3])) return m[1] + ' ' + (m[2] ? '任意' : '') + get(m[3]);
    if ((m = text.match(/^as ([a-z][\w-]*)$/)) && get(m[1])) return '用作' + get(m[1]);
    if ((m = text.match(/^Restores ([\d.]+) hunger\.$/))) return '缓解 ' + m[1] + ' 点饥饿。';
    if ((m = text.match(/^Known automatically at (.+) (\d+)$/))) return term(m[1]) + '达到 ' + m[2] + ' 级后自动习得';
    if ((m = text.match(/^Requires (.+)$/))) return '需要' + term(m[1]);
    if ((m = text.match(/^More in (.+)$/))) return '更多' + term(m[1]) + '类物品';
    if ((m = text.match(/^(.+) ([\d.]+)$/)) && get(m[1])) return get(m[1]) + ' ' + m[2];
    if (text.includes(', ') && text.split(', ').every(get)) return list(text);
    return null;
  };
})();
