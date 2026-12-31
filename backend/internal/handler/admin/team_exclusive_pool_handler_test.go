package admin

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"sort"
	"testing"
	"time"

	"github.com/Wei-Shaw/sub2api/internal/service"
	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/require"
)

type stubPoolKey struct {
	teamID   int64
	platform string
}

type stubAdminTeamExclusivePoolRepo struct {
	pools        map[stubPoolKey]service.TeamExclusivePool
	quotas       map[int64]service.TeamCRAGQuota
	proxyOwners  map[string]service.TeamExclusiveProxyOwner
	pendingSlots map[string]service.TeamPendingSlot
}

func (r *stubAdminTeamExclusivePoolRepo) ListByTeamID(_ context.Context, teamID int64) ([]service.TeamExclusivePool, error) {
	out := make([]service.TeamExclusivePool, 0)
	for k, v := range r.pools {
		if k.teamID == teamID {
			out = append(out, v)
		}
	}
	sort.Slice(out, func(i, j int) bool { return out[i].Platform < out[j].Platform })
	return out, nil
}

func (r *stubAdminTeamExclusivePoolRepo) GetByTeamIDAndPlatform(_ context.Context, teamID int64, platform string) (*service.TeamExclusivePool, error) {
	v, ok := r.pools[stubPoolKey{teamID: teamID, platform: platform}]
	if !ok {
		return nil, service.ErrTeamExclusivePoolNotFound
	}
	cp := v
	return &cp, nil
}

func (r *stubAdminTeamExclusivePoolRepo) Upsert(_ context.Context, pool *service.TeamExclusivePool) (*service.TeamExclusivePool, error) {
	cp := *pool
	now := time.Now()
	cp.CreatedAt = now
	cp.UpdatedAt = now
	r.pools[stubPoolKey{teamID: cp.TeamID, platform: cp.Platform}] = cp
	return &cp, nil
}

func (r *stubAdminTeamExclusivePoolRepo) GetActiveGroupIDsForUser(context.Context, int64) ([]int64, error) {
	return nil, nil
}
func (r *stubAdminTeamExclusivePoolRepo) GetAllTeamExclusiveGroupIDs(context.Context) (map[int64]int64, error) {
	return nil, nil
}
func (r *stubAdminTeamExclusivePoolRepo) GetTeamIDByGroupID(context.Context, int64) (int64, bool, error) {
	return 0, false, nil
}
func (r *stubAdminTeamExclusivePoolRepo) GetGroupIDsByTeamID(context.Context, int64) ([]int64, error) {
	return nil, nil
}
func (r *stubAdminTeamExclusivePoolRepo) IsActiveTeamMember(context.Context, int64, int64) (bool, error) {
	return false, nil
}
func (r *stubAdminTeamExclusivePoolRepo) SyncTeamExclusiveNames(context.Context, int64, string) error {
	return nil
}

func (r *stubAdminTeamExclusivePoolRepo) GetTeamCRAGQuota(_ context.Context, teamID int64) (*service.TeamCRAGQuota, error) {
	if r.quotas != nil {
		if q, ok := r.quotas[teamID]; ok {
			cp := q
			return &cp, nil
		}
	}
	return &service.TeamCRAGQuota{TeamID: teamID, AllowCRAG: false, MaxCRAGSlots: 0}, nil
}

func (r *stubAdminTeamExclusivePoolRepo) UpdateTeamCRAGQuota(_ context.Context, teamID int64, allowCRAG bool, maxCRAGSlots int) (*service.TeamCRAGQuota, error) {
	if r.quotas == nil {
		r.quotas = make(map[int64]service.TeamCRAGQuota)
	}
	q := service.TeamCRAGQuota{
		TeamID:       teamID,
		AllowCRAG:    allowCRAG,
		MaxCRAGSlots: maxCRAGSlots,
		UpdatedAt:    time.Now(),
	}
	r.quotas[teamID] = q
	return &q, nil
}

