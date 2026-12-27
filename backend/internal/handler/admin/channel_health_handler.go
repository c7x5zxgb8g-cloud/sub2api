package admin

import (
	"errors"
	"io"
	"net/http"
	"strconv"
	"strings"

	"github.com/Wei-Shaw/sub2api/internal/pkg/response"
	"github.com/Wei-Shaw/sub2api/internal/service"
	"github.com/gin-gonic/gin"
)

// ChannelHealthHandler exposes unified channel health, active probing,
// V3 monitor sync, and whitelisted admin team-pool proxy endpoints.
type ChannelHealthHandler struct {
	service *service.ChannelHealthMonitorService
}

// NewChannelHealthHandler constructs a ChannelHealthHandler.
func NewChannelHealthHandler(svc *service.ChannelHealthMonitorService) *ChannelHealthHandler {
	return &ChannelHealthHandler{service: svc}
}

// GetHealth returns unified health for all public and team exclusive channels.
// GET /api/v1/admin/channels/health?refresh=0|1
func (h *ChannelHealthHandler) GetHealth(c *gin.Context) {
	if h == nil || h.service == nil {
		response.ErrorFrom(c, service.ErrServiceUnavailable)
		return
	}
	refresh := strings.TrimSpace(c.Query("refresh"))
	forceRefresh := refresh == "1" || strings.EqualFold(refresh, "true")
	res, err := h.service.GetChannelsHealth(c.Request.Context(), forceRefresh)
	if err != nil {
		response.ErrorFrom(c, err)
		return
	}
	response.Success(c, res)
}

// ProbeChannel runs a targeted control-plane and/or E2E probe on one channel.
// POST /api/v1/admin/channels/:id/probe
func (h *ChannelHealthHandler) ProbeChannel(c *gin.Context) {
	if h == nil || h.service == nil {
		response.ErrorFrom(c, service.ErrServiceUnavailable)
		return
	}
	channelID, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil || channelID <= 0 {
		response.BadRequest(c, "Invalid channel ID")
		return
	}
	var req service.ChannelProbeRequest
	if err := c.ShouldBindJSON(&req); err != nil && !errors.Is(err, io.EOF) {
		response.BadRequest(c, "Invalid request: "+err.Error())
		return
	}
	res, err := h.service.ProbeChannel(c.Request.Context(), channelID, req)
	if err != nil {
		response.ErrorFrom(c, err)
		return
	}
	response.Success(c, res)
}

type probeAllChannelsRequest struct {
	IncludeE2E bool `json:"include_e2e"`
}

// ProbeAll probes all active channels and returns the refreshed health overview.
// POST /api/v1/admin/channels/probe-all
func (h *ChannelHealthHandler) ProbeAll(c *gin.Context) {
	if h == nil || h.service == nil {
		response.ErrorFrom(c, service.ErrServiceUnavailable)
		return
	}
	var req probeAllChannelsRequest
	if err := c.ShouldBindJSON(&req); err != nil && !errors.Is(err, io.EOF) {
		response.BadRequest(c, "Invalid request: "+err.Error())
		return
	}
	res, err := h.service.ProbeAllChannels(c.Request.Context(), req.IncludeE2E)
	if err != nil {
		response.ErrorFrom(c, err)
		return
	}
	response.Success(c, res)
}

// SyncMonitorV3 idempotently syncs active channel groups into V3 monitor categories/components.
// POST /api/v1/admin/channel-monitor-v3/sync-channels
func (h *ChannelHealthHandler) SyncMonitorV3(c *gin.Context) {
	if h == nil || h.service == nil {
		response.ErrorFrom(c, service.ErrServiceUnavailable)
		return
	}
	var req service.SyncMonitorV3Request
	if err := c.ShouldBindJSON(&req); err != nil && !errors.Is(err, io.EOF) {
		response.BadRequest(c, "Invalid request: "+err.Error())
		return
	}
	res, err := h.service.SyncChannelsToMonitorV3(c.Request.Context(), req.EnableV3Mode, req.EnableIdleProbe)
	if err != nil {
		response.ErrorFrom(c, err)
		return
	}
	response.Success(c, res)
}

// ProxyTeamPool forwards strictly whitelisted admin team-pool subpaths to BFF.
// Any /api/v1/admin/team-pool/teams/:teamId/*path
func (h *ChannelHealthHandler) ProxyTeamPool(c *gin.Context) {
	if h == nil || h.service == nil {
		response.ErrorFrom(c, service.ErrServiceUnavailable)
		return
	}
	teamID, err := strconv.ParseInt(c.Param("teamId"), 10, 64)
	if err != nil || teamID <= 0 {
		response.BadRequest(c, "Invalid team ID")
		return
	}
	subpath := c.Param("path")
	status, headers, body, err := h.service.ProxyAdminTeamPool(
		c.Request.Context(),
		teamID,
		subpath,
		c.Request.URL.RawQuery,
		c.Request.Method,
		c.Request.Body,
		c.Request.Header.Get("Content-Type"),
	)
	if err != nil {
		response.ErrorFrom(c, err)
		return
	}
	for k, vals := range headers {
		if strings.EqualFold(k, "Content-Type") {
			continue
		}
		for _, v := range vals {
			c.Writer.Header().Add(k, v)
		}
	}
	contentType := headers.Get("Content-Type")
	if contentType == "" {
		contentType = "application/json; charset=utf-8"
	}
	if status <= 0 {
		status = http.StatusOK
	}
	c.Data(status, contentType, body)
}
