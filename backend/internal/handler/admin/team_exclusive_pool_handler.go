package admin

import (
	"errors"
	"io"
	"strconv"
	"strings"

	"github.com/Wei-Shaw/sub2api/internal/pkg/response"
	"github.com/Wei-Shaw/sub2api/internal/server/middleware"
	"github.com/Wei-Shaw/sub2api/internal/service"
	"github.com/gin-gonic/gin"
)

// TeamExclusivePoolHandler exposes admin CRUD for team_exclusive_pools metadata.
type TeamExclusivePoolHandler struct {
	service *service.TeamExclusivePoolService
}

// NewTeamExclusivePoolHandler constructs a TeamExclusivePoolHandler.
func NewTeamExclusivePoolHandler(svc *service.TeamExclusivePoolService) *TeamExclusivePoolHandler {
	return &TeamExclusivePoolHandler{service: svc}
}

type TeamExclusivePoolsSummaryResponse struct {
	TeamID       int64                       `json:"team_id"`
	ChannelID    *int64                      `json:"channel_id"`
	AllowCRAG    bool                        `json:"allow_crag"`
	MaxCRAGSlots int                         `json:"max_crag_slots"`
	Pools        []service.TeamExclusivePool `json:"pools"`
}

type UpdateTeamCRAGQuotaRequest struct {
	AllowCRAG    bool `json:"allow_crag"`
	MaxCRAGSlots int  `json:"max_crag_slots"`
}

type AdjustTeamBalanceRequest struct {
	Operation string  `json:"operation" binding:"required,oneof=add subtract set"`
	Amount    float64 `json:"amount"`
	Note      string  `json:"note"`
}

type UpsertTeamExclusivePoolRequest struct {
	Platform         string `json:"platform"`
	ExclusiveGroupID *int64 `json:"exclusive_group_id"`
	ChannelID        *int64 `json:"channel_id"`
	AccountID        *int64 `json:"account_id"`
	VM2APIOwnerID    string `json:"vm2api_owner_id"`
	VM2APIPoolID     string `json:"vm2api_pool_id"`
	VM2APIAPIKeyID   string `json:"vm2api_api_key_id"`
	Status           string `json:"status"`
	LastError        string `json:"last_error"`
}

// Get returns either a single platform's exclusive pool mapping (when ?platform= is provided)
// or the team's multi-platform summary `{ team_id, channel_id, pools }`.
// GET /api/v1/admin/teams/:id/exclusive-pool
func (h *TeamExclusivePoolHandler) Get(c *gin.Context) {
	teamID, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil || teamID <= 0 {
		response.BadRequest(c, "Invalid team ID")
		return
	}

	rawPlatform := strings.TrimSpace(c.Query("platform"))
	if rawPlatform != "" {
		pool, err := h.service.GetByTeamIDAndPlatform(c.Request.Context(), teamID, rawPlatform)
		if err != nil {
			response.ErrorFrom(c, err)
			return
		}
		response.Success(c, pool)
		return
	}

	pools, err := h.service.ListByTeamID(c.Request.Context(), teamID)
	if err != nil {
		response.ErrorFrom(c, err)
		return
	}
	var channelID *int64
	for i := range pools {
		if pools[i].ChannelID != nil && *pools[i].ChannelID > 0 {
			v := *pools[i].ChannelID
			channelID = &v
			break
		}
	}
	allowCRAG := false
	maxCRAGSlots := 0
	if quota, qErr := h.service.GetTeamCRAGQuota(c.Request.Context(), teamID); qErr == nil && quota != nil {
		allowCRAG = quota.AllowCRAG
		maxCRAGSlots = quota.MaxCRAGSlots
	}
	response.Success(c, TeamExclusivePoolsSummaryResponse{
		TeamID:       teamID,
		ChannelID:    channelID,
		AllowCRAG:    allowCRAG,
		MaxCRAGSlots: maxCRAGSlots,
		Pools:        pools,
	})
}