func (r *stubAdminTeamExclusivePoolRepo) ListTeamsWithExclusivePools(_ context.Context) ([]service.AdminTeamExclusivePoolOverview, error) {
	q := service.TeamCRAGQuota{TeamID: 7}
	if r.quotas != nil {
		if found, ok := r.quotas[7]; ok {
			q = found
		}
	}
	pools, _ := r.ListByTeamID(context.Background(), 7)
	return []service.AdminTeamExclusivePoolOverview{
		{
			TeamID:       7,
			TeamName:     "Team Seven",
			TeamStatus:   "active",
			OwnerEmail:   "owner@example.com",
			AllowCRAG:    q.AllowCRAG,
			MaxCRAGSlots: q.MaxCRAGSlots,
			Balance:      12.5,
			Pools:        pools,
		},
	}, nil
}

func (r *stubAdminTeamExclusivePoolRepo) AdjustTeamBalance(_ context.Context, teamID, _ int64, operation string, amount float64, note string) (*service.AdminTeamBalanceAdjustResult, error) {
	return &service.AdminTeamBalanceAdjustResult{
		TeamID:        teamID,
		Operation:     operation,
		Delta:         amount,
		BalanceBefore: 12.5,
		BalanceAfter:  12.5 + amount,
		Note:          note,
		Adjusted:      true,
		UpdatedAt:     time.Now(),
	}, nil
}

func (r *stubAdminTeamExclusivePoolRepo) ListProxyOwners(_ context.Context) ([]service.TeamExclusiveProxyOwner, error) {
	out := make([]service.TeamExclusiveProxyOwner, 0, len(r.proxyOwners))
	for _, v := range r.proxyOwners {
		out = append(out, v)
	}
	sort.Slice(out, func(i, j int) bool { return out[i].ProxyID < out[j].ProxyID })
	return out, nil
}

func (r *stubAdminTeamExclusivePoolRepo) ClaimProxyOwner(_ context.Context, teamID int64, proxyID, vm2apiOwnerID string, force bool) (*service.TeamExclusiveProxyOwner, error) {
	if r.proxyOwners == nil {
		r.proxyOwners = make(map[string]service.TeamExclusiveProxyOwner)
	}
	now := time.Now()
	if existing, ok := r.proxyOwners[proxyID]; ok {
		if existing.TeamID != teamID && !force {
			return nil, service.ErrTeamProxyAlreadyOwned
		}
		if force {
			existing.TeamID = teamID
		}
		if vm2apiOwnerID != "" && (force || existing.VM2APIOwnerID == "") {
			existing.VM2APIOwnerID = vm2apiOwnerID
		}
		existing.UpdatedAt = now
		r.proxyOwners[proxyID] = existing
		cp := existing
		return &cp, nil
	}
	rec := service.TeamExclusiveProxyOwner{
		ProxyID:       proxyID,
		TeamID:        teamID,
		VM2APIOwnerID: vm2apiOwnerID,
		CreatedAt:     now,
		UpdatedAt:     now,
	}
	r.proxyOwners[proxyID] = rec
	cp := rec
	return &cp, nil
}

func (r *stubAdminTeamExclusivePoolRepo) ReleaseProxyOwner(_ context.Context, teamID int64, proxyID string) error {
	existing, ok := r.proxyOwners[proxyID]
	if !ok {
		return nil
	}
	if existing.TeamID != teamID {
		return service.ErrTeamProxyAlreadyOwned
	}
	delete(r.proxyOwners, proxyID)
	return nil
}

func (r *stubAdminTeamExclusivePoolRepo) ListPendingSlots(_ context.Context, teamID int64) ([]service.TeamPendingSlot, error) {
	out := make([]service.TeamPendingSlot, 0)
	for _, v := range r.pendingSlots {
		if teamID > 0 && v.TeamID != teamID {
			continue
		}
		out = append(out, v)
	}
	sort.Slice(out, func(i, j int) bool { return out[i].ID < out[j].ID })
	return out, nil
}

func (r *stubAdminTeamExclusivePoolRepo) CreatePendingSlot(_ context.Context, slot *service.TeamPendingSlot) (*service.TeamPendingSlot, error) {
	if r.pendingSlots == nil {
		r.pendingSlots = make(map[string]service.TeamPendingSlot)
	}
	now := time.Now()
	cp := *slot
	cp.CreatedAt = now
	cp.UpdatedAt = now
	r.pendingSlots[cp.ID] = cp
	return &cp, nil
}

func (r *stubAdminTeamExclusivePoolRepo) DeletePendingSlot(_ context.Context, teamID int64, slotID string) error {
	existing, ok := r.pendingSlots[slotID]
	if !ok {
		return nil
	}
	if existing.TeamID != teamID {
		return service.ErrTeamPendingSlotOwnership
	}
	delete(r.pendingSlots, slotID)
	return nil
}

