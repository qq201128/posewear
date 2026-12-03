# Go 自托管运行手册

衣姿前台、Gin-Vue-Admin 管理端、Go API 和 Go 发布工具统一部署。生产不需要 Python、Pillow、Pages、Pages Functions 或 D1。Node.js 用于管理端构建、浏览器测试和 MCP，MySQL 保存业务数据，Redis 保存会话、验证码和限流。

## 首次部署

18+升级需先执行数据库`migrate`，更新Go、管理端及Nginx配置，再从冻结快照重新发布，生成公开目录与`.private/`受限目录/媒体索引。旧账号默认未申请。Nginx不能直接读取`/assets/`或媒体卷，必须经过Go过滤和鉴权。不要将`.private/`或完整冻结目录上传公共静态站。历史公开CDN目录/成人媒体对象与旧缓存须在源站清理或私有化；第三方热链不受本站撤回控制。

受限图片改为同源鉴权地址。媒体卷缺图时，Go兼容读取已配置`POSEWEAR_ASSET_HOST`，仅允许当前版本索引内路径，禁止重定向、限制30秒/64MiB并校验光栅图片类型，响应标记`X-PoseWear-Media-Source: origin`且不缓存。设置`POSEWEAR_MEDIA_ORIGIN_PROXY=0`可关闭此兼容读取，改为只使用本机媒体卷；回源失败明确报错，不换成其他图片。

生成准备素材时，前端将`POSEWEAR_ASSET_HOST`上的图库图片改走本站同源媒体路径，包括深度图，因此无需修改CDN/R2的CORS配置。Go优先读取媒体卷，缺图时按上述开关回源；本地`npm start`预览也提供同源读取。外站热链保持原地址。素材下载失败单独报错，不提示开启服务商API代理，也不会丢弃参考图继续生成。此方案增加本站回源带宽；关闭回源时须准备所需本地图片。

自动提示词明确区分人物身份、服装与姿势参考，指定动作和机位时以姿势图为准，匹配四肢及触地关系；“减少误拦截”的电商描述不再另外指定自然放松动作。手改提示词仍保留原有优先级。云端通用生图接口将深度图作为普通图片参考发送，不等同于ControlNet/OpenPose的结构控制，不能保证逐关节复现；模拟接口测试只能验证上传内容与提示词，不能证明实际模型的姿态一致性。

需要 Linux、Docker Compose、自有域名及 TLS 证书。域名解析到服务器；证书放在 deploy/tls/fullchain.pem 和 deploy/tls/privkey.pem。

    cp deploy/env.example deploy/.env
    # 替换全部占位符。JWT Secret 至少 32 字符；
    # API 主密钥为 32 个随机字节的 Base64。数据库密码建议随机十六进制。
    docker compose --env-file deploy/.env -f deploy/compose.yaml up -d mysql redis
    docker compose --env-file deploy/.env -f deploy/compose.yaml build
    docker compose --env-file deploy/.env -f deploy/compose.yaml run --rm tools migrate
    docker compose --env-file deploy/.env -f deploy/compose.yaml run --rm tools bootstrap-admin
    docker compose --env-file deploy/.env -f deploy/compose.yaml run --rm tools catalog-import /app/data/bootstrap
    docker compose --env-file deploy/.env -f deploy/compose.yaml run --rm tools assets mirror --snapshot /app/data/bootstrap --source https://posewear.pages.dev --out /data/media
    docker compose --env-file deploy/.env -f deploy/compose.yaml run --rm tools publish
    docker compose --env-file deploy/.env -f deploy/compose.yaml up -d

bootstrap-admin 仅在没有管理员时执行，从环境读取用户名和密码，不创建默认密码或演示用户。初始化完成后移除环境文件中的初始管理员密码。后台地址为 /admin/。

Linux DO 登录升级先备份数据库，执行 `migrate`，再更新 API、管理端、前台发布版本及 Nginx，并重启 API 载入新增 Casbin 权限。迁移为现有888管理员角色幂等增加“登录设置”菜单和两个配置接口，不重建管理员或覆盖其他角色。首次安装由 bootstrap-admin 初始化同一菜单。

