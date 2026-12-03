<div align="center">

<br>

<img src="docs/logo.svg" width="64" alt="衣序 YIXU">

# 衣序 YIXU

生成记录同步已修复 MySQL `OFFSET` 语法错误，继续保留最近200条；个人中心同步状态包含生成记录，失败保留本机队列并可重试。已有生成记录同步部署更新只需更新 API 和前台，无需额外迁移；验证见[账号说明](docs/accounts.md)。

后台“免费生图”可配置 OpenAI 兼容服务的 URL、Key、模型和每账号每日次数。登录用户默认使用免费服务，可切换自有服务；北京时间零点重置，成功一张扣一次，失败返还预占。升级与配置见[自托管手册](docs/self-hosting.md)。

自动生图提示词以姿势图指定动作与机位，人物图用于身份、服装图用于衣着；“减少误拦截”不再额外指定自然放松动作。深度图仍是通用模型的图片参考，不保证精确骨架控制。验证：`node tests/pose-guidance-regressions.js`。

生图所需的本站CDN参考图片（含深度图）通过同源素材路径读取，无需修改R2跨域配置；外站热链保持原地址，下载失败明确报错。运行条件见[自托管手册](docs/self-hosting.md)。验证：`node tests/material-download-regressions.js`。

工作台结果页采用居中紧凑布局，顶部直接继续编辑、重新生成和下载；底部区分生成结果、原图与参考素材。默认完整显示结果，按需开启居中对比，提示词入口常显。验证：`node tests/studio-result-regressions.js`。

工作台提示词独占编辑行，长文本自动换行、增高并可展开编辑；参数与参考入口分行，草稿和生成使用同一份文本。验证：`node tests/studio-composer-regressions.js`。

账号支持用户名密码注册、登录，以及可选的 Linux DO 授权登录与账号绑定。管理员在“登录设置”配置应用凭据后启用；升级需先执行数据库迁移。详见[账号说明](docs/accounts.md)。未接入的 Google、Apple 登录入口不展示。

绑定已有账号保留原18+审批与个人资料，首次Linux DO新账号仍需提交申请。后台用户改为单表分页及详情抽屉，支持账号/Linux DO身份、IP、创建日期和审批状态检索；记录注册IP、成功登录时间/IP/方式、浏览器及次数。历史IP不补造，升级先migrate并备份`pw_member_logins`。

游客个人中心桌面采用居中的紧凑两栏：左侧登录/注册，右侧纵排API、内容偏好和个人内容；输入标签常显，缩小插画及开关。验证：`node tests/account-guest-regressions.js`。

已登录个人中心采用最大1248px的居中设置布局、168px侧栏和56px头像；个人中心、账户安全、偏好设置、个人链接、我的素材分别切换内容页，仅当前页占据页面高度，手机端使用横向导航。API 状态位于个人中心，改密与 Linux DO 绑定位于账户安全，18+入口位于偏好设置，素材按需加载。验证：`node tests/account-member-regressions.js`、`node tests/account-oauth-regressions.js`。

顶部“我的”直接进入个人中心；收藏、最近浏览和生成记录改为个人区域内持续可见的二级导航，支持四语、手机端、键盘及浏览器前进后退。验证：`node tests/personal-navigation-regressions.js`。

18+素材默认隐藏且不可使用。登录后入口位于「我的 → 偏好设置 → 内容访问」，默认折叠；游客手机端先展开「系统设置」，顶栏不再展示18+按钮。必须登录、确认成年并经管理员批准，再由本人主动开启。本机年龄确认和历史记录不能绕过权限；后台支持批准、拒绝和撤销。升级须迁移数据库并重新发布，见[账号说明](docs/accounts.md)。

姿势与深度姿势采用同一敏感分类，历史漏标也受限；未开启18+时两库各显示98条普通素材，190条须审批并主动开启后使用。部署修复需重新发布目录和媒体权限索引。

**给绘画、摄影与 AI 生图准备的视觉参考库与浏览器创作台**

12 个精选图库 · 5,700+ 条参考素材 · 中英双语提示词 · 游客即用，可选账号同步。