func TestTeamExclusivePoolHandlerMultiPlatform(t *testing.T) {
	gin.SetMode(gin.TestMode)
	repo := &stubAdminTeamExclusivePoolRepo{pools: make(map[stubPoolKey]service.TeamExclusivePool)}
	svc := service.NewTeamExclusivePoolService(repo)
	h := NewTeamExclusivePoolHandler(svc)

	r := gin.New()
	r.GET("/api/v1/admin/teams/:id/exclusive-pool", h.Get)
	r.PUT("/api/v1/admin/teams/:id/exclusive-pool", h.Upsert)

	// 1. GET omitted before any pools exist -> 200 with empty array and null channel_id
	w := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodGet, "/api/v1/admin/teams/7/exclusive-pool", nil)
	r.ServeHTTP(w, req)
	require.Equal(t, http.StatusOK, w.Code)
	var emptyResp struct {
		Code int `json:"code"`
		Data struct {
			TeamID    int64                       `json:"team_id"`
			ChannelID *int64                      `json:"channel_id"`
			Pools     []service.TeamExclusivePool `json:"pools"`
		} `json:"data"`
	}
	require.NoError(t, json.Unmarshal(w.Body.Bytes(), &emptyResp))
	require.Equal(t, int64(7), emptyResp.Data.TeamID)
	require.Nil(t, emptyResp.Data.ChannelID)
	require.NotNil(t, emptyResp.Data.Pools)
	require.Empty(t, emptyResp.Data.Pools)

	// 2. GET ?platform=invalid -> 400
	w = httptest.NewRecorder()
	req = httptest.NewRequest(http.MethodGet, "/api/v1/admin/teams/7/exclusive-pool?platform=invalid", nil)
	r.ServeHTTP(w, req)
	require.Equal(t, http.StatusBadRequest, w.Code)

	// 3. GET ?platform=anthropic when missing -> 404
	w = httptest.NewRecorder()
	req = httptest.NewRequest(http.MethodGet, "/api/v1/admin/teams/7/exclusive-pool?platform=anthropic", nil)
	r.ServeHTTP(w, req)
	require.Equal(t, http.StatusNotFound, w.Code)

	// 4. PUT without platform defaults to anthropic
	body1 := `{"exclusive_group_id":101,"channel_id":55,"account_id":201,"vm2api_pool_id":"p-claude","status":"active"}`
	w = httptest.NewRecorder()
	req = httptest.NewRequest(http.MethodPut, "/api/v1/admin/teams/7/exclusive-pool", bytes.NewBufferString(body1))
	req.Header.Set("Content-Type", "application/json")
	r.ServeHTTP(w, req)
	require.Equal(t, http.StatusOK, w.Code)
	var singleResp struct {
		Data service.TeamExclusivePool `json:"data"`
	}
	require.NoError(t, json.Unmarshal(w.Body.Bytes(), &singleResp))
	require.Equal(t, "anthropic", singleResp.Data.Platform)
	require.Equal(t, int64(55), *singleResp.Data.ChannelID)

	// 5. PUT openai sharing channel_id=55
	body2 := `{"platform":"openai","exclusive_group_id":102,"channel_id":55,"account_id":202,"vm2api_pool_id":"p-codex","status":"active"}`
	w = httptest.NewRecorder()
	req = httptest.NewRequest(http.MethodPut, "/api/v1/admin/teams/7/exclusive-pool", bytes.NewBufferString(body2))
	req.Header.Set("Content-Type", "application/json")
	r.ServeHTTP(w, req)
	require.Equal(t, http.StatusOK, w.Code)

	// 6. GET ?platform=openai -> single record
	w = httptest.NewRecorder()
	req = httptest.NewRequest(http.MethodGet, "/api/v1/admin/teams/7/exclusive-pool?platform=openai", nil)
	r.ServeHTTP(w, req)
	require.Equal(t, http.StatusOK, w.Code)
	require.NoError(t, json.Unmarshal(w.Body.Bytes(), &singleResp))
	require.Equal(t, "openai", singleResp.Data.Platform)
	require.Equal(t, "p-codex", singleResp.Data.VM2APIPoolID)

	// 7. GET omitted -> {team_id: 7, channel_id: 55, pools: [anthropic, openai]}
	w = httptest.NewRecorder()
	req = httptest.NewRequest(http.MethodGet, "/api/v1/admin/teams/7/exclusive-pool", nil)
	r.ServeHTTP(w, req)
	require.Equal(t, http.StatusOK, w.Code)
	require.NoError(t, json.Unmarshal(w.Body.Bytes(), &emptyResp))
	require.Equal(t, int64(7), emptyResp.Data.TeamID)
	require.NotNil(t, emptyResp.Data.ChannelID)
	require.Equal(t, int64(55), *emptyResp.Data.ChannelID)
	require.Len(t, emptyResp.Data.Pools, 2)
}

