# 用户私有素材

为登录成员持久保存人物、服装与姿势，避免复用图片依赖当前浏览器。复用现有catalog语义，独立保存归属和私有文件；不参与公共发布。姿势单图规范为一个angles视角。依赖accounts成员身份、GORM及Go图片编码器，由app注入媒体根目录与Redis限流函数。

app创建`New(db,dataRoot,site)`，执行`Migrate(ctx)`，把`RegisterMember`挂载在成员鉴权路由组，`RegisterAdmin`挂载在JWT/Casbin组。账号状态写入用`ValidateKeys`防止引用他人素材。API与留存规则见`docs/accounts.md`。

验证：在backend执行`go test -tags nodynamic -timeout 60s ./internal/usermaterials`。测试使用临时SQLite与媒体目录。
