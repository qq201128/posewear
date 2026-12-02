# 衣姿 Go 后端

基于 Gin-Vue-Admin v2.9.2-stable，固定上游提交 a6882210a80bb27e3aa5dff0b4c21aa4afe8988a，原许可证见 LICENSE.upstream。

cmd/posewear 统一提供 API、初始化、迁移、素材导入、发布 worker 和素材构建工具。internal 中的业务包同时供 CLI 和 HTTP 使用。网站成员与 GVA 管理员分离。完整配置见 ../docs/self-hosting.md。

使用 Go 1.27.4 或更高修复版本。部署统一使用仓库根目录的 deploy/Dockerfile 和 deploy/compose.yaml；上游 main.go 与示例文档作为来源参考保留，不是衣姿的运行入口。安全维护升级记录在 go.mod/go.sum，GVA 源码基准保持固定。

测试：go test -tags nodynamic -timeout 60s ./internal/...。真实 MySQL/Redis 测试增加 integration 标签，并显式配置隔离测试库。

accounts 支持可选 Linux DO 登录和显式绑定；管理员配置保存在专用表，应用Secret使用现有主密钥加密。升级先执行 migrate，补充成员唯一外部ID、配置表和既有管理员菜单/权限；详见 ../docs/accounts.md。
