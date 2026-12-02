package app

import (
	"context"
	"encoding/base64"
	"errors"
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/flipped-aurora/gin-vue-admin/server/global"
	"github.com/flipped-aurora/gin-vue-admin/server/initialize"
	"github.com/flipped-aurora/gin-vue-admin/server/internal/accounts"
	"github.com/flipped-aurora/gin-vue-admin/server/internal/catalog"
	"github.com/flipped-aurora/gin-vue-admin/server/internal/generationhistory"
	"github.com/flipped-aurora/gin-vue-admin/server/internal/pipeline"
	"github.com/flipped-aurora/gin-vue-admin/server/internal/proxy"
	"github.com/flipped-aurora/gin-vue-admin/server/internal/publishing"
	"github.com/flipped-aurora/gin-vue-admin/server/internal/usermaterials"
	"github.com/flipped-aurora/gin-vue-admin/server/middleware"
	"github.com/gin-gonic/gin"
	"github.com/redis/go-redis/v9"
	"github.com/spf13/viper"
	"go.uber.org/zap"
	"gopkg.in/yaml.v3"
	"gorm.io/driver/mysql"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

type Runtime struct {
	DB               *gorm.DB
	Redis            *redis.Client
	Accounts         *accounts.Service
	Catalog          *catalog.Service
	Publisher        *publishing.Worker
	UserMaterials    *usermaterials.Service
	History          *generationhistory.Service
	Root, Data, Site string
}

func value(name, defaultValue string) string {
	if s := os.Getenv(name); s != "" {
		return s
	}
	return defaultValue
}
func Open(ctx context.Context) (*Runtime, error) {
	root, e := filepath.Abs(value("POSEWEAR_ROOT", "."))
	if e != nil {
		return nil, e
	}
	data, e := filepath.Abs(value("POSEWEAR_DATA", filepath.Join(root, "data/runtime")))
	if e != nil {
		return nil, e
	}
	if e = os.MkdirAll(data, 0755); e != nil {
		return nil, e
	}
	site := os.Getenv("POSEWEAR_SITE")
	dsn := os.Getenv("POSEWEAR_MYSQL_DSN")
	jwt := os.Getenv("POSEWEAR_ADMIN_JWT_SECRET")
	if dsn == "" || site == "" || len(jwt) < 32 {
		return nil, errors.New("set POSEWEAR_SITE, POSEWEAR_MYSQL_DSN and a 32+ character POSEWEAR_ADMIN_JWT_SECRET")
	}
	key, e := base64.StdEncoding.DecodeString(os.Getenv("POSEWEAR_API_KEY_ENCRYPTION_KEY"))
	if e != nil || len(key) != 32 {
		return nil, errors.New("set POSEWEAR_API_KEY_ENCRYPTION_KEY to 32 random bytes encoded as Base64")
	}
	b, e := os.ReadFile(filepath.Join(root, "backend/config.yaml"))
	if e != nil {
		return nil, e
	}
	if e = yaml.Unmarshal(b, &global.GVA_CONFIG); e != nil {
		return nil, e
	}
	global.GVA_CONFIG.System.RouterPrefix = "/api/admin"
	global.GVA_CONFIG.System.UseRedis = true
	global.GVA_CONFIG.System.UseMultipoint = true
	global.GVA_CONFIG.System.DisableAutoMigrate = true
	global.GVA_CONFIG.JWT.SigningKey = jwt
	global.GVA_CONFIG.JWT.ExpiresTime = "7d"
	global.GVA_CONFIG.JWT.BufferTime = "1d"
	global.GVA_CONFIG.JWT.Issuer = "posewear-admin"
	global.GVA_CONFIG.Local.StorePath = "/api/admin/files"
	global.GVA_CONFIG.Local.Path = filepath.Join(data, "admin-uploads")
	global.GVA_VP = viper.New()
	global.GVA_LOG, e = zap.NewProduction()
	if e != nil {
		return nil, e
	}
	initialize.OtherInit()
	db, e := gorm.Open(mysql.Open(dsn), &gorm.Config{Logger: logger.Default.LogMode(logger.Silent), DisableForeignKeyConstraintWhenMigrating: true})
	if e != nil {
		return nil, fmt.Errorf("MySQL connection failed: %w", e)
	}
	sql, e := db.DB()
	if e != nil {
		return nil, e
	}
	sql.SetMaxOpenConns(25)
	sql.SetMaxIdleConns(10)
	sql.SetConnMaxLifetime(5 * time.Minute)
	pingCtx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()
	if e = sql.PingContext(pingCtx); e != nil {
		return nil, e
	}
	r := redis.NewClient(&redis.Options{Addr: value("POSEWEAR_REDIS_ADDR", "127.0.0.1:6379"), Password: os.Getenv("POSEWEAR_REDIS_PASSWORD"), DialTimeout: 5 * time.Second})
	if e = r.Ping(pingCtx).Err(); e != nil {
		return nil, fmt.Errorf("Redis connection failed: %w", e)
	}
	global.GVA_DB = db
	global.GVA_DBList = map[string]*gorm.DB{"default": db}
	global.GVA_REDIS = r
	global.GVA_REDISList = map[string]redis.UniversalClient{}
	initialize.SetupHandlers()
	materials := usermaterials.New(db, data, site)
	materials.AllowUpload = func(ctx context.Context, owner string) error {
		count, err := r.Eval(ctx, `local n=redis.call('INCR',KEYS[1]);if n==1 then redis.call('EXPIRE',KEYS[1],60) end;return n`, []string{"pw:upload:" + owner}).Int()
		if err != nil {
			return fmt.Errorf("上传限流服务不可用: %w", err)
		}
		if count > 10 {
			return usermaterials.ErrUploadLimited
		}
		return nil
	}
	a, e := accounts.New(db, r, accounts.Config{Site: site, EncryptionKey: key, ValidateMaterialKeys: materials.ValidateKeys})
	if e != nil {
		return nil, e
	}
	c := &catalog.Service{DB: db}
	w := &publishing.Worker{DB: db, Config: publishing.Config{Root: data, Repository: root, Site: site, AssetHost: value("POSEWEAR_ASSET_HOST", "https://pwimg.0vo.pro")}}
	c.EnqueueRollback = w.Rollback
	return &Runtime{DB: db, Redis: r, Accounts: a, Catalog: c, Publisher: w, UserMaterials: materials, History: generationhistory.New(db, data), Root: root, Data: data, Site: site}, nil
}
func (r *Runtime) Close() {
	if db, e := r.DB.DB(); e == nil {
		_ = db.Close()
	}
	_ = r.Redis.Close()
	_ = global.GVA_LOG.Sync()
}
func Run(ctx context.Context, args []string) error {
	if len(args) == 0 {
		args = []string{"api"}
	}
	switch args[0] {
	case "build", "serve", "assets", "seo", "catalog":
		return pipeline.Run(ctx, args)
	}
	r, e := Open(ctx)
	if e != nil {
		return e
	}
	defer r.Close()
	switch args[0] {
	case "migrate":
		global.GVA_CONFIG.System.DisableAutoMigrate = false
		initialize.RegisterTables()
		if e = r.Accounts.Migrate(ctx); e != nil {
			return e
		}
		if e = r.Catalog.Migrate(ctx); e != nil {
			return e
		}
		if e = r.UserMaterials.Migrate(ctx); e != nil {
			return e
		}
		if e = r.History.Migrate(ctx); e != nil {
			return e
		}
		if e = r.migrateMemberLoginsAdmin(ctx); e != nil {
			return e
		}
		if e = r.migrateUserMaterialsAdmin(ctx); e != nil {
			return e
		}
		if e = r.migrateLoginSettingsAdmin(ctx); e != nil {
			return e
		}
		return r.migrateFreeGenerationAdmin(ctx)
	case "bootstrap-admin":
		return r.Bootstrap(ctx)
	case "catalog-import":
		if len(args) != 2 {
			return errors.New("usage: catalog-import SNAPSHOT_DIRECTORY")
		}
		return r.Catalog.Import(ctx, args[1])
	case "publish":
		job, e := r.Catalog.Enqueue(ctx)
		if e == nil {
			fmt.Println(job.ID)
		}
		return e
	case "publish-worker":
		return r.Publisher.Run(ctx)
	case "rollback":
		if len(args) != 2 {
			return errors.New("usage: rollback VERSION")
		}
		job, e := r.Publisher.Rollback(ctx, args[1])
		if e == nil {
			fmt.Println(job.ID)
		}
		return e
	case "api":
		engine, e := r.Router()
		if e != nil {
			return e
		}
		server := &http.Server{Addr: value("POSEWEAR_LISTEN", "127.0.0.1:8788"), Handler: engine, ReadHeaderTimeout: 10 * time.Second, ReadTimeout: 10 * time.Minute, WriteTimeout: 10 * time.Minute}
		go func() {
			<-ctx.Done()
			shutdown, cancel := context.WithTimeout(context.Background(), 10*time.Second)
			defer cancel()
			_ = server.Shutdown(shutdown)
		}()
		e = server.ListenAndServe()
		if errors.Is(e, http.ErrServerClosed) {
			return nil
		}
		return e
	default:
		return fmt.Errorf("unknown command: %s", args[0])
	}
}
func (r *Runtime) Router() (*gin.Engine, error) {
	gin.SetMode(gin.ReleaseMode)
	engine := initialize.Routers()
	trusted := []string{"127.0.0.1", "::1"}
	if s := os.Getenv("POSEWEAR_TRUSTED_PROXIES"); s != "" {
		trusted = strings.Split(s, ",")
	}
	if e := engine.SetTrustedProxies(trusted); e != nil {
		return nil, e
	}
	engine.POST("/api/admin/init/checkdb", func(c *gin.Context) {
		var count int64
		if e := r.DB.Model(&accounts.Member{}).Count(&count).Error; e != nil {
			c.JSON(503, gin.H{"code": 503, "msg": "请先通过命令行迁移数据库"})
			return
		}
		c.JSON(200, gin.H{"code": 0, "data": gin.H{"needInit": false}, "msg": "数据库已初始化"})
	})
	memberRoutes := r.Accounts.Register(engine)
	if r.History != nil {
		r.History.RegisterMember(memberRoutes)
	}
	if r.UserMaterials != nil {
		r.UserMaterials.RegisterMember(memberRoutes)
	}
	engine.GET("/api/app/catalog/:name", r.adultCatalog)
	private := engine.Group("/api/admin", middleware.JWTAuth(), middleware.CasbinHandler())
	r.Accounts.RegisterAdmin(private)
	r.Catalog.RegisterAdmin(private)
	if r.UserMaterials != nil {
		r.UserMaterials.RegisterAdmin(private)
	}
	if e := r.registerUploads(private); e != nil {
		return nil, e
	}
	h, e := proxy.New(proxy.Config{Site: r.Site, Redis: r.Redis})
	if e != nil {
		return nil, e
	}
	engine.Any("/api/proxy", h.Serve)
	engine.GET("/api/health", func(c *gin.Context) {
		db, e := r.DB.DB()
		if e == nil {
			e = db.PingContext(c.Request.Context())
		}
		if e == nil {
			e = r.Redis.Ping(c.Request.Context()).Err()
		}
		if e != nil {
			c.JSON(503, gin.H{"status": "unavailable"})
			return
		}
		c.JSON(200, gin.H{"status": "ok"})
	})
	engine.NoRoute(r.static)
	return engine, nil
}