func TestTeamExclusivePoolHandlerCRAGQuotaAndList(t *testing.T) {
	gin.SetMode(gin.TestMode)
	repo := &stubAdminTeamExclusivePoolRepo{
		pools:  make(map[stubPoolKey]service.TeamExclusivePool),
		quotas: make(map[int64]service.TeamCRAGQuota),
	}
	svc := service.NewTeamExclusivePoolService(repo)
	h := NewTeamExclusivePoolHandler(svc)

	r := gin.New()
	r.GET("/api/v1/admin/teams/exclusive-pools", h.List)
	r.GET("/api/v1/admin/teams/:id/exclusive-pool", h.Get)
	r.PUT("/api/v1/admin/teams/:id/crag-quota", h.UpdateCRAGQuota)

	// Negative quota -> 400
	w := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodPut, "/api/v1/admin/teams/7/crag-quota", bytes.NewBufferString(`{"allow_crag":true,"max_crag_slots":-1}`))
	req.Header.Set("Content-Type", "application/json")
	r.ServeHTTP(w, req)
	require.Equal(t, http.StatusBadRequest, w.Code)

	// >1000 quota -> 400
	w = httptest.NewRecorder()
	req = httptest.NewRequest(http.MethodPut, "/api/v1/admin/teams/7/crag-quota", bytes.NewBufferString(`{"allow_crag":true,"max_crag_slots":1001}`))
	req.Header.Set("Content-Type", "application/json")
	r.ServeHTTP(w, req)
	require.Equal(t, http.StatusBadRequest, w.Code)

	// Valid update -> 200
	w = httptest.NewRecorder()
	req = httptest.NewRequest(http.MethodPut, "/api/v1/admin/teams/7/crag-quota", bytes.NewBufferString(`{"allow_crag":true,"max_crag_slots":5}`))
	req.Header.Set("Content-Type", "application/json")
	r.ServeHTTP(w, req)
	require.Equal(t, http.StatusOK, w.Code)

	// Summary GET reflects allow_crag & max_crag_slots
	w = httptest.NewRecorder()
	req = httptest.NewRequest(http.MethodGet, "/api/v1/admin/teams/7/exclusive-pool", nil)
	r.ServeHTTP(w, req)
	require.Equal(t, http.StatusOK, w.Code)
	var getResp struct {
		Data struct {
			AllowCRAG    bool `json:"allow_crag"`
			MaxCRAGSlots int  `json:"max_crag_slots"`
		} `json:"data"`
	}
	require.NoError(t, json.Unmarshal(w.Body.Bytes(), &getResp))
	require.True(t, getResp.Data.AllowCRAG)
	require.Equal(t, 5, getResp.Data.MaxCRAGSlots)

	// List GET returns items with updated quota
	w = httptest.NewRecorder()
	req = httptest.NewRequest(http.MethodGet, "/api/v1/admin/teams/exclusive-pools", nil)
	r.ServeHTTP(w, req)
	require.Equal(t, http.StatusOK, w.Code)
	var listResp struct {
		Data struct {
			Items []service.AdminTeamExclusivePoolOverview `json:"items"`
		} `json:"data"`
	}
	require.NoError(t, json.Unmarshal(w.Body.Bytes(), &listResp))
	require.Len(t, listResp.Data.Items, 1)
	require.True(t, listResp.Data.Items[0].AllowCRAG)
	require.Equal(t, 5, listResp.Data.Items[0].MaxCRAGSlots)
	require.Equal(t, 12.5, listResp.Data.Items[0].Balance)

	// AdjustBalance route checks
	r.POST("/api/v1/admin/teams/:id/balance", h.AdjustBalance)

	w = httptest.NewRecorder()
	req = httptest.NewRequest(http.MethodPost, "/api/v1/admin/teams/7/balance", bytes.NewBufferString(`{"operation":"invalid","amount":10}`))
	req.Header.Set("Content-Type", "application/json")
	r.ServeHTTP(w, req)
	require.Equal(t, http.StatusBadRequest, w.Code)

	w = httptest.NewRecorder()
	req = httptest.NewRequest(http.MethodPost, "/api/v1/admin/teams/7/balance", bytes.NewBufferString(`{"operation":"add","amount":10,"note":"wire"}`))
	req.Header.Set("Content-Type", "application/json")
	r.ServeHTTP(w, req)
	require.Equal(t, http.StatusOK, w.Code)
	var adjResp struct {
		Data service.AdminTeamBalanceAdjustResult `json:"data"`
	}
	require.NoError(t, json.Unmarshal(w.Body.Bytes(), &adjResp))
	require.Equal(t, int64(7), adjResp.Data.TeamID)
	require.Equal(t, 22.5, adjResp.Data.BalanceAfter)
	require.Equal(t, "wire", adjResp.Data.Note)
}