[![上游演示](https://img.shields.io/badge/demo-posewear.pages.dev-ff2442?style=flat)](https://posewear.pages.dev/)
[![12 个素材库](https://img.shields.io/badge/libraries-12%20%C2%B7%205%2C700%2B-111111?style=flat)](#12-个素材库一览)
[![GitHub release](https://img.shields.io/github/v/release/atuizz/posewear?style=flat&color=111111)](CHANGELOG.md)
[![License: MIT](https://img.shields.io/badge/license-MIT-111111?style=flat)](LICENSE)
[![GitHub stars](https://img.shields.io/github/stars/atuizz/posewear?style=flat&color=111111)](https://github.com/atuizz/posewear/stargazers)

**[上游演示](https://posewear.pages.dev/)** · [核心亮点](#核心亮点) · [素材库一览](#12-个素材库一览) · [生图方式](#三种生图方式) · [本地运行](#本地运行) · [English](README.en.md) · [日本語](README.ja.md) · [Tiếng Việt](README.vi.md) · [更新日志](CHANGELOG.md)

<br>

<img src="docs/banner.jpg" alt="人像 + 姿势 + 服饰 = 成品" width="900">

<sub>上图为使用站内人像、姿势、服装作参考的 AI 生成示例；素材版权归原作者，详见文末「素材来源与许可」。</sub>

</div>

> [!NOTE]
> 衣序 YIXU 是基于 [PoseWear](https://github.com/atuizz/posewear) 的独立二开版本。下方原站链接仅为上游演示；本版本请使用 `npm start` 本地预览，尚未发布至新域名。

## 衣序二开布局

工作台风格、比例与数量使用统一的应用内浮层样式；比例/数量支持方向键、首尾键、确认、取消及外部关闭，并跟随四语、主题和屏幕边界。原比例/数量值继续用于草稿与真实生成。`node tests/studio-choices-regressions.js` 检查交互与布局，`--preview` 拍摄实际页面。

图库在顶栏下显示十二库直达链接和数量，当前项高亮，手机横向滚动；顶栏“素材库”直接返回本次会话中上次浏览的图库，不再显示分类下拉，当前库名称仅作标题。人像筛选及各库排序使用品牌红、圆角和深浅主题的站内下拉框，支持键盘、取消、外部关闭和真实状态同步。验证：`tests/library-navigation-regressions.js`、`tests/library-controls-regressions.js`。

全站导航统一为素材库、工作台、我的；≥1024px 共用78px顶栏，手机显示当前素材库。图库进入工作台后，“继续选参考”恢复搜索、筛选、排序与位置；工作台、生成记录和账号顶栏搜索打开命令面板。弹窗保持键盘互斥，手机预览与下载选择同步，离页或切回桌面关闭全屏。问题记录见 [全站动线与布局审查](docs/ui-flow-audit.md)，回归：`node tests/ui-flow-regressions.js`。

手机端按 `22-mobile-library.png`、`23-mobile-studio.png`、`24-mobile-account.png` 实现（≤1023px）：图库使用两列方图、真实分类/排序、卡片菜单与常驻选材栏；工作台提供创作设置、手机预览和参考画板切换，保留草稿、上传及生成结果；个人中心提供登录摘要、真实内容计数和可展开设置。会员与消息通知尚未接入，明确标注未开放并禁用。复用同一组语言、外观、18+及账号/API控件，缩放回桌面时归位。`node tests/mobile-ui-regressions.js` 验证六档尺寸、四语、往返、生成与错误恢复，`--preview` 生成真实目录截图。

灯箱、API 设置、命令面板、速写、图库搜索空态和年龄/隐私弹窗按 `16`–`21` 设计图实现。灯箱保留真实角度及折叠工具；命令入口保留创作草稿；速写首次默认每张2分钟；搜索建议来自当前可见目录。年龄确认与隐私说明独立打开，完整政策可在弹窗内展开，账号和本机保存规则不变。`node tests/ui-16-21-regressions.js` 检查九档视口、四语和主题，`--preview` 生成真实目录截图；`node tests/ui-16-21-state-regressions.js` 检查计时、失败、取消与状态恢复。

参考篮与素材选择器按 `14-tray.png`、`15-picker.png` 还原：通栏底部参考篮提供缩略图、加图、分类、折叠描述和快速生成；居中选择器提供六列方图、服装类型筛选、已选缩略图移除及上下完成按钮。保留真实目录、原始分类、跨库切换和工作台数量限制，支持四语、主题与手机布局。`node tests/reference-overlays-regressions.js` 验证布局和联动，`--preview` 拍摄真实本地页面。

工作台空白态 `#studio` 按 `07-studio-empty.png` 还原浅灰画布、原稿插图、并排选参考按钮及底部单行创作栏。风格菜单可展开完整设置；选材后切回参考画板，草稿与控件共用。`node tests/studio-empty-regressions.js` 覆盖八档宽度、四语与状态切换，`--preview` 生成本地实页截图。

工作台参考画板采用紧凑且有尺寸上限的卡片，显示真实素材名称和类别；少量参考居中，更多参考按四列排列并在画板内滚动，手机两列。顶部常显“添加参考”，已选卡片旁提供人物、服装、姿势、其他素材直达入口，底部添加按钮也显示文字和数量。保留手写提示词、视角、PNG导出、草稿、生成和历史；短屏可滚动至编辑区，提示词继续使用全宽多行布局。`node tests/studio-board-regressions.js` 检查八档宽度、四语、连续添加、焦点和真实生成参数，`--preview` 拍摄本地目录页面。

工作台生成结果按 `09-studio-result.png` 还原：顶部下载／打包／重来／当原图与对比操作，居中大图和可拖动分隔线，底部原图、结果、参考缩略图及返回编辑入口。单张结果也保留缩略图栏；支持四语、主题与手机布局。`node tests/studio-result-regressions.js` 验证八档宽度与操作，`--preview` 使用本地预览和测试图片核对结果页。

最近浏览 `#recent` 按 `06-recent.png` 还原顶栏、标题右侧清空、四列横图和“参考图／浏览时间／更多”底栏。按真实浏览顺序排列，保留搜索、详情、收藏、入篮、移除和撤销；手机两列，支持四语与深色。`node tests/recent-regressions.js` 验证八档宽度、菜单和记录同步，`--preview` 通过真实浏览生成截图。

收藏页采用最大1280px的居中布局、紧凑操作和四列图片（平板三列、手机两列）。分类取真实收藏的人物、服饰、姿势、环境与物件，隐藏没有内容的分类；空收藏提供“浏览素材库”和“导入收藏”，导出/清空在空态禁用。保留搜索、详情、复制、入篮、备份、撤销、账号隔离和18+权限。`node tests/favorites-regressions.js` 验证八档、四语及交互，`--preview` 拍摄真实页面。

场景库 `#scene` 按 `04-library-scene.png` 还原紧凑顶栏、分类标签、推荐排序与五列横图。卡片显示真实图片数；“其他”保留分类、系列和机位筛选，详情、收藏、复制与入篮继续可用。支持中英日越、主题与手机两列。`node tests/scene-library-regressions.js` 验证八档宽度与交互，`--preview` 拍摄真实本地页面。

人像库 `#portrait` 复用深度姿势库的标题、副标题、紧凑工具栏与首行类型筛选；更多筛选提供其余条件与网格/列表切换。保留六列竖图和浮动选材条，确认“加入篮子”才写入参考篮。筛选来自真实字段与提示词。`node tests/portrait-library-regressions.js` 覆盖八档宽度、四语及交互，`--preview` 拍摄真实本地页面。

姿势库复用深度姿势库的紧凑工具栏、常驻系列筛选和组数/图片数展示；批量、排序、速写与随机操作常显，保留六列图片与共享顶栏。数量与图片来自真实目录。运行 `node tests/pose-library-regressions.js` 验证八档布局，使用 `--preview` 拍摄已启动的本地页面。

姿势与深度姿势卡片都常显真实名称和说明，手机继续显示名称与分类；长名称省略显示，避免与相邻卡片重叠。

服装库 `#costume` 复用公共标题、副标题和紧凑工具栏；分类首行常驻，服装分组、色卡与类型收进“更多筛选”，随机与批量操作常显。保留五列方图、底部星形收藏、复制、选材和试穿。运行 `node tests/costume-library-regressions.js` 检查八档宽度、四语及交互，使用 `--preview` 拍摄本地预览。

顶部导航与完整宽度图库，图库提供十二库直达链接，顶栏可直接返回图库；正文标题、筛选和图片网格对齐。选材后只显示底部紧凑参考条。工作台采用全宽画布与底部创作输入区，详细选材与高级参数按需展开。示例默认收起，展开后完整平铺。手机可切换「创作设置／预览」。前台视觉已按设计稿统一美化（品牌红点缀、卡片圆角与浮层层次），行为与四语／主题偏好保持兼容。

主流程：先在图库选择参考，加入参考篮，再点击「去创作」编辑和生成。「继续选参考」会保留上传照片、手写提示词和参数，并恢复浏览位置；快速生成在参考篮中折叠为可选项。

[设计与兼容说明](DESIGN.md) · [YIXU preview](docs/yixu-workspace.png)

![YIXU workspace](docs/yixu-workspace.png)

---

生成记录 `#history` 按 `10-history.png` 还原五列横图、统计与批量工具栏，支持筛选、下载、复制、详情、重新生成及删除撤销。统计来自当前账号的本机记录，沿用最近 200 条上限；支持四语、深色与手机两列。无记录时使用与收藏页一致的居中限宽布局、页面标题和紧凑空状态卡片，提供线性图标、普通字号提示及打开工作台入口，隐藏批量工具栏；修正工作台误选中下划线，读取失败仍显示错误与重试。`node tests/history-regressions.js` 验证八档宽度与操作，`--preview` 使用隔离的测试记录生成本地截图。

## 核心亮点

### 画师级参考检视台 · 线稿 × 深度图实时卷帘对比

<p align="center">
  <img src="docs/lightbox.jpg" alt="画师级大图检视台：姿势线稿与深度图同视角卷帘对比与构图参考线" width="900">
</p>

每一套姿势都配有同动作、同机位的**线稿**与**深度图**。在卡片上点编号即可原地翻面；点开大图后，底部浮动检视工具栏内置绘画常用核查工具：

- **`Z` / 双击画面**：2× 细节缩放并自由拖拽查看衣纹、手势与关节透视
- **`H` 镜像翻转**：一键水平镜像，核对人体重心与左右对称
- **`G` 构图参考线**：在三分构图线、中心红轴与四分比例线之间循环切换
- **`B` 灰度明度检查 & 自动取色板**：一键切灰度核对黑白素描明度关系，彩色参考图自动提取 5 枚实拍主色 `#HEX`（点击即复制）
- **`V` 透视对比**：线稿与深度图同视角实时卷帘叠加，立体体积一目了然

---

### 自由混搭创作工作台 · 序号画板与一键试穿

<p align="center">
  <img src="docs/yixu-studio.png" alt="衣序创作工作台：全宽画布与底部创作输入区" width="900">
</p>

<table>
  <tr>
    <td width="33.3%" valign="top">
      <img src="docs/home.jpg" alt="服装库与颜色色卡筛选"><br>
      <b>色卡快筛 × 双语提示词</b><br>
      <sub>服装与动画服装支持色卡视觉快筛；单条与组合复制自动附带精确视角直链。</sub>
    </td>
    <td width="33.3%" valign="top">
      <img src="docs/dark.jpg" alt="深色模式与悬浮创作台"><br>
      <b>深色画布 × 悬浮创作台</b><br>
      <sub>随逛随加不打断浏览，在底部浮层里直接编辑提示词、选比例并出图。</sub>
    </td>
    <td width="33.3%" valign="top">
      <img src="docs/mobile.jpg" alt="移动端浏览与翻面"><br>
      <b>移动端原生适配</b><br>
      <sub>触屏翻面、切视角、选材、生成与查看历史记录在手机上同样顺手。</sub>
    </td>
  </tr>
</table>

<table>
  <tr>
    <td width="50%" valign="top">
      <b>画板序号对齐提示词 · 一键导出拼图 PNG</b><br>
      参考画板为每张参考图标注发送序号（<code>1 / 2 / 3</code>）与当前机位，与提示词中的 <code>image 1 / 2 / 3</code> 一一对应；支持「换一组」抽卡、一键清空并撤销，还可直接<b>导出高分参考拼图 PNG</b>，方便发给 Midjourney / Kling / PureRef 或与团队分享。
    </td>
    <td width="50%" valign="top">
      <b>全屏速写定时练习（Gesture Studio）</b><br>
      基于当前筛选结果进入无干扰全屏定时练习，支持 <code>30s / 60s / 2m / 5m</code> 计时与 <code>5 / 10 / 20 / 无限</code> 张数、可选柔和提示音、镜像 / 参考线 / 灰度 / 线稿深度切换，结束后自动生成可点击回溯的练习回顾接触表。
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <b>本地生成记录与参考溯源</b><br>
      所有成图存在本机浏览器 IndexedDB，支持按模式（试穿 / 生图）筛选与关键词搜索提示词/模型，大图侧栏自动列出本次所用的全部参考图并可点击回溯原条目，支持单张下载与批量 ZIP 打包。
    </td>
    <td width="50%" valign="top">
      <b>全局命令面板（⌘K）× 快捷选择器</b><br>
      任意页面按 <code>⌘K</code> / <code>Ctrl+K</code> 模糊检索并直达 12 个图库、工作台、速写计时器与外观/语言切换；工作台选择器支持分类快筛、「仅看收藏」与拖拽上传人物/服装图。
    </td>
  </tr>
</table>

---

## 12 个素材库一览

| 分组 | 素材库 | 规模 | 特点 |
| :--- | :--- | :---: | :--- |
| **姿态** | 姿势 · 深度姿势 | `288` × 2 | 同动作同机位成对联动，多拍摄角度，支持卡片原地翻面与灯箱卷帘对比 |
| **人物造型** | 人像 · 表情 · 发型 | `1,499` / `95` / `122` | CC0 虚构人像脸模、ICT-FaceKit 情绪强度分级、多发色变体热链参考 |
| **服饰** | 服装 · 动画服装 · 历代服饰 | `1,407` / `1,760` / `57` | 支持真实色卡与单品筛选，覆盖日常穿搭、动画造型与历代传统服饰 |
| **环境与物件** | 场景 · 光影 · 道具 · 家具 | `64` / `50` / `32` / `41` | 机位/视角可选，补全构图背景、布光氛围与手持/陈设细节 |

---

## 三种生图方式

| 方式 | 适用场景 | 说明 |
| :--- | :--- | :--- |
| **云端 API Key** | 开箱即用，支持最强多图编辑模型 | 填 OpenAI、Gemini、豆包 Seedream 密钥，或任意兼容 OpenAI / Gemini / xAI 协议的中转。支持浏览器直连或本站代理转发，自定义中转支持 `http` / `https` 与任意端口。 |
| **本机引擎** | 隐私优先、零 API 费用 | 直连本机 **ComfyUI** 或 **stable-diffusion.cpp**（`sd-server`），图片不出本机；ComfyUI 支持内置单图与自定义多图 API 工作流。[配置说明 →](docs/local-engines.md) |
| **AI 智能体（MCP）** | 交给 Codex / Claude 等智能体自动挑图 | 仓库内置只读 stdio MCP 服务与选图 Skill，智能体可自主检索 12 个图库、挑选精确机位并组装带图链的提示词。[MCP 接入文档 →](mcp/README.md) |

```sh
# 10 秒接入本地 MCP（以 Codex 为例）
codex mcp add posewear -- node "$PWD/mcp/server.mjs"
```

> 接好后直接提问即可：「找一个侧面的坐姿，配一套春装，给我提示词和参考图链接。」

---

## 本地运行

需要 **Node.js 24、Go 1.27.4+**；游客预览无需数据库，账号和后台使用 MySQL + Redis：

```sh
git clone https://github.com/atuizz/posewear.git
cd posewear
npm ci
npm start
```

启动后访问本地预览地址 `http://127.0.0.1:8787/`。浏览、收藏与复制均无需账号和密钥；首次打开自动加载公开目录，图片按需加载。

- **可选账号**：用户名＋密码注册登录，无需邮箱；游客继续使用原有功能
- **个人中心**：游客页提供账号、API、内容外观和个人内容四区；已登录页使用居中的紧凑侧栏、账号资料与同步状态、API 状态、偏好和个人链接。主题与语言共享设置，注册时间来自真实账号，保留改密、退出、导入与同步错误重试；API 已配置不代表已验证网络连接。登录后同步收藏、参考组合和偏好，API Key 加密保存到账号；Google／Apple 尚未接入。
- **我的素材**：人物、服装和姿势上传需登录，保存到账号并跨设备复用，仅本人可使用；管理员可查看、下载和禁用。JPG/PNG/WebP自动生成统一WebP缩略图/预览图，原图保留，资料沿用现有格式并可编辑，姿势单图使用一个angles视角。用户移除后后台仍保留。图片存服务器私有媒体卷，部署须执行migrate并更新前后台；旧本机上传不自动迁移。
- **生成记录同步**：登录账号的生成图片、参考图和参数自动跨设备同步，含原账号本机记录迁移、删除/撤销及离线待同步队列；保留最近200条，失败可见并可重试。游客生成记录和浏览记录仍在本机，清除浏览器数据不删除云端账号数据。服务器备份须包含`pw_generation_history`与`history-media`。验证：`node tests/history-sync-regressions.js`。

账号和后台需先配置 MySQL、Redis 与环境密钥，再运行迁移及初始化。见 [Go 自托管部署](docs/self-hosting.md) 和 [账号接口](docs/accounts.md)。

<details>
<summary><b>常用快捷键速查</b></summary>

| 快捷键 | 作用 |
| :---: | :--- |
| `⌘K` / `Ctrl+K` | 打开全局命令面板（跳转图库、搜索、启动速写、切换外观） |
| `/` | 聚焦搜索框 |
| `R` | 随机挑一个参考 |
| `T` | 切换深浅外观（图库与灯箱内均可用） |
| `L` | 切换素材描述语言（中 / 英） |
| `1` – `9` | 快速切换栏目 |
| `←` `→` / `↑` `↓` | 大图：切换上一张 / 下一张、切换拍摄角度 |
| `Z` / `H` / `G` / `B` / `V` | 大图：2× 缩放 / 镜像翻转 / 构图参考线 / 灰度明度检查 / 线稿深度卷帘对比 |
| `Space` | 速写练习：暂停 / 继续倒计时 |
| `F` / `A` / `C` / `S` | 大图：收藏 / 加入组合 / 复制描述 / 复制分享链接 |
| `Esc` | 关闭灯箱、速写练习、命令面板或弹窗 |

</details>

---

## 开发与测试

**原生 JS 前台 + Gin-Vue-Admin（Go / Vue 3）+ MySQL / Redis + R2**。构建、图片、SEO 与素材工具全部使用 Go，不依赖 Python。Linux Docker 同域自托管，后台编辑后手动发布。详见 [部署手册](docs/self-hosting.md)。新增 GVA 部分保留 [Apache-2.0 许可](backend/LICENSE.upstream)。

```sh
# 离线回归（无需素材档案与外部网络）
npm run test:offline

# 完整全站回归（配合本地预览或 staging 目录）
npm test
```

当前发布版本 **v1.4.0**（2026-11-25）· [查看全部更新日志](CHANGELOG.md)

---

## 素材来源与许可

代码、界面文案与构建脚本采用 [MIT](LICENSE) 许可：自部署、二次开发、打包客户端或商业运营均欢迎，**唯一条件是不要使用 PoseWear 名称、不要冒充官方项目并注明来源**。

图片素材的版权与代码许可独立——下表部分上游图库不允许商用或再分发，商用前请自行向原作者确认授权，后果自负。

| 素材库 | 来源与授权说明 |
| :--- | :--- |
| 姿势、深度姿势、服装、动画服装 | ギア / [@giaaibusi](https://x.com/giaaibusi) — 商用与转载前请联系原作者。[线稿](https://ai-pose-gallery.pages.dev/) · [深度图](https://ai-pose-depth-gallery.pages.dev/) · [服装](https://ai-costume-gallery.pages.dev/) · [动画服装](https://ai-costume-anime-gallery.pages.dev/) |
| 人像 | @agi_aibusi 虚构 AI 人像（CC0）；原作者希望避免原样批量转载。[AI Portrait Gallery](https://ai-portrait-gallery.pages.dev/) |
| 发型与部分动画服装 | たき AI / CharaDB — 标签 CC0，图片经原站热链加载。[CharaDB](https://charadb-2fi.pages.dev/) |
| 表情 | WaveSpeed AI Emotion Gallery；头模为 ICT-FaceKit（© USC Institute for Creative Technologies，MIT） |
| 历代服饰、场景、光影、道具、家具 | Shisei / wquguru（CC0 1.0） |

<div align="center">

<br>

<sub>灵感来自 <a href="https://github.com/wzc520pyfm/gen-ai-pose-image">gen-ai-pose-image</a> 与 <a href="https://github.com/paipiange/nvzhuang">nvzhuang</a>，谨致谢意。</sub>

</div>
