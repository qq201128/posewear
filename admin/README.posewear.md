# 衣姿管理端

基于 Gin-Vue-Admin v2.9.2-stable，固定上游提交 a6882210a80bb27e3aa5dff0b4c21aa4afe8988a，保留上游许可与署名。

运行 `npm ci && npm run build`，产物由同域 `/admin/` 提供，接口前缀为 `/api/admin/`。首个管理员通过 Go CLI 初始化。素材保存为 MySQL 草稿，发布 worker 校验成功才对外生效；网站用户独立于 GVA 管理员。

“登录设置”管理 Linux DO 启用状态、Client ID 和 Secret，显示本站固定回调地址。Secret不回显，留空保留，保存后生效；配置冲突显示错误并要求重新加载。已有部署须先运行 migrate 并重启API，新增菜单和权限不会通过重跑 bootstrap-admin 获得。

生产动态路由仅打包布局、错误页、个人中心、权限管理和衣姿业务页面。上游演示、插件和代码生成页面作为参考源码保留，不进入生产动态组件表；相关旧编辑器和 Vue CLI 依赖已移除，Axios 已更新。`npm audit --registry=https://registry.npmjs.org` 用于复核锁文件。

真实验证码登录、草稿编辑与刷新持久化、用户列表、发布和响应式布局由 `tests/admin-browser-regressions.mjs` 验证，需要隔离 API、MySQL、Redis 和管理员凭据。测试从隔离 Redis 读取真实验证码，不修改生产认证逻辑。
