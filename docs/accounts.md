# 网站账号与管理员

网站用户名为 3–30 位英文字母、数字、下划线或点，不区分大小写；密码 8–128 字符。不要求邮箱，不提供邮件找回。管理员使用 GVA 独立账号和角色，普通网站用户不能进入管理端。

网站成员使用 Argon2id 密码哈希和 Redis 不透明 Cookie 会话。生产 Cookie 为 HttpOnly、Secure、SameSite=Lax。退出撤销当前会话，改密、冻结或后台重置密码撤销全部会话。API Key 使用 AES-256-GCM 和用户 ID 作为附加认证数据，加密主密钥通过环境提供。

## 接口

| 方法和路径 | 行为 |
|---|---|
| POST /api/app/auth/register | 用户名密码注册并登录 |
| POST /api/app/auth/login | 用户名密码登录 |
| POST /api/app/auth/logout | 退出当前会话 |
| POST /api/app/auth/password | currentPassword、newPassword，修改后全部退出 |
| GET /api/app/me | 脱敏用户资料；游客 user 为 null |
| GET、PUT /api/app/me/state | 收藏、组合、偏好；写入 revision 和 state |
| GET、PUT、DELETE /api/app/me/api-config | 服务商配置；读取返回 hasKey，写入 key 缺省保留、空串清除 |
| POST /api/app/me/api-key | 请求体为空对象，返回当前成员运行时 Key |
| /api/admin/ | GVA JWT/Casbin 管理接口，含成员冻结和密码重置 |

网站接口统一返回 code、data、msg，并使用真实 HTTP 状态；成功 code=0。写入和密钥读取验证本站 Origin；身份只取自会话，不接受客户端指定所有者。并发状态及配置写入使用 revision，冲突 HTTP 409。

游客、本机各账号继续隔离。首次登录不自动上传游客数据；导入由用户触发，API Key 须单独勾选。生成记录和上传图片仍在浏览器中。账号明文 Key 仅留页面内存，管理员接口和日志均不包含该 Key。旧账号云端数据不导入，新域名浏览器数据重新开始。

运行、环境配置、Secret、备份及生产部署见 [自托管手册](self-hosting.md)，安全设计见 [Go 后端设计](../backend/DESIGN.md)。离线单元测试不需要数据库；真实集成测试要求显式配置可销毁的 posewear_test* 数据库和 Redis。
