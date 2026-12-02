# 网站账号与管理员

顶部“我的”直接进入个人中心，不再弹出游客/账号菜单。个人中心、收藏、最近浏览、生成记录在个人区域使用统一二级导航；游客身份、登录和账号操作仍显示在个人中心正文。支持四语、键盘、深链、新标签页与前进后退，不改存储和权限协议。

网站用户名为 3–30 位英文字母、数字、下划线或点，不区分大小写；密码 8–128 字符。不要求邮箱，不提供邮件找回。管理员使用 GVA 独立账号和角色，普通网站用户不能进入管理端。

游客个人中心按 `12-account-guest.png` 呈现账号、API 设置、内容与外观、个人内容四区。表单提供用户名密码登录和注册；启用Linux DO后增加授权登录入口。支持密码显隐和注册确认，不将设计图中的邮箱/手机号提示视为新增认证能力；不展示未接入的Google和Apple登录入口。桌面语言、外观移到顶栏；18+原开关固定放在「我的 → 内容访问」折叠项中，顶栏不再提供入口。折叠项使用中性文字，展开后显示审批状态及小开关；离开个人中心或切换账号后收起。18+需登录、成年申请及管理员审批后主动开启。正常游客状态不重复展示本机提示，服务失败仍显示错误和重试。窄屏保留现有游客摘要与展开登录入口。

桌面游客页根据可读性反馈改为最大1184px居中布局：左侧登录表单，右侧依次为API、内容偏好和个人内容。缩小标题/插画/开关，输入框常显标签；API采用横向摘要，个人链接保持原跳转。手机布局沿用现有实现，不改变认证、同步、API及18+权限行为。

网站成员使用 Argon2id 密码哈希和 Redis 不透明 Cookie 会话。生产 Cookie 为 HttpOnly、Secure、SameSite=Lax。退出撤销当前会话，改密、冻结或后台重置密码撤销全部会话。API Key 使用 AES-256-GCM 和用户 ID 作为附加认证数据，加密主密钥通过环境提供。

Linux DO 登录默认关闭，管理员在“登录设置”保存 Client ID、Client Secret 后启用。游客首次授权自动创建无密码成员；已有成员登录后点击“绑定 Linux DO”，随后可用任一种已绑定方式登录原账号。身份以 Linux DO 数字 ID 唯一关联，不按同名合并，不导入其他站点数据。无密码成员隐藏改密表单；管理员仍可通过已有重置密码功能设置密码。首期不提供解绑、账号合并或本人设置初始密码。Linux DO 成员须 active 且非 silenced，不额外限制信任等级，不自动获得18+或管理员权限。

绑定沿用当前网站账号的18+审批、成年确认、本人开关、收藏及API配置；已批准的账号不重新申请，待审/拒绝/未申请也不因绑定自动获批。后续Linux DO登录定位同一网站成员。已绑定的前台重复操作直接提示，无需再发起绑定流程；同一成员重复完成同一Linux DO身份绑定保持成功。直接首次Linux DO登录创建的`ld_`账号独立于同名密码账号，仍需提交18+申请；已有两个独立账号不按名称自动合并或转移权限。

## 后台成员检索与登录记录

网站用户页改为一张分页列表，默认20条，可选50/100条；表头固定、超高列表内部滚动、宽表横向滚动。每行显示显示名称、用户名/成员ID、Linux DO用户名及数字ID、密码登录能力、账号及18+状态、创建时间/注册IP、最近登录时间/IP及成功登录次数。审核、冻结、重置密码集中到同一用户行；详情抽屉显示审批说明、审核人及独立分页登录历史。时间统一北京时间，创建日期筛选按北京时间自然日计算。

`GET /api/admin/members`增加`q`（成员ID/用户名/显示名称/Linux DO用户名或数字ID）、`status=enabled/frozen`、`loginType=linuxdo/password`、精确`ip`（注册、最近或任意成功登录）、`createdFrom/createdTo=YYYY-MM-DD`、`sort=createdAt/lastLoginAt`筛选，保留`adultStatus`及`page/pageSize`。`GET /api/admin/members/:id/logins`返回该用户的分页成功登录记录。两个读取均no-store、受GVA JWT/Casbin保护，网站`/me`不返回IP、登录次数或设备信息。

注册IP从密码注册请求或首次Linux DO回调记录；每次成功创建网站会话，事务追加`pw_member_logins`的IP、UTC时间、password/linuxdo方式与最多512字符的User-Agent，同时更新成员最近登录与累计次数。绑定本身不算一次新登录；错误密码、失败授权及普通页面刷新不记成功登录。旧账号创建时间保留，旧注册IP和旧登录历史不补造，累计次数只反映该功能上线后的记录。IP仅依据Gin受信代理配置解析，未信任来源伪造的X-Forwarded-For不能覆盖真实来源。历史记录保留在数据库并随MySQL备份，不写API密钥、密码或OAuth凭据。

