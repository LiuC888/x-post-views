# X 帖子浏览量

在 X 网页版的帖子操作栏中补显示浏览量。适用于首页、个人主页、搜索结果和帖子详情等使用标准帖子卡片的页面。把鼠标停在数字上可以查看平台返回的完整计数。

[下载最新版](https://github.com/LiuC888/x-post-views/releases/latest)

## Chrome 扩展

1. 从 Release 下载 Chrome 扩展 ZIP，解压到固定目录。
2. 在地址栏打开 `chrome://extensions`，开启右上角的 **开发者模式**。
3. 点击 **加载已解压的扩展程序**，选择含有 `manifest.json` 的解压目录。通过源码安装时，选择本项目的根目录。
4. 刷新 [X 首页](https://x.com/home) 或已打开的 X 标签页。

升级已有安装时，可以把新版 ZIP 解压到原安装目录并覆盖文件。在 `chrome://extensions` 点击本扩展的 **重新加载**，然后刷新 X。

## 油猴（Tampermonkey）

1. 安装 [Tampermonkey](https://www.tampermonkey.net/)。
2. 在 `chrome://extensions` 打开 Tampermonkey 的 **详细信息**，开启 **允许运行用户脚本**。如果使用较旧版本的 Chrome，可在扩展页面开启 **开发者模式**。 [Tampermonkey 官方说明](https://www.tampermonkey.net/faq.php?locale=zh_CN&q=Q209)
3. 从 Release 下载 `x-post-views.user.js`。在 Tampermonkey 管理面板新建脚本，或打开已有的「X 帖子浏览量」脚本，将文件内容完整粘贴进去并保存。
4. 刷新已打开的 X 标签页。Chrome 扩展和油猴脚本任选一种即可。

## 数据来源

脚本仅在 `x.com` 和 `twitter.com` 运行，从当前网页已收到的帖子响应或页面上的可访问性标签读取浏览量。它在浏览器内处理数据，且无额外网络请求、后台进程、持久化数据或 Cookie 读取。原生数字已显示时会自动跳过。X 未提供计数的帖子不会补上数字。如果只有平台提供的缩写，悬停也会保留该缩写。

## 从源码打包

在项目根目录运行 `python package.py`。Chrome ZIP 和油猴脚本会输出到 `dist/`，两者使用同一份 `post-views.js`。
