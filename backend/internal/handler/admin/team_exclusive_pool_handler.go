package admin

import (
	"strconv"

	"github.com/Wei-Shaw/sub2api/internal/pkg/response"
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

type UpsertTeamExclusivePoolRequest struct {
	ExclusiveGroupID *int64 `json:"exclusive_group_id"`
	ChannelID        *int64 `json:"channel_id"`
	AccountID        *int64 `json:"account_id"`
	VM2APIOwnerID    string `json:"vm2api_owner_id"`
	VM2APIPoolID     string `json:"vm2api_pool_id"`
	VM2APIAPIKeyID   string `json:"vm2api_api_key_id"`
	Status           string `json:"status"`
	LastError        string `json:"last_error"`
}

// Get returns the team's exclusive pool mapping.
// GET /api/v1/admin/teams/:id/exclusive-pool
func (h *TeamExclusivePoolHandler) Get(c *gin.Context) {
	teamID, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil || teamID <= 0 {
		response.BadRequest(c, "Invalid team ID")
		return
	}
	pool, err := h.service.GetByTeamID(c.Request.Context(), teamID)
	if err != nil {
		response.ErrorFrom(c, err)
		return
	}
	response.Success(c, pool)
}

// Upsert creates or updates the team's exclusive pool mapping.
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
