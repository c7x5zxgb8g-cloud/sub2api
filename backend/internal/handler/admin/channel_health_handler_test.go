package admin

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/Wei-Shaw/sub2api/internal/config"
	"github.com/Wei-Shaw/sub2api/internal/service"
	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/require"
)

type stubCHHandlerChannelRepo struct {
	service.ChannelRepository
	channels []service.Channel
}

func (s *stubCHHandlerChannelRepo) ListAll(_ context.Context) ([]service.Channel, error) {
	return s.channels, nil
}
func (s *stubCHHandlerChannelRepo) GetByID(_ context.Context, id int64) (*service.Channel, error) {
	for i := range s.channels {
		if s.channels[i].ID == id {
			cp := s.channels[i]
			return &cp, nil
		}
	}
	return nil, nil
}
func (s *stubCHHandlerChannelRepo) GetGroupIDs(_ context.Context, _ int64) ([]int64, error) {
	return nil, nil
}
func (s *stubCHHandlerChannelRepo) ListModelPricing(_ context.Context, _ int64) ([]service.ChannelModelPricing, error) {
	return nil, nil
}

type stubCHHandlerGroupRepo struct {
	service.GroupRepository
}

func (s *stubCHHandlerGroupRepo) GetAccountIDsByGroupIDs(_ context.Context, _ []int64) ([]int64, error) {
	return []int64{1}, nil
}

func (s *stubCHHandlerGroupRepo) GetByID(_ context.Context, id int64) (*service.Group, error) {
	return &service.Group{ID: id, Name: "Public Group", Platform: service.PlatformOpenAI, Status: service.StatusActive}, nil
}

type stubCHHandlerAccountRepo struct {
	service.AccountRepository
}

func (s *stubCHHandlerAccountRepo) GetByIDs(_ context.Context, _ []int64) ([]*service.Account, error) {
	return []*service.Account{{ID: 1, Status: service.StatusActive, Schedulable: true}}, nil
}

type stubCHHandlerV3Repo struct {
	service.ChannelMonitorV3Repository
	cats []service.ChannelMonitorV3Category
}

func (r *stubCHHandlerV3Repo) GetConfig(_ context.Context) (*service.ChannelMonitorV3Config, error) {
	return &service.ChannelMonitorV3Config{}, nil
}
func (r *stubCHHandlerV3Repo) ListCategories(_ context.Context) ([]service.ChannelMonitorV3Category, error) {
	return r.cats, nil
}
func (r *stubCHHandlerV3Repo) CreateCategory(_ context.Context, in service.ChannelMonitorV3CategoryInput) (*service.ChannelMonitorV3Category, error) {
	c := service.ChannelMonitorV3Category{ID: int64(len(r.cats) + 1), Name: in.Name, Description: in.Description}
	r.cats = append(r.cats, c)
	return &c, nil
}
func (r *stubCHHandlerV3Repo) ListComponents(_ context.Context) ([]service.ChannelMonitorV3Component, error) {
	return nil, nil
}
func (r *stubCHHandlerV3Repo) CreateComponent(_ context.Context, in service.ChannelMonitorV3ComponentInput) (*service.ChannelMonitorV3Component, error) {
	c := service.ChannelMonitorV3Component{ID: 1, CategoryID: in.CategoryID, Name: in.Name, GroupID: in.GroupID, Visibility: in.Visibility, Enabled: in.Enabled}
	return &c, nil
}
func (r *stubCHHandlerV3Repo) DataThrough(_ context.Context) (*time.Time, error) { return nil, nil }
func (r *stubCHHandlerV3Repo) ProbeStats(_ context.Context, _ time.Time) ([]service.ChannelMonitorV3IdleProbeStat, error) {
	return nil, nil
}