func TestTeamExclusivePoolHandlerProxyOwners(t *testing.T) {
	gin.SetMode(gin.TestMode)
	repo := &stubAdminTeamExclusivePoolRepo{
		pools:       make(map[stubPoolKey]service.TeamExclusivePool),
		proxyOwners: make(map[string]service.TeamExclusiveProxyOwner),
	}
	svc := service.NewTeamExclusivePoolService(repo)
	h := NewTeamExclusivePoolHandler(svc)

	r := gin.New()
	r.GET("/api/v1/admin/teams/proxy-owners", h.ListProxyOwners)
	r.PUT("/api/v1/admin/teams/:id/proxy-owners/:proxyId", h.ClaimProxyOwner)
	r.DELETE("/api/v1/admin/teams/:id/proxy-owners/:proxyId", h.ReleaseProxyOwner)

	// 1. Empty list
	w := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodGet, "/api/v1/admin/teams/proxy-owners", nil)
	r.ServeHTTP(w, req)
	require.Equal(t, http.StatusOK, w.Code)

	// 2. Claim for team 5 (with empty body allowed on second claim)
	w = httptest.NewRecorder()
	req = httptest.NewRequest(http.MethodPut, "/api/v1/admin/teams/5/proxy-owners/px-1", bytes.NewBufferString(`{"vm2api_owner_id":"uuid-5"}`))
	req.Header.Set("Content-Type", "application/json")
	r.ServeHTTP(w, req)
	require.Equal(t, http.StatusOK, w.Code)

	// 3. Idempotent re-claim by same team succeeds
	w = httptest.NewRecorder()
	req = httptest.NewRequest(http.MethodPut, "/api/v1/admin/teams/5/proxy-owners/px-1", nil)
	r.ServeHTTP(w, req)
	require.Equal(t, http.StatusOK, w.Code)

	// 4. Claim by another team without force returns 409
	w = httptest.NewRecorder()
	req = httptest.NewRequest(http.MethodPut, "/api/v1/admin/teams/6/proxy-owners/px-1", bytes.NewBufferString(`{"vm2api_owner_id":"uuid-6"}`))
	req.Header.Set("Content-Type", "application/json")
	r.ServeHTTP(w, req)
	require.Equal(t, http.StatusConflict, w.Code)

	// 5. Release by wrong team returns 409
	w = httptest.NewRecorder()
	req = httptest.NewRequest(http.MethodDelete, "/api/v1/admin/teams/6/proxy-owners/px-1", nil)
	r.ServeHTTP(w, req)
	require.Equal(t, http.StatusConflict, w.Code)

	// 6. Force claim reassigns to team 6
	w = httptest.NewRecorder()
	req = httptest.NewRequest(http.MethodPut, "/api/v1/admin/teams/6/proxy-owners/px-1", bytes.NewBufferString(`{"vm2api_owner_id":"uuid-6","force":true}`))
	req.Header.Set("Content-Type", "application/json")
	r.ServeHTTP(w, req)
	require.Equal(t, http.StatusOK, w.Code)

	// 7. Release by owner succeeds and list is empty
	w = httptest.NewRecorder()
	req = httptest.NewRequest(http.MethodDelete, "/api/v1/admin/teams/6/proxy-owners/px-1", nil)
	r.ServeHTTP(w, req)
	require.Equal(t, http.StatusOK, w.Code)

	// 8. Re-release is idempotent (200)
	w = httptest.NewRecorder()
	req = httptest.NewRequest(http.MethodDelete, "/api/v1/admin/teams/6/proxy-owners/px-1", nil)
	r.ServeHTTP(w, req)
	require.Equal(t, http.StatusOK, w.Code)

	w = httptest.NewRecorder()
	req = httptest.NewRequest(http.MethodGet, "/api/v1/admin/teams/proxy-owners", nil)
	r.ServeHTTP(w, req)
	var listResp struct {
		Data struct {
			Items []service.TeamExclusiveProxyOwner `json:"items"`
		} `json:"data"`
	}
	require.NoError(t, json.Unmarshal(w.Body.Bytes(), &listResp))
	require.Empty(t, listResp.Data.Items)
}