// List returns all non-deleted teams alongside their exclusive pools and CRAG quota settings.
// GET /api/v1/admin/teams/exclusive-pools
func (h *TeamExclusivePoolHandler) List(c *gin.Context) {
	items, err := h.service.ListTeamsWithExclusivePools(c.Request.Context())
	if err != nil {
		response.ErrorFrom(c, err)
		return
	}
	response.Success(c, gin.H{"items": items})
}

// UpdateCRAGQuota updates per-team CRAG enhanced mode enablement and seat cap.
// PUT /api/v1/admin/teams/:id/crag-quota
func (h *TeamExclusivePoolHandler) UpdateCRAGQuota(c *gin.Context) {
	teamID, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil || teamID <= 0 {
		response.BadRequest(c, "Invalid team ID")
		return
	}
	var req UpdateTeamCRAGQuotaRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.BadRequest(c, "Invalid request: "+err.Error())
		return
	}
	saved, err := h.service.UpdateTeamCRAGQuota(c.Request.Context(), teamID, req.AllowCRAG, req.MaxCRAGSlots)
	if err != nil {
		response.ErrorFrom(c, err)
		return
	}
	response.Success(c, saved)
}

// AdjustBalance adds, subtracts, or sets a team's wallet balance and writes an admin_adjust ledger record.
// POST /api/v1/admin/teams/:id/balance
func (h *TeamExclusivePoolHandler) AdjustBalance(c *gin.Context) {
	teamID, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil || teamID <= 0 {
		response.BadRequest(c, "Invalid team ID")
		return
	}
	var req AdjustTeamBalanceRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.BadRequest(c, "Invalid request: "+err.Error())
		return
	}
	var actorUserID int64
	if subject, ok := middleware.GetAuthSubjectFromContext(c); ok && subject.UserID > 0 {
		actorUserID = subject.UserID
	}
	res, err := h.service.AdjustTeamBalance(c.Request.Context(), teamID, actorUserID, req.Operation, req.Amount, req.Note)
	if err != nil {
		response.ErrorFrom(c, err)
		return
	}
	response.Success(c, res)
}

// Upsert creates or updates the team's exclusive pool mapping for a given platform (defaults to "anthropic").
// PUT /api/v1/admin/teams/:id/exclusive-pool
func (h *TeamExclusivePoolHandler) Upsert(c *gin.Context) {
	teamID, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil || teamID <= 0 {
		response.BadRequest(c, "Invalid team ID")
		return
	}
	var req UpsertTeamExclusivePoolRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.BadRequest(c, "Invalid request: "+err.Error())
		return
	}
	saved, err := h.service.Upsert(c.Request.Context(), &service.TeamExclusivePool{
		TeamID:           teamID,
		Platform:         req.Platform,
		ExclusiveGroupID: req.ExclusiveGroupID,
		ChannelID:        req.ChannelID,
		AccountID:        req.AccountID,
		VM2APIOwnerID:    req.VM2APIOwnerID,
		VM2APIPoolID:     req.VM2APIPoolID,
		VM2APIAPIKeyID:   req.VM2APIAPIKeyID,
		Status:           req.Status,
		LastError:        req.LastError,
	})
	if err != nil {
		response.ErrorFrom(c, err)
		return
	}
	response.Success(c, saved)
}

type ClaimTeamProxyOwnerRequest struct {
	VM2APIOwnerID string `json:"vm2api_owner_id"`
	Force         bool   `json:"force"`
}

// ListProxyOwners returns all persisted team proxy ownership bindings.
// GET /api/v1/admin/teams/proxy-owners
func (h *TeamExclusivePoolHandler) ListProxyOwners(c *gin.Context) {
	items, err := h.service.ListProxyOwners(c.Request.Context())
	if err != nil {
		response.ErrorFrom(c, err)
		return
	}
	response.Success(c, gin.H{"items": items})
}

