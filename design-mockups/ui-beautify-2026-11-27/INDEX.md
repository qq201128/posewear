# 衣序 YIXU 前台美化 UI 设计稿

生成时间：2026-11-27  
模型：`gpt-image-2` @ `https://www.gptapis.xyz`  
目录：`design-mockups/ui-beautify-2026-11-27/images/`

视觉基线：浅底 `#f6f7f9`、品牌红 `#ff2442`、顶栏导航（无常驻侧栏）、工具型创作台 + 底部创作坞。  
说明：生图稿是「美化后目标态」视觉参考，个别文案/控件细节可能与现网 HTML 不完全逐像素一致；落地时以 `src/index.html` + `DESIGN.md` 信息架构为准。

## 覆盖清单（24/24）

| # | 文件 | 对应前台视图 |
|---|---|---|
| 01 | `01-library-pose.png` | 姿势库图库 |
| 02 | `02-library-costume.png` | 服装库 |
| 03 | `03-library-portrait.png` | 人像库 |
| 04 | `04-library-scene.png` | 场景库（环境类代表） |
| 05 | `05-favorites.png` | 收藏 |
| 06 | `06-recent.png` | 最近浏览 |
| 07 | `07-studio-empty.png` | 工作台空白态 |
| 08 | `08-studio-board.png` | 工作台参考画板 |
| 09 | `09-studio-result.png` | 工作台生成结果 |
| 10 | `10-history.png` | 生成记录 |
| 11 | `11-history-empty.png` | 生成记录空态 |
| 12 | `12-account-guest.png` | 个人中心（游客） |
| 13 | `13-account-member.png` | 个人中心（已登录） |
| 14 | `14-tray.png` | 参考篮展开 |
| 15 | `15-picker.png` | 素材选择器 |
| 16 | `16-lightbox.png` | 大图灯箱 |
| 17 | `17-api-settings.png` | API 设置弹窗 |
| 18 | `18-command-palette.png` | 命令面板 ⌘K |
| 19 | `19-sketch.png` | 速写练习 |
| 20 | `20-empty-search.png` | 图库搜索空态 |
| 21 | `21-age-privacy.png` | 年龄确认 + 隐私说明 |
| 22 | `22-mobile-library.png` | 手机端图库 |
| 23 | `23-mobile-studio.png` | 手机端工作台 |
| 24 | `24-mobile-account.png` | 手机端个人中心 |

同壳复用（未单独出图，布局与上表同型）：深度姿势、表情、发型、动画服装、历代服饰、光影、道具、家具。

## 复现

```powershell
$env:NEWAPI_API_KEY = '<key>'
$env:NEWAPI_BASE_URL = 'https://www.gptapis.xyz'
python design-mockups/ui-beautify-2026-11-27/generate_all.py
# 或单张：python .../generate_all.py 07-studio-empty
```
