# 复测说明

已生成的浏览器扩展可直接安装。下述命令仅供维护者在项目根目录复测。

- `node 测试/check.mjs` 使用 Node.js 内置模块，检查扩展配置、脚本语法、网址权限、地图名称、物品链接、搜索及动态文本。
- 完整复测需在本机安装 Chrome、Edge 和 Node 版 Playwright，已有的 Codex Node 运行环境也能被测试脚本识别。先运行 `node 词库更新工具/build.mjs --online` 建立公开文本缓存，已有缓存可选择 `--offline`。
- 下列脚本使用独立的临时浏览器配置和浏览器调试管道加载扩展。不会接入日常使用中的浏览器。离线样本测试去除脚本及网络依赖，检查页面中文和物品 ID。在线交互测试仅允许两个原站域名的 GET 请求，因而无法验证真实登录、邮件、反馈提交、付款和跨设备共享。关闭定位预览时可能出现视频请求取消的提示。

```powershell
node 测试/samples.mjs chrome
node 测试/samples.mjs edge
node 测试/live.mjs chrome
node 测试/live.mjs edge
node 词库更新工具/report.mjs
```

测试在项目的 `.cache` 下生成运行记录和截图。重新生成检查报告时，仅采纳晚于最后一次修改扩展文件且通过测试的结果。
