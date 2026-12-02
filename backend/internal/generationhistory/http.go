package generationhistory

import (
	"encoding/json"
	"errors"
	"io"
	"math"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

func revisionString(n uint64) string { return strconv.FormatUint(n, 10) }
func (s *Service) RegisterMember(g *gin.RouterGroup) {
	g = g.Group("/me/history", func(c *gin.Context) {
		c.Header("Cache-Control", "no-store")
		c.Header("X-Content-Type-Options", "nosniff")
		c.Next()
	})
	g.GET("", s.list)
	g.PUT("/:id", s.put)
	g.DELETE("/:id", s.remove)
	g.GET("/:id/media/:name", s.media)
}
func (s *Service) list(c *gin.Context) {
	var rows []Record
	q := s.DB.WithContext(c.Request.Context()).Where("owner_id = ?", member(c).ID)
	if after := c.Query("after"); after != "" {
		if _, err := uuid.Parse(after); err != nil {
			failure(c, 400, err)
			return
		}
		q = q.Where("id > ?", after)
	}
	if err := q.Order("id").Limit(501).Find(&rows).Error; err != nil {
		failure(c, 503, err)
		return
	}
	next := ""
	if len(rows) > 500 {
		rows = rows[:500]
		next = rows[499].ID
	}
	items := []gin.H{}
	for _, row := range rows {
		if row.Deleted && row.Files != "" {
			if err := s.cleanup([]Record{row}); err != nil {
				failure(c, 503, err)
				return
			}
			if err := s.DB.WithContext(c.Request.Context()).Model(&Record{}).Where("owner_id = ? AND id = ? AND revision = ? AND deleted = ?", row.OwnerID, row.ID, row.Revision, true).Update("files", "").Error; err != nil {
				failure(c, 503, err)
				return
			}
		}
		item, err := s.item(row)
		if err != nil {
			failure(c, 500, err)
			return
		}
		items = append(items, item)
	}
	reply(c, gin.H{"list": items, "next": next})
}
func mutationFailure(c *gin.Context, err error) {
	status := 503
	if errors.Is(err, errConflict) {
		status = 409
	}
	if errors.Is(err, gorm.ErrRecordNotFound) {
		status = 401
	}
	failure(c, status, err)
}
func validTime(t float64) bool { return t > 0 && !math.IsNaN(t) && !math.IsInf(t, 0) && t < 9e15 }
func (s *Service) remove(c *gin.Context) {
	var input struct {
		Revision    uint64  `json:"revision"`
		OperationID string  `json:"operationId"`
		T           float64 `json:"t"`
	}
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, 1024)
	d := json.NewDecoder(c.Request.Body)
	d.DisallowUnknownFields()
	err := d.Decode(&input)
	if err == nil {
		var extra any
		if d.Decode(&extra) != io.EOF {
			err = errors.New("删除请求包含多余数据")
		}
	}
	if _, e := uuid.Parse(input.OperationID); e != nil {
		err = e
	}
	if _, e := uuid.Parse(c.Param("id")); e != nil {
		err = e
	}
	if err != nil || !validTime(input.T) {
		failure(c, 400, errors.New("删除参数无效"))
		return
	}
	next := Record{ID: c.Param("id"), T: input.T, OperationID: input.OperationID, Deleted: true}
	row, retired, err := s.mutate(c.Request.Context(), member(c), next, input.Revision)
	if err != nil {
		mutationFailure(c, err)
		return
	}
	// The tombstone retains filenames so an interrupted removal can be retried.
	if row.Files != "" {
		retired = append(retired, row)
	}
	if err = s.cleanup(retired); err != nil {
		failure(c, 503, err)
		return
	}
	item, err := s.item(row)
	if err != nil {
		failure(c, 500, err)
		return
	}
	reply(c, item)
}
