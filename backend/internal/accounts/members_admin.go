package accounts

import (
	"errors"
	"net/netip"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

func memberPagination(c *gin.Context) (int, int, error) {
	page, err := strconv.Atoi(c.DefaultQuery("page", "1"))
	if err != nil {
		return 0, 0, err
	}
	size, err := strconv.Atoi(c.DefaultQuery("pageSize", "20"))
	if err != nil || page < 1 || page > 1_000_000 || size < 1 || size > 100 {
		return 0, 0, errors.New("分页参数无效")
	}
	return page, size, nil
}
func adminMember(m Member) gin.H {
	data := gin.H{"id": m.ID, "username": m.Username, "name": m.Name, "enabled": m.Enabled, "createdAt": m.CreatedAt,
		"registrationIP": m.RegistrationIP, "lastLoginIP": m.LastLoginIP, "lastLoginAt": m.LastLoginAt, "loginCount": m.LoginCount,
		"adultStatus": adultStatus(m), "adultRequestedAt": m.AdultRequestedAt, "adultReviewedAt": m.AdultReviewedAt, "adultReviewedBy": m.AdultReviewedBy, "adultReviewNote": m.AdultReviewNote,
		"hasPassword": m.PasswordHash != "", "linuxdoBound": m.LinuxDOID != nil, "linuxdoUsername": m.LinuxDOUsername}
	if m.LinuxDOID != nil {
		data["linuxdoId"] = strconv.FormatInt(*m.LinuxDOID, 10)
	}
	return data
}
func (s *Service) listMembers(c *gin.Context) {
	c.Header("Cache-Control", "no-store")
	page, size, err := memberPagination(c)
	if err != nil {
		fail(c, 400, "分页参数无效")
		return
	}
	db, err := s.filterMembers(c)
	if err != nil {
		fail(c, 400, err.Error())
		return
	}
	var total int64
	if err = db.Count(&total).Error; err != nil {
		fail(c, 503, "用户列表不可用")
		return
	}
	order := "created_at DESC,id"
	if c.Query("sort") == "lastLoginAt" {
		order = "last_login_at DESC,id"
	}
	var rows []Member
	if err = db.Order(order).Offset((page - 1) * size).Limit(size).Find(&rows).Error; err != nil {
		fail(c, 503, "用户列表不可用")
		return
	}
	list := make([]gin.H, 0, len(rows))
	for _, row := range rows {
		list = append(list, adminMember(row))
	}
	ok(c, gin.H{"list": list, "total": total, "page": page, "pageSize": size})
}
func (s *Service) filterMembers(c *gin.Context) (*gorm.DB, error) {
	db := s.DB.WithContext(c.Request.Context()).Model(&Member{})
	q := strings.TrimSpace(c.Query("q"))
	if utf8.RuneCountInString(q) > 180 {
		return nil, errors.New("搜索内容过长")
	}
	if q != "" {
		match := "%" + q + "%"
		condition := "id = ? OR username LIKE ? OR name LIKE ? OR linuxdo_username LIKE ?"
		args := []any{q, match, match, match}
		if id, err := strconv.ParseInt(q, 10, 64); err == nil {
			condition += " OR linuxdo_id = ?"
			args = append(args, id)
		}
		db = db.Where("("+condition+")", args...)
	}
	if status := c.Query("adultStatus"); status != "" {
		if !in(status, "none", "pending", "approved", "rejected") {
			return nil, errors.New("审批状态无效")
		}
		db = db.Where("adult_status = ?", status)
	}
	switch c.Query("status") {
	case "":
	case "enabled":
		db = db.Where("enabled = ?", true)
	case "frozen":
		db = db.Where("enabled = ?", false)
	default:
		return nil, errors.New("账号状态无效")
	}
	switch c.Query("loginType") {
	case "":
	case "linuxdo":
		db = db.Where("linuxdo_id IS NOT NULL")
	case "password":
		db = db.Where("password_hash <> ?", "")
	default:
		return nil, errors.New("登录方式无效")
	}
	if ip := c.Query("ip"); ip != "" {
		address, err := netip.ParseAddr(ip)
		if err != nil {
			return nil, errors.New("IP地址无效")
		}
		ip = address.Unmap().String()
		db = db.Where("registration_ip = ? OR last_login_ip = ? OR id IN (?)", ip, ip, s.DB.Model(&MemberLogin{}).Select("member_id").Where("ip = ?", ip))
	}
	if !in(c.Query("sort"), "", "createdAt", "lastLoginAt") {
		return nil, errors.New("排序参数无效")
	}
	return filterCreatedDates(c, db)
}
func filterCreatedDates(c *gin.Context, db *gorm.DB) (*gorm.DB, error) {
	zone := time.FixedZone("Asia/Shanghai", 8*60*60)
	from, to := c.Query("createdFrom"), c.Query("createdTo")
	var start, end time.Time
	if from != "" {
		var err error
		start, err = time.ParseInLocation("2006-01-02", from, zone)
		if err != nil {
			return nil, errors.New("创建日期无效")
		}
		db = db.Where("created_at >= ?", start.UTC())
	}
	if to != "" {
		var err error
		end, err = time.ParseInLocation("2006-01-02", to, zone)
		if err != nil {
			return nil, errors.New("创建日期无效")
		}
		db = db.Where("created_at < ?", end.AddDate(0, 0, 1).UTC())
	}
	if !start.IsZero() && !end.IsZero() && start.After(end) {
		return nil, errors.New("创建日期范围无效")
	}
	return db, nil
}
func (s *Service) memberLogins(c *gin.Context) {
	c.Header("Cache-Control", "no-store")
	page, size, err := memberPagination(c)
	if err != nil {
		fail(c, 400, "分页参数无效")
		return
	}
	var member Member
	if err = s.DB.WithContext(c.Request.Context()).First(&member, "id = ?", c.Param("id")).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			fail(c, 404, "用户不存在")
		} else {
			fail(c, 503, "用户信息不可用")
		}
		return
	}
	db := s.DB.WithContext(c.Request.Context()).Model(&MemberLogin{}).Where("member_id = ?", member.ID)
	var count int64
	if err = db.Count(&count).Error; err != nil {
		fail(c, 503, "登录记录不可用")
		return
	}
	rows := []MemberLogin{}
	if err = db.Order("created_at DESC,id DESC").Offset((page - 1) * size).Limit(size).Find(&rows).Error; err != nil {
		fail(c, 503, "登录记录不可用")
		return
	}
	ok(c, gin.H{"list": rows, "total": count, "page": page, "pageSize": size})
}
