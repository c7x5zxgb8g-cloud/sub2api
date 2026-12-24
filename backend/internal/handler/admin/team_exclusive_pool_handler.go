package admin

import (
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