授权整页跳转，回调固定为 `POSEWEAR_SITE/api/app/auth/linuxdo/callback`。Redis 状态10分钟过期、一次性消费，并绑定浏览器凭据、发起成员和会话版本；配置 revision 改变后须重新授权。回站仅携带预定义结果码并从地址栏移除，不向浏览器发送令牌。配置写入带 revision；Secret 留空保留，读取仅返回 hasClientSecret，保存后立即生效。

1023px以下个人中心按24稿显示身份摘要、登录展开、创作统计和设置列表；作品数来自当前账号本机生成记录，参考/最近/收藏来自当前可见真实条目，读取失败明确提示并可重试。会员与消息通知未提供服务，标注未开放并禁用。系统设置展开原API/偏好卡片；语言、外观继续使用共享顶栏控件，18+入口收在「系统设置 → 内容访问」中，需逐层展开。帮助打开现有帮助，反馈进入项目Issues，关于打开隐私说明；仅登录后显示可用退出按钮。切回桌面恢复原卡片位置，不更改身份、存储键或同步协议。

API 设置按17稿提供服务商、密钥显隐、可输入模型菜单、代理开关和固定保存/测试栏；自定义协议与字段仍在高级设置。保存继续执行原配置校验，模型名使用实际服务商默认值，不以设计稿示例代替接口能力。年龄确认和隐私说明按21稿独立打开：成年确认提交服务端申请，由管理员审批后主动开启，取消不执行待授权操作；隐私摘要区分游客本机保存、账号同步、密钥加密、私有素材保存与管理员访问，以及生成记录本机保存。完整隐私说明在弹窗内展开，关闭后返回触发控件，窄屏内容滚动且底栏可见。

已登录个人中心使用最大1248px的居中紧凑布局，168px侧栏、56px头像、账号资料、API 状态、偏好设置和个人链接；退出采用普通按钮，Linux DO 绑定行与成功提示紧凑显示，授权失败保留错误与重试。用户名、头像首字、注册日期和同步状态均来自当前账号；缺少有效注册日期时不显示日期。账户安全入口展开原有改密表单，成功后按服务协议退出；同步失败和冲突仍显示错误与处理入口，成功重试会清除已恢复的错误。18+沿用内容访问折叠项，主题与语言和顶栏共享真实偏好。API 仅依据当前配置显示“已配置 / 配置已就绪”，不将配置存在冒充网络连通性验证；点击状态进入原配置弹窗测试连接。个人链接指向项目 README、Issues 与新建问题页，“联系客服”通过项目反馈联系维护者，不新增客服系统。首次登录保留显式导入游客数据入口。中英日越、浅深主题与窄屏布局同步维护。

## 接口

18+默认关闭。登录后需确认已满18周岁并提交申请，管理员在成员页按审批状态筛选并批准、拒绝或撤销；批准后本人仍须主动开启。新旧账号均无自动授权，本机`adult`/`ageOk`及历史记录不能赋予权限。服务端保存申请/确认时间、审核人ID、审核时间和说明，撤销时关闭偏好并推进revision，防止旧同步覆盖审核结果。

公开目录、SEO及MCP仅含普通条目。受限目录存于发布版本`.private/`，账号API验证登录、正常账号、已批准及开启状态；本站受限媒体逐请求鉴权且禁止缓存。前台生成前后重新校验，开启期间每15秒复核，关闭/退出/撤销时清理引用并中止任务。用户已下载的数据及第三方原始热链无法远程撤回。

姿势与深度姿势采用同一敏感系列/分类规则：双人互动、全身·性感、挤胸·乳沟、性感·大胆。除显式`a`标记外，Go发布/旧指纹读取及前台/预览/MCP也按这些结构化字段识别，防止历史深度条目漏标绕过。冻结数据不改写；受限输出补`a:1`，媒体索引跟随同一判定。当前两库均为98条普通、190条受限。该修复部署须更新Go和前端并重新发布目录/媒体索引；本地预览须重启。