成员检索与登录记录升级同样先执行`migrate`：增加`pw_members`注册/最近登录IP、最近登录时间、累计次数及索引，新增`pw_member_logins`，并为888角色幂等加入`GET /members/:id/logins`权限。更新API和管理端，发布前台的绑定提示与隐私说明；不重建账号、不迁移或合并已有独立身份，原18+审批保留。历史IP留空，登录次数从新记录开始累计；MySQL备份必须包含登录记录表。

部署须将实际反向代理地址列入`POSEWEAR_TRUSTED_PROXIES`；当前Docker网络应按可信API前置代理配置，Nginx传递`X-Real-IP`/`X-Forwarded-For`，应用仅接受已信任代理提供的转发来源。不要为获得IP而信任任意来源。验收密码登录及Linux DO回调后的注册IP/最近登录IP与实际浏览器来源一致；本地单元模拟不能代替生产代理链验收。

每日免费生图升级同样先执行 `node scripts/go.mjs migrate`，再构建管理端、发布前台并重启 API。迁移增加三个 `pw_free_generation_*` MySQL 表以及888角色的“免费生图”菜单和 GET/PUT 配置权限，不重新初始化管理员。首次安装的 bootstrap-admin 包含同一菜单。默认关闭、每日次数为0，迁移不会自动调用服务商。

后台“免费生图”填写 Base URL、API Key、模型、每日次数（1–10000）和参考图协议（`images/edits` multipart 或 `images/generations` JSON）；无参考图固定用 generations，每次仅生成一张。Base URL 不带 query、fragment 或账号密码，缺少版本路径时追加 `/v1`；连接禁止内网地址及重定向。API Key 使用现有主密钥加密，读取仅返回是否配置，留空保留原值。配置保存后对新请求生效，修改配置不重置当天已用次数。

所有正常登录的网站账号各自领取额度，不按登录方式区分；按 Asia/Shanghai 自然日计算，北京时间零点重置，未用不累计。工作台及快速生成默认免费，可手动选“自有服务”，选择仅在当前设备按账号保存，不覆盖原 API 配置。免费耗尽或查询失败明确提示，不自动使用用户的付费 Key。服务未启用时保留原自有服务流程。

服务端先在 MySQL 事务中预占，再在取得并校验图片后扣1次；上游错误、超时或无图片释放预占。调用总超时3分钟，异常中断的预占5分钟后在下次查询/扣额时回收。已取得图片后浏览器断线或本地存储失败仍计次；上游超时后可能仍产生服务商账单，本站不会据此扣用户次数。用量与请求状态必须随 MySQL 备份，清空 Redis 不恢复已用额度。接口及安全边界见 DESIGN.md。

验证免费生图可运行 `node tests/free-generation-regressions.js`；后台真实 Vue 组件与模拟 API 的表单回归为 `node tests/free-generation-admin-regressions.js`。真实并发与鉴权测试使用隔离的 `POSEWEAR_TEST_MYSQL_DSN`（数据库名必须 `posewear_test` 开头）、`POSEWEAR_TEST_REDIS_ADDR`，运行 `go -C backend test -tags nodynamic,integration -timeout 60s ./internal/accounts -run 'TestFree.*(Real|Concurrency)'`；服务商 HTTP 请求均使用 mock。

