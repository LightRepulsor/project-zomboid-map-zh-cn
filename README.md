# 僵尸毁灭工程 B42 互动地图简体中文扩展

为 [Project Zomboid Map](https://projectzomboidmap.com/) 和 [物品库](https://projectzomboidmap.com/items/) 提供简体中文界面、地点标注、街道名和中文搜索。支持 Chrome 与 Edge，使用 Manifest V3。

## 安装

1. 选择 **Code → Download ZIP**，将压缩包完整解压到长期保留的目录。
2. 在浏览器地址栏打开 `chrome://extensions/` 或 `edge://extensions/`，开启开发者模式。
3. 选择「加载已解压的扩展程序」，选中含有 `manifest.json` 的 [浏览器扩展](./浏览器扩展/) 文件夹。
4. 刷新地图，在搜索框试试「马镇」「玫瑰镇消防局」或「水瓶」。点击扩展工具栏图标可以切换中英文。

词库和检索在本机运行，地图和原站服务需要联网。扩展保留游戏原画、物品 ID 与坐标，不调用外部翻译服务。原站账号、存储和定位功能遵循[站点隐私说明](https://projectzomboidmap.com/privacy/)。

## 维护

安装时无需构建。开发者可使用 Node.js 20 或更高版本运行 `node 测试/check.mjs` 检查扩展。重建词库还需要本机游戏的简中与英文语言文件。

- [安装、用法与词库更新](./安装使用说明.md)
- [汉化检查报告与抽样范围](./汉化检查报告.md)
- [浏览器测试说明](./测试/README.md)

本项目是非官方个人汉化工具。地图、游戏内容和商标归各自权利人所有。仓库不包含地图瓦片、游戏存档或网站镜像。
