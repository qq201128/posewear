# 账号生成记录

为登录成员持久保存最近200条生成记录的参数、结果图与本机参考图。游客仍使用原IndexedDB；账号缓存保持原数据库名和`t`键，升级增加`historySync`操作队列。依赖成员会话、GORM和私有媒体卷，不调用生图服务。

`New(db,dataRoot)`注入数据库及目录；`Migrate(ctx)`新增`pw_generation_history`，`RegisterMember`挂到已包含鉴权与Origin校验的成员路由组。接口、离线行为和备份见`docs/accounts.md`和`docs/self-hosting.md`。

验证：`go test -tags nodynamic -timeout 60s ./internal/generationhistory`；前端双设备行为：`node tests/history-sync-regressions.js`。