在 [Linux DO Connect](https://connect.linux.do) 创建应用，回调地址使用后台“登录设置”显示的完整地址：`https://你的域名/api/app/auth/linuxdo/callback`。填入 Client ID 和 Client Secret，开启并保存后立即生效。Secret 加密存入 MySQL，读取只返回是否已配置，留空保留原值；继续备份 `POSEWEAR_API_KEY_ENCRYPTION_KEY`。不需要新增授权环境变量，禁止把应用 Secret 写入源码。启用前完成真实 HTTPS 授权、已有账号绑定、拒绝授权、退出及冻结验收；本地 mock 通过不代表已完成真实服务商验收。Nginx 回调不记录 access log，其他反向代理同样不能记录回调查询参数。

data/bootstrap 是 12 库公开元数据冻结快照，含摘要和数量，不含图片或旧用户。首次镜像只处理原站同源中图和参考图，支持断点续传。R2 图继续使用原域名，外站热链不镜像。正式运行和发布不回源旧 Pages。

## 本机开发

安装 Go 1.27.4+、Node.js 24、MySQL 8 和 Redis。按照 deploy/env.example 设置 POSEWEAR_* 变量，数据库和 Redis 改成本机地址。站点为 http://127.0.0.1:8787，API 监听 127.0.0.1:8788。

    npm ci
    node scripts/go.mjs migrate
    node scripts/go.mjs bootstrap-admin
    node scripts/go.mjs catalog-import /absolute/path/to/posewear/data/bootstrap
    npm run dev:account
    # 第二个终端
    npm start
    # 管理端构建
    npm --prefix admin ci
    npm run admin:build
    # 独立终端处理发布
    node scripts/go.mjs publish-worker

预览默认读取冻结目录，可设置 POSEWEAR_SNAPSHOT；只有显式配置 POSEWEAR_CATALOG_URL 才读取对应站点发布清单。POSEWEAR_API_ORIGIN 指定本机 Go 地址。ComfyUI/sd.cpp 继续由开发预览提供，生产不开放服务器本机引擎。

## Go 素材工具

    node scripts/go.mjs build --snapshot /catalogs --site https://your-domain.example
    node scripts/go.mjs build --raw /assets-raw --site https://your-domain.example
    node scripts/go.mjs catalog check /absolute/path/to/dist
    node scripts/go.mjs assets fetch --raw assets-raw --meta-only pose costume
    node scripts/go.mjs assets prepare --archive /archive --snapshots /snapshots --raw assets-raw
    node scripts/go.mjs assets sync-r2 --root dist-assets --workers 8
    node scripts/go.mjs seo indexnow --root dist --site https://your-domain.example --key indexnow.key

构建显式选择快照或原始素材；npm 包装器默认使用冻结目录。--allow-partial 仅供开发，带标记产物禁止发布。WebP 固定使用 Go 实现和 nodynamic 标签，已有图不重编码，新图使用摘要路径。

R2 凭据使用环境中的 POSEWEAR_R2_ENDPOINT、POSEWEAR_R2_BUCKET、POSEWEAR_R2_ACCESS_KEY_ID 和 POSEWEAR_R2_SECRET_ACCESS_KEY。同步逐项核验远端摘要，旧日志不替代核验，同一对象键内容不同时拒绝覆盖。

## 发布、缓存和回滚

保存素材只改 MySQL 草稿。发布冻结数据，worker 通过 MySQL 命名锁串行构建，校验成功后原子更新 current.json。失败保留旧版本并显示错误，中断任务可重试。回滚只切换成功版本，不修改草稿。

Go 同时返回同版本 HTML 和 CSP，Nginx 保留响应头，切换不依赖 Nginx 重载。nginx-headers.conf 是可审查的发布产物。共享指纹资源保留，HTML、SW 和清单重新验证，图片及指纹资源缓存一年，账号和代理不缓存。

## 备份和恢复

用户私有素材升级先备份 MySQL 和 site-data，执行 `migrate` 幂等新增 `pw_user_materials`、`pw_user_material_audits` 与888管理员菜单/接口权限，再更新 API、管理端并发布前台。私有图片使用现有 site-data 中的 `/data/private-media`（由 `POSEWEAR_DATA` 决定），不需要 R2 新配置。目录不得被 Nginx、CDN 或公共静态服务映射；读写必须经过 Go 会话或管理员 JWT/Casbin。SW 不缓存相关 `/api/` 请求。多实例部署必须共享私有媒体卷。

备份恢复须包含私有素材两张表与 `private-media` 全部文件。用户从列表移除不会删除后台文件；禁用记录也保留。上传正常失败清理本次暂存；进程异常退出可能遗留 `.upload-*` 暂存目录或未入库的 UUID 目录，它们不可经API读取，应在核验数据库、停止上传并完成备份后人工清理。禁止按发布版本清理策略删除私有素材目录。

2026-12-03升级增加私有姿势上传及账号生成记录同步。先备份，再执行`migrate`新增`pw_generation_history`，更新API和前台；姿势无需额外表。生成图片和参考图在同一site-data卷中的`history-media`，与MySQL一同备份/恢复，多实例共享且禁止静态映射。备份校验已涵盖此目录；不要只备份`private-media`。删除/淘汰生成记录留墓碑并清理图片；崩溃或文件清理失败可能遗留不可访问目录，停止同步并核对数据库后维护，不删除墓碑。恢复旧备份会恢复当时记录，应把数据库和媒体作为同一恢复点。生产需验证真实MySQL并发、跨设备同步与备份恢复。

若生成记录报MySQL 1064、错误位于`OFFSET ?`，更新包含保留查询修复的API和前台即可，已有生成记录表不需额外迁移。浏览器保留本机记录和待同步队列，更新后点击个人中心或生成记录的重试；不要清除浏览器数据。此错误与Linux DO绑定属于独立问题，同显示名称不能证明属于同一成员，应核对成员ID及原账号的Linux DO绑定字段。

备份 MySQL、site-data 卷、部署配置、TLS 私钥及 API 加密主密钥，分别加密保存到服务器外。Redis 丢失会使用户退出，不删除 MySQL 数据。

    docker compose --env-file deploy/.env -f deploy/compose.yaml exec -T mysql sh -c 'exec mysqldump -uroot -p"$MYSQL_ROOT_PASSWORD" --single-transaction --routines posewear' > posewear.sql
    docker compose --env-file deploy/.env -f deploy/compose.yaml run --rm --entrypoint tar tools -C /data -czf /data/site-backup.tar.gz media releases shared current.json
    # 暂停 API 和 publisher，先在隔离环境恢复 SQL、媒体和版本，再启动。
    docker compose --env-file deploy/.env -f deploy/compose.yaml exec -T mysql sh -c 'exec mysql -uroot -p"$MYSQL_ROOT_PASSWORD" posewear' < posewear.sql

旧用户不导入；旧域名浏览器数据保持原样，新站重新开始。

## 验证

    npm run test:go
    npm run test:offline
    # 测试库名必须以 posewear_test 开头
    POSEWEAR_TEST_MYSQL_DSN='root:password@tcp(127.0.0.1:3306)/posewear_test?parseTime=true' POSEWEAR_TEST_REDIS_ADDR=127.0.0.1:6379 npm run test:integration
    U=http://127.0.0.1:8787 node tests/account-browser-regressions.mjs
    U=http://127.0.0.1:8787 node tests/v13.js
    U=http://127.0.0.1:8787 node tests/v18-quick.js

后端测试 60 秒超时，生图服务使用 mock。生产仍需 Linux Docker、HTTPS、安全头、图片、真实发布回滚、备份恢复和负载验收；本机通过不代表生产已上线。

管理端专用验收使用 `npm run test:admin`，另设 ADMIN_U、管理员环境变量、POSEWEAR_TEST_REDIS_CLI 和 POSEWEAR_TEST_REDIS_ADDR，连接隔离测试环境。`npm run test:backup` 在随机 posewear_test_restore_* 数据库与系统临时目录恢复备份，对比行数据、列与索引语义及全部媒体/版本摘要，再运行 Go 目录校验；需设置 POSEWEAR_TEST_BINARY，并提供 mysql、mysqldump 和 tar。凭据及备份不写入源码。

运行 `go run golang.org/x/vuln/cmd/govulncheck@v1.10.0 -tags nodynamic ./cmd/posewear` 检查实际可达漏洞。未触达的依赖告警仍须持续跟踪，不能把可达扫描通过解释成所有上游包均无漏洞。当前验收与未完成项见 [迁移验证记录](migration-validation.md)。
