# 衣姿 Go / Gin-Vue-Admin 开发手册

## 架构与约束

- 前台是 src 中的原生 JS/CSS/HTML；后台是 admin 中固定版本 GVA Vue 3；Go 位于 backend，入口 cmd/posewear。
- 上游 GVA v2.9.2-stable，提交 a6882210a80bb27e3aa5dff0b4c21aa4afe8988a，保留 LICENSE.upstream 及署名。不要不经验证追踪 main。
- 生产 Linux Docker 同域部署：/、/admin/、/api/app/、/api/admin/、/api/proxy。MySQL 保存业务，Redis 保存会话、验证码与限流。R2 保存图片，受限素材继续热链。
- 构建、图片、抓取、素材整理、SEO、R2 同步和校验全部为 Go，禁止恢复脚本解释器依赖或旧 Pages/D1 运行链路。
- 不改无关工作区文件，不覆盖用户已有修改，不使用 git add -A。生产 Secret 不写源码。完整流程见 docs/self-hosting.md。

## 业务包

- accounts：独立网站成员、Argon2id、Redis Cookie 会话、revision 同步、AES-GCM API Key。GVA 管理员另行认证，禁止公众注册管理员。
- assets：数据与翻译、深度包、服装文案、图片、来源抓取、预处理和 R2，同 CLI 复用。
- pipeline：冻结目录或原始素材构建、资源指纹、首页和 SEO、SW、CSP 校验、IndexNow。
- catalog：12 库草稿及完整载荷，保留条目 ID、视角顺序、来源许可和各库特有字段。
- publishing：事务快照、持久化任务、串行锁、暂存校验、原子切换和回滚。
- app：运行时配置、GVA 接入、初始化、静态服务和 CLI。

## 开发与测试

安装 Go 1.27.4+、Node.js 24，配置 MySQL/Redis 和环境密钥后执行：

    npm ci
    node scripts/go.mjs migrate
    node scripts/go.mjs bootstrap-admin
    node scripts/go.mjs catalog-import /absolute/path/to/data/bootstrap
    npm run dev:account
    # 另一终端
    npm start
    npm --prefix admin ci
    npm run admin:build
    npm run test:go
    npm run test:offline

Go 必须使用 nodynamic 构建标签，图片编码不依赖系统动态库。后端测试 60 秒超时；真实 MySQL/Redis 测试增加 integration 标签，测试库名必须以 posewear_test 开头。服务商生图使用 mock。改生成核心必须保 v13 和 v18 通过。

## 发布与数据

- data/bootstrap 是冻结的 12 库元数据，不含素材图片或用户秘密。正式构建显式选择快照；不隐式回源旧站或抓素材。
- 原始素材构建需要合法档案；本地 --allow-partial 标记不得通过发布校验。
- 编辑只写草稿，发布冻结数据并生成全部目录、SEO、SW 和 CSP。失败必须可见，旧版本保留。回滚不改变后台草稿。
- 不覆盖已有图片和 R2 对象；新图用新摘要路径。热链 CharaDB 图片禁止下载再分发。
- 本机生成记录按账号隔离。账号 Key 只在内存，游客配置保持原行为。localStorage 与 IndexedDB 的现有键名不可随意变更。
- 图片及指纹资源 immutable 一年；HTML、清单和 SW 重新验证；账号和代理 no-store。SW 不缓存 /api/ 和 /admin/。
- 前台与 MCP 共用 catalog-manifest.json；部署必须配置站点 URL，不能默认读旧 Pages。

## 验收与备份

生产验收包含 HTTPS、Cookie、CSP、图片四档、热链、真实用户同步、素材发布回滚、MCP、备份恢复及负载测试。保留 MySQL、媒体和版本卷、部署 Secret 与 API 主密钥。未经验证不能宣称线上迁移完成。

中文为默认，用户前台维护中英日越。沿用品牌红和现有界面，管理产品保持紧凑可用。README 四语和 CHANGELOG 保持同步。