// ClaimProxyOwner assigns a vm2api proxy ID to a team (idempotent for same team; 409 for another team unless force=true).
// PUT /api/v1/admin/teams/:id/proxy-owners/:proxyId
func (h *TeamExclusivePoolHandler) ClaimProxyOwner(c *gin.Context) {
	teamID, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil || teamID <= 0 {
		response.BadRequest(c, "Invalid team ID")
		return
	}
	proxyID := strings.TrimSpace(c.Param("proxyId"))
	var req ClaimTeamProxyOwnerRequest
	if err := c.ShouldBindJSON(&req); err != nil && !errors.Is(err, io.EOF) {
		response.BadRequest(c, "Invalid request: "+err.Error())
		return
	}
	saved, err := h.service.ClaimProxyOwner(c.Request.Context(), teamID, proxyID, req.VM2APIOwnerID, req.Force)
	if err != nil {
		response.ErrorFrom(c, err)
		return
	}
	response.Success(c, saved)
}

// ReleaseProxyOwner removes a team's ownership binding for a vm2api proxy ID.
// DELETE /api/v1/admin/teams/:id/proxy-owners/:proxyId
func (h *TeamExclusivePoolHandler) ReleaseProxyOwner(c *gin.Context) {
	teamID, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil || teamID <= 0 {
		response.BadRequest(c, "Invalid team ID")
		return
	}
	proxyID := strings.TrimSpace(c.Param("proxyId"))
	if err := h.service.ReleaseProxyOwner(c.Request.Context(), teamID, proxyID); err != nil {
		response.ErrorFrom(c, err)
		return
	}
	response.Success(c, gin.H{"deleted": proxyID})
}

type CreateTeamPendingSlotRequest struct {
	ID            string `json:"id"`
	Platform      string `json:"platform"`
	Name          string `json:"name"`
	VM2APIOwnerID string `json:"vm2api_owner_id"`
}

// ListPendingSlots returns placeholder slots (optionally filtered by ?team_id=).
// GET /api/v1/admin/teams/pending-slots
func (h *TeamExclusivePoolHandler) ListPendingSlots(c *gin.Context) {
	var teamID int64
	if raw := strings.TrimSpace(c.Query("team_id")); raw != "" {
		parsed, err := strconv.ParseInt(raw, 10, 64)
		if err != nil || parsed <= 0 {
			response.BadRequest(c, "Invalid team_id query parameter")
			return
		}
		teamID = parsed
	}
	items, err := h.service.ListPendingSlots(c.Request.Context(), teamID)
	if err != nil {
		response.ErrorFrom(c, err)
		return
	}
	response.Success(c, gin.H{"items": items})
}

// CreatePendingSlot creates a local placeholder slot for a team awaiting proxy binding.
// POST /api/v1/admin/teams/:id/pending-slots
func (h *TeamExclusivePoolHandler) CreatePendingSlot(c *gin.Context) {
	teamID, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil || teamID <= 0 {
		response.BadRequest(c, "Invalid team ID")
		return
	}
	var req CreateTeamPendingSlotRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.BadRequest(c, "Invalid request: "+err.Error())
		return
	}
	saved, err := h.service.CreatePendingSlot(c.Request.Context(), &service.TeamPendingSlot{
		ID:            req.ID,
		TeamID:        teamID,
		Platform:      req.Platform,
		Name:          req.Name,
		VM2APIOwnerID: req.VM2APIOwnerID,
	})
	if err != nil {
		response.ErrorFrom(c, err)
		return
	}
	response.Success(c, saved)
}

// DeletePendingSlot removes a team's placeholder slot.
// DELETE /api/v1/admin/teams/:id/pending-slots/:slotId
func (h *TeamExclusivePoolHandler) DeletePendingSlot(c *gin.Context) {
	teamID, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil || teamID <= 0 {
		response.BadRequest(c, "Invalid team ID")
		return
	}
	slotID := strings.TrimSpace(c.Param("slotId"))
	if err := h.service.DeletePendingSlot(c.Request.Context(), teamID, slotID); err != nil {
		response.ErrorFrom(c, err)
		return
	}
	response.Success(c, gin.H{"deleted": slotID})
}