func TestTeamExclusivePoolHandlerPendingSlots(t *testing.T) {
	gin.SetMode(gin.TestMode)
	repo := &stubAdminTeamExclusivePoolRepo{pendingSlots: make(map[string]service.TeamPendingSlot)}
	svc := service.NewTeamExclusivePoolService(repo)
	h := NewTeamExclusivePoolHandler(svc)

	r := gin.New()
	r.GET("/api/v1/admin/teams/pending-slots", h.ListPendingSlots)
	r.POST("/api/v1/admin/teams/:id/pending-slots", h.CreatePendingSlot)
	r.DELETE("/api/v1/admin/teams/:id/pending-slots/:slotId", h.DeletePendingSlot)

	// Create for team 5
	w := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodPost, "/api/v1/admin/teams/5/pending-slots", bytes.NewBufferString(`{"id":"pending-gemini-a1b2c3d4","platform":"gemini","name":"gem-1","vm2api_owner_id":"uuid-5"}`))
	req.Header.Set("Content-Type", "application/json")
	r.ServeHTTP(w, req)
	require.Equal(t, http.StatusOK, w.Code)

	// List all and filtered by team_id
	w = httptest.NewRecorder()
	req = httptest.NewRequest(http.MethodGet, "/api/v1/admin/teams/pending-slots?team_id=5", nil)
	r.ServeHTTP(w, req)
	require.Equal(t, http.StatusOK, w.Code)
	var listResp struct {
		Data struct {
			Items []service.TeamPendingSlot `json:"items"`
		} `json:"data"`
	}
	require.NoError(t, json.Unmarshal(w.Body.Bytes(), &listResp))
	require.Len(t, listResp.Data.Items, 1)
	require.Equal(t, "pending-gemini-a1b2c3d4", listResp.Data.Items[0].ID)

	w = httptest.NewRecorder()
	req = httptest.NewRequest(http.MethodGet, "/api/v1/admin/teams/pending-slots?team_id=6", nil)
	r.ServeHTTP(w, req)
	require.Equal(t, http.StatusOK, w.Code)
	require.NoError(t, json.Unmarshal(w.Body.Bytes(), &listResp))
	require.Empty(t, listResp.Data.Items)

	// Delete by wrong team returns 409
	w = httptest.NewRecorder()
	req = httptest.NewRequest(http.MethodDelete, "/api/v1/admin/teams/6/pending-slots/pending-gemini-a1b2c3d4", nil)
	r.ServeHTTP(w, req)
	require.Equal(t, http.StatusConflict, w.Code)

	// Delete by owner succeeds and re-delete is idempotent
	w = httptest.NewRecorder()
	req = httptest.NewRequest(http.MethodDelete, "/api/v1/admin/teams/5/pending-slots/pending-gemini-a1b2c3d4", nil)
	r.ServeHTTP(w, req)
	require.Equal(t, http.StatusOK, w.Code)

	w = httptest.NewRecorder()
	req = httptest.NewRequest(http.MethodDelete, "/api/v1/admin/teams/5/pending-slots/pending-gemini-a1b2c3d4", nil)
	r.ServeHTTP(w, req)
	require.Equal(t, http.StatusOK, w.Code)
}