| 方法和路径 | 行为 |
|---|---|
| POST /api/app/auth/register | 用户名密码注册并登录 |
| POST /api/app/auth/login | 用户名密码登录 |
| GET /api/app/auth/providers | Linux DO 登录启用状态 |
| POST /api/app/auth/linuxdo/start | 游客发起授权，返回 authorizeUrl |
| POST /api/app/me/auth/linuxdo/start | 当前成员发起绑定，返回 authorizeUrl |
| GET /api/app/auth/linuxdo/callback | 消费一次性状态，完成授权并返回个人中心 |
| GET、PUT /api/admin/login-providers/linuxdo | JWT/Casbin 与本站 Origin 保护；enabled/clientId/clientSecret/revision，Secret 不回显 |
| POST /api/app/auth/logout | 退出当前会话 |
| POST /api/app/auth/password | currentPassword、newPassword，修改后全部退出 |
| GET /api/app/me | 脱敏用户资料；游客 user 为 null |
| GET、PUT /api/app/me/state | 收藏、组合、偏好；写入 revision 和 state |
| POST /api/app/me/adult-access | `{confirmAdult:true}`，提交成年确认及审核申请 |
| GET /api/app/me/adult-access | 当前审核状态和实际enabled，no-store |
| PUT /api/app/me/adult-preference | `{enabled:boolean}`；开启需已批准，返回user/revision/state |
| GET /api/app/catalog/:name | 仅获批准且开启的成员可读受限目录 |
| PUT /api/admin/members/:id | GVA权限保护；adultAccess为approved/rejected/none，可附reviewNote |
| GET、PUT、DELETE /api/app/me/api-config | 服务商配置；读取返回 hasKey，写入 key 缺省保留、空串清除 |
| POST /api/app/me/api-key | 请求体为空对象，返回当前成员运行时 Key |
| /api/admin/ | GVA JWT/Casbin 管理接口，含成员冻结和密码重置 |

网站接口统一返回 code、data、msg，并使用真实 HTTP 状态；成功 code=0。写入和密钥读取验证本站 Origin；身份只取自会话，不接受客户端指定所有者。并发状态及配置写入使用 revision，冲突 HTTP 409。

游客、本机各账号继续隔离。首次登录不自动上传游客数据；导入由用户触发，API Key 须单独勾选。生成记录仍在浏览器中；新上传的人物和服装保存到账号，旧本机上传不自动迁移。账号明文 Key 仅留页面内存，管理员接口和日志均不包含该 Key。旧账号云端数据不导入，新域名浏览器数据重新开始。

## 我的素材

人物与服装的文件选择、拖拽和粘贴上传均需登录。工作台上传即保存到账号并加入当前参考，个人中心「我的素材」支持分类、搜索、编辑资料、再次加入工作台及移除。图片仅本人可读取和用于生成；管理员在「用户素材」按用户、类型、正常/已移除/已禁用状态查询，使用独立 JWT/Casbin 权限预览、下载原图和禁用/解除禁用。用户移除是软删除，后台继续保留图片与资料，用户不可恢复使用。

服装沿用 `id/ti/cat/catEn/kw/zh/en/ja/t/m/i/o` 字段；人物保留人像字段。服务端生成 `user_` 编号，标题取文件名，未知描述和分类留空，由本人编辑；无 AI 识图。支持真实 JPEG、PNG、WebP，单图最多25 MiB及100百万像素，按EXIF校正方向，生成等比适配300×450的WebP缩略图与1200×1620的WebP预览图（m/i复用），o保留原始字节和格式。单实例串行转换、Redis按成员每分钟限10次上传。

| 方法和路径 | 行为 |
|---|---|
| GET、POST /api/app/me/materials | 本人分页列表或上传；multipart image、type=portrait/costume |
| POST /api/app/me/materials/resolve | `{keys:[]}`，批量解析最多100个私有参考键，仅返回本人可用条目 |
| PUT /api/app/me/materials/:id | `{revision,payload}`，仅编辑允许的文字字段 |
| DELETE /api/app/me/materials/:id | `{revision}`，从本人列表移除，后台保留 |
| GET /api/app/me/materials/:id/media/:tier | 本人鉴权读取t/m/i/o；已移除或禁用返回404 |
| GET /api/admin/user-materials | 按ownerId、type、state、q分页查询 |
| GET /api/admin/user-materials/:id/media/:tier | 管理员读取，包含已移除/禁用素材 |
| PUT /api/admin/user-materials/:id/status | `{revision,disabled}`，修改状态并保存审核人审计 |

私有元数据独立存储，图片只在 `POSEWEAR_DATA/private-media`，API返回同源鉴权地址且no-store。不进入公共目录、SEO、MCP或发布快照；生成传图片内容，复制参考说明提示另附图片。账号切换中止私有请求并清理旧条目。用户本机已经生成/导出的图片不能远程撤回。

运行、环境配置、Secret、备份及生产部署见 [自托管手册](self-hosting.md)，安全设计见 [Go 后端设计](../backend/DESIGN.md)。离线单元测试不需要数据库；真实集成测试要求显式配置可销毁的 posewear_test* 数据库和 Redis。
