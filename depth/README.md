# 深度姿势素材包

每个子目录是一个包，里面要有 `manifest.json`。Go assets 包在构建时读取这些包，生成前端用的 `depths.json`。页面只使用构建结果里的地址，不关心图片是热链还是本站文件。

## 现在：gia-depth（热链）

`source` 为 `hotlink`。`base` 是原站地址，条目里的 `サムネ` / `原寸` 是相对路径，拼在 `base` 后面。

构建不会下载、复制或改写任何图片。热链包里也不能放图片文件，避免把原站图片带进仓库或 `dist/`。

原站：<https://ai-pose-depth-gallery.pages.dev/>  
作者：ギア <https://x.com/giaaibusi>  
本站只做非官方汉化索引。

## 以后换成自己的渲染

1. 新建 `depth/packs/<名字>/`，或改现有包的 `manifest.json`。
2. 把 `source` 改成 `local`，图片按条目里的相对路径放在包目录里。
3. 再运行 `node scripts/go.mjs build --raw /absolute/path/to/assets-raw`。本地文件会复制到 `dist/d/<包名>/`，页面改为引用本站地址。
4. `gatedLines` 列出额外受限系列（日文原名）。所有姿势/深度姿势还共用基础规则：双人互动、全身·性感，以及挤胸·乳沟、性感·大胆分类均受限；缺少`a`标记或`a:false`不能解除限制。登录、确认成年并经管理员批准后仍须主动开启18+。

冻结快照保留来源原始数据，运行时由Go `assets.Adult`和前台/预览/MCP共用的`content-access.js`补判权限。当前288个深度姿势中，190个受限、98个普通条目。原始数据生成时同步写入`a:1`，发布后受限目录与本站媒体必须经会话鉴权。

换源时只改包，不必改前端。