func newTestChannelHealthRouter(t *testing.T) (*gin.Engine, *httptest.Server) {
	t.Helper()
	gin.SetMode(gin.TestMode)

	bff := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		require.Equal(t, "secret-xyz", r.Header.Get("X-Internal-Secret"))
		w.Header().Set("Content-Type", "application/json")
		switch r.URL.Path {
		case "/internal/admin/team-pools/health":
			_, _ = w.Write([]byte(`{"code":0,"data":{"vm2api_reachable":true,"teams":[]}}`))
		case "/internal/admin/teams/5/slots":
			_, _ = w.Write([]byte(`{"code":0,"data":{"items":[{"vm_id":"vm-1"}]}}`))
		default:
			w.WriteHeader(http.StatusNotFound)
			_, _ = w.Write([]byte(`{"code":404,"message":"not found"}`))
		}
	}))
	t.Cleanup(bff.Close)

	t.Setenv("TEAM_POOL_BFF_INTERNAL_URL", bff.URL)
	t.Setenv("TEAM_POOL_BFF_INTERNAL_SECRET", "secret-xyz")

	chRepo := &stubCHHandlerChannelRepo{channels: []service.Channel{{ID: 1, Name: "Public", Status: service.StatusActive, GroupIDs: []int64{10}}}}
	grpRepo := &stubCHHandlerGroupRepo{}
	accRepo := &stubCHHandlerAccountRepo{}
	v3Svc := service.NewChannelMonitorV3Service(&stubCHHandlerV3Repo{}, grpRepo)
	svc := service.ProvideChannelHealthMonitorService(chRepo, grpRepo, accRepo, nil, nil, nil, v3Svc, nil, nil, &config.Config{})
	t.Cleanup(svc.Stop)
	h := NewChannelHealthHandler(svc)

	r := gin.New()
	admin := r.Group("/api/v1/admin")
	admin.GET("/channels/health", h.GetHealth)
	admin.POST("/channels/:id/probe", h.ProbeChannel)
	admin.POST("/channels/probe-all", h.ProbeAll)
	admin.POST("/channel-monitor-v3/sync-channels", h.SyncMonitorV3)
	admin.Any("/team-pool/teams/:teamId/*path", h.ProxyTeamPool)
	return r, bff
}

func TestChannelHealthHandler_Endpoints(t *testing.T) {
	r, _ := newTestChannelHealthRouter(t)

	// GET /channels/health
	w := httptest.NewRecorder()
	r.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/api/v1/admin/channels/health?refresh=1", nil))
	require.Equal(t, http.StatusOK, w.Code)
	var healthEnv struct {
		Code int                                 `json:"code"`
		Data service.AdminChannelsHealthResponse `json:"data"`
	}
	require.NoError(t, json.Unmarshal(w.Body.Bytes(), &healthEnv))
	require.Equal(t, 0, healthEnv.Code)
	require.Equal(t, 1, healthEnv.Data.Summary.PublicChannels)
	require.Equal(t, service.ChannelHealthHealthy, healthEnv.Data.Channels["1"].HealthStatus)

	// POST /channels/:id/probe
	w = httptest.NewRecorder()
	r.ServeHTTP(w, httptest.NewRequest(http.MethodPost, "/api/v1/admin/channels/1/probe", bytes.NewBufferString(`{"include_e2e":false}`)))
	require.Equal(t, http.StatusOK, w.Code)
	require.Contains(t, w.Body.String(), `"channel_id":1`)

	// POST /channels/invalid/probe -> 400
	w = httptest.NewRecorder()
	r.ServeHTTP(w, httptest.NewRequest(http.MethodPost, "/api/v1/admin/channels/abc/probe", bytes.NewBufferString(`{}`)))
	require.Equal(t, http.StatusBadRequest, w.Code)

	// POST /channels/probe-all
	w = httptest.NewRecorder()
	r.ServeHTTP(w, httptest.NewRequest(http.MethodPost, "/api/v1/admin/channels/probe-all", bytes.NewBufferString(`{"include_e2e":false}`)))
	require.Equal(t, http.StatusOK, w.Code)

	// POST /channel-monitor-v3/sync-channels
	w = httptest.NewRecorder()
	r.ServeHTTP(w, httptest.NewRequest(http.MethodPost, "/api/v1/admin/channel-monitor-v3/sync-channels", bytes.NewBufferString(`{"enable_v3_mode":false,"enable_idle_probe":false}`)))
	require.Equal(t, http.StatusOK, w.Code)
	require.Contains(t, w.Body.String(), `"categories_created":2`)

	// Proxy allowed route
	w = httptest.NewRecorder()
	r.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/api/v1/admin/team-pool/teams/5/slots", nil))
	require.Equal(t, http.StatusOK, w.Code)
	require.Contains(t, w.Body.String(), `"vm-1"`)

	// Proxy rejected route (disallowed action)
	w = httptest.NewRecorder()
	r.ServeHTTP(w, httptest.NewRequest(http.MethodPost, "/api/v1/admin/team-pool/teams/5/slots/vm-1/shell", bytes.NewBufferString(`{}`)))
	require.Equal(t, http.StatusForbidden, w.Code)

	// Proxy invalid team ID
	w = httptest.NewRecorder()
	r.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/api/v1/admin/team-pool/teams/0/slots", nil))
	require.Equal(t, http.StatusBadRequest, w.Code)
}
