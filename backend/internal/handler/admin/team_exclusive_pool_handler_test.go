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
	pools map[stubPoolKey]service.TeamExclusivePool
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
