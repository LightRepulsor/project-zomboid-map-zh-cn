'use strict';
// The state is global to the extension. A refresh only happens in the requesting tab.
async function paint(enabled) {
  await chrome.action.setBadgeBackgroundColor({ color: enabled ? '#176958' : '#454c52' });
  await chrome.action.setBadgeText({ text: enabled ? '中' : 'EN' });
  await chrome.action.setTitle({ title: enabled ? '切换到英文并刷新地图' : '切换到简体中文并刷新地图' });
}
chrome.storage.local.get({ enabled: true }).then(({ enabled }) => paint(enabled));
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.enabled) paint(changes.enabled.newValue !== false);
});
chrome.action.onClicked.addListener(async tab => {
  if (!tab.id) return;
  // Only matching documents contain a receiver, so no tabs or scripting permission is needed.
  try { await chrome.tabs.sendMessage(tab.id, { type: 'pz-zh-toggle' }); } catch {}
});
