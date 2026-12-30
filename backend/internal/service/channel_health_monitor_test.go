package service

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/Wei-Shaw/sub2api/internal/config"
	"github.com/stretchr/testify/require"
)

type chHealthChannelRepoStub struct {
	ChannelRepository
	channels []Channel
	pricing  map[int64][]ChannelModelPricing
}

func (s *chHealthChannelRepoStub) ListAll(_ context.Context) ([]Channel, error) {
	out := make([]Channel, len(s.channels))
	copy(out, s.channels)
	return out, nil
}

func (s *chHealthChannelRepoStub) GetByID(_ context.Context, id int64) (*Channel, error) {
	for i := range s.channels {
		if s.channels[i].ID == id {
			cp := s.channels[i]
			return &cp, nil
		}
	}
	return nil, nil
}

func (s *chHealthChannelRepoStub) GetGroupIDs(_ context.Context, id int64) ([]int64, error) {
	for i := range s.channels {
		if s.channels[i].ID == id {
			return append([]int64(nil), s.channels[i].GroupIDs...), nil
		}
	}
	return nil, nil
}

func (s *chHealthChannelRepoStub) ListModelPricing(_ context.Context, channelID int64) ([]ChannelModelPricing, error) {
	return s.pricing[channelID], nil
}

type chHealthGroupRepoStub struct {
	GroupRepository
	groups        map[int64]*Group
	groupAccounts map[int64][]int64
}

func (s *chHealthGroupRepoStub) GetByID(_ context.Context, id int64) (*Group, error) {
	return s.groups[id], nil
}

func (s *chHealthGroupRepoStub) GetAccountIDsByGroupIDs(_ context.Context, groupIDs []int64) ([]int64, error) {
	seen := make(map[int64]bool)
	out := []int64{}
	for _, gid := range groupIDs {
		for _, aid := range s.groupAccounts[gid] {
			if !seen[aid] {
				seen[aid] = true
				out = append(out, aid)
			}
		}
	}
	return out, nil
}

type chHealthAccountRepoStub struct {
	AccountRepository
	accounts map[int64]*Account
	updated  int
}

func (s *chHealthAccountRepoStub) GetByIDs(_ context.Context, ids []int64) ([]*Account, error) {
	out := make([]*Account, 0, len(ids))
	for _, id := range ids {
		if a := s.accounts[id]; a != nil {
			cp := *a
			out = append(out, &cp)
		}
	}
	return out, nil
}

func (s *chHealthAccountRepoStub) Update(_ context.Context, _ *Account) error {
	s.updated++
	return nil
}

func (s *chHealthAccountRepoStub) ListActive(_ context.Context) ([]Account, error) {
	out := make([]Account, 0, len(s.accounts))
	for _, a := range s.accounts {
		if a != nil && a.Status == StatusActive {
			out = append(out, *a)
		}
	}
	return out, nil
}

type recordedModelSyncCall struct {
	accountID int64
	options   UpstreamModelSyncOptions
}

type upstreamModelSyncerStub struct {
	mu      sync.Mutex
	calls   []recordedModelSyncCall
	errByID map[int64]error
}

func (s *upstreamModelSyncerStub) SyncUpstreamModelCatalogWithOptions(_ context.Context, account *Account, options UpstreamModelSyncOptions) (*UpstreamModelCatalog, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.calls = append(s.calls, recordedModelSyncCall{accountID: account.ID, options: options})
	if s.errByID != nil {
		if err, ok := s.errByID[account.ID]; ok {
			return nil, err
		}
	}
	return &UpstreamModelCatalog{
		Models:          []string{"gemini-4-neon"},
		DiscoverySource: "upstream",
		Applied:         true,
		Changed:         true,
	}, nil
}

type chHealthTeamPoolRepoStub struct {
	TeamExclusivePoolRepository
	overviews []AdminTeamExclusivePoolOverview
}

func (s *chHealthTeamPoolRepoStub) ListTeamsWithExclusivePools(_ context.Context) ([]AdminTeamExclusivePoolOverview, error) {
	return s.overviews, nil
}

type chHealthOpsRepoStub struct {
	OpsRepository
	mu        sync.Mutex
	nextID    int64
	created   []*OpsAlertEvent
	resolved  map[int64]string
}

func (s *chHealthOpsRepoStub) CreateAlertEvent(_ context.Context, ev *OpsAlertEvent) (*OpsAlertEvent, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.nextID++
	cp := *ev
	cp.ID = s.nextID
	s.created = append(s.created, &cp)
	return &cp, nil
}

func (s *chHealthOpsRepoStub) UpdateAlertEventStatus(_ context.Context, id int64, status string, _ *time.Time) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.resolved == nil {
		s.resolved = make(map[int64]string)
	}
	s.resolved[id] = status
	return nil
}

type chHealthSettingRepoStub struct {
	SettingRepository
	mu     sync.Mutex
	values map[string]string
}

func (s *chHealthSettingRepoStub) GetValue(_ context.Context, key string) (string, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if v, ok := s.values[key]; ok {
		return v, nil
	}
	return "", ErrSettingNotFound
}

func (s *chHealthSettingRepoStub) GetMultiple(_ context.Context, keys []string) (map[string]string, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	out := make(map[string]string, len(keys))
	for _, k := range keys {
		if v, ok := s.values[k]; ok {
			out[k] = v
		}
	}
	return out, nil
}

func (s *chHealthSettingRepoStub) Set(_ context.Context, key, val string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.values == nil {
		s.values = make(map[string]string)
	}
	s.values[key] = val
	return nil
}

type chHealthRouterStub struct {
	calls int
}

func (r *chHealthRouterStub) route(_ context.Context, _ *Group, model string, _ map[int64]struct{}) (*pelicanGroupRoute, error) {
	r.calls++
	return &pelicanGroupRoute{
		account: &Account{ID: 901, Name: "probe-acc", Platform: PlatformOpenAI},
		model:   model,
		release: func() {},
	}, nil
}

func solveArithmeticFromPrompt(prompt string) string {
	re := regexp.MustCompile(`(\d+)\s*([+-])\s*(\d+)\s*=\s*\?`)
	matches := re.FindAllStringSubmatch(prompt, -1)
	if len(matches) == 0 {
		return "0"
	}
	m := matches[len(matches)-1]
	a, _ := strconv.Atoi(m[1])
	b, _ := strconv.Atoi(m[3])
	if m[2] == "+" {
		return strconv.Itoa(a + b)
	}
	return strconv.Itoa(a - b)
}

func TestChannelHealth_GetChannelsHealthAggregation(t *testing.T) {
	now := time.Now()
	future := now.Add(10 * time.Minute)
	teamID := int64(5)
	teamChID := int64(10)
	anthropicAccID := int64(101)
	openaiAccID := int64(102)
	anthropicGrpID := int64(201)
	openaiGrpID := int64(202)

	bff := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		require.Equal(t, "/internal/admin/team-pools/health", r.URL.Path)
		require.Equal(t, "test-secret", r.Header.Get("X-Internal-Secret"))
		_ = json.NewEncoder(w).Encode(map[string]any{
			"code":    0,
			"message": "ok",
			"data": BFFTeamPoolsHealthResponse{
				CheckedAt:       now,
				VM2APIReachable: true,
				Teams: []TeamHealthSummary{{
					TeamID:           teamID,
					TeamName:         "Trial Team",
					TeamStatus:       "active",
					ChannelID:        &teamChID,
					HealthStatus:     ChannelHealthHealthy,
					TotalSlots:       2,
					OnlineSlots:      2,
					SchedulableSlots: 2,
					Platforms: []TeamPlatformHealthSummary{
						{
							Platform:     PlatformAnthropic,
							Label:        "Claude",
							GroupID:      &anthropicGrpID,
							AccountID:    &anthropicAccID,
							HealthStatus: ChannelHealthEmpty,
						},
						{
							Platform:         PlatformOpenAI,
							Label:            "Codex",
							GroupID:          &openaiGrpID,
							AccountID:        &openaiAccID,
							HealthStatus:     ChannelHealthHealthy,
							TotalSlots:       2,
							OnlineSlots:      2,
							SchedulableSlots: 2,
						},
					},
				}},
			},
		})
	}))
	defer bff.Close()

	svc := NewChannelHealthMonitorService(
		&chHealthChannelRepoStub{
			channels: []Channel{
				{ID: 1, Name: "Public Healthy", Status: StatusActive, GroupIDs: []int64{11}},
				{ID: 2, Name: "Public Degraded", Status: StatusActive, GroupIDs: []int64{12}},
				{ID: 3, Name: "Public Down", Status: StatusActive, GroupIDs: []int64{13}},
				{ID: 4, Name: "Public Empty", Status: StatusActive, GroupIDs: []int64{14}},
				{ID: teamChID, Name: "Team Exclusive", Status: StatusActive, GroupIDs: []int64{anthropicGrpID, openaiGrpID}},
			},
		},
		&chHealthGroupRepoStub{
			groupAccounts: map[int64][]int64{
				11: {1},
				12: {2, 3},
				13: {4},
			},
		},
		&chHealthAccountRepoStub{
			accounts: map[int64]*Account{
				1: {ID: 1, Status: StatusActive, Schedulable: true},
				2: {ID: 2, Status: StatusActive, Schedulable: true},
				3: {ID: 3, Status: StatusError, Schedulable: false, RateLimitResetAt: &future},
				4: {ID: 4, Status: StatusActive, Schedulable: false, TempUnschedulableUntil: &future},
			},
		},
		NewTeamExclusivePoolService(&chHealthTeamPoolRepoStub{
			overviews: []AdminTeamExclusivePoolOverview{{
				TeamID:    teamID,
				TeamName:  "Trial Team",
				ChannelID: &teamChID,
			}},
		}),
		nil, nil, nil, nil,
	)
	svc.bffInternalURL = bff.URL
	svc.bffInternalSecret = "test-secret"

	res, err := svc.GetChannelsHealth(context.Background(), true)
	require.NoError(t, err)
	require.True(t, res.VM2APIReachable)
	require.Equal(t, ChannelHealthSummary{
		TotalChannels:  5,
		Healthy:        2,
		Degraded:       1,
		Down:           1,
		Empty:          1,
		Unreachable:    0,
		TeamChannels:   1,
		PublicChannels: 4,
	}, res.Summary)

	require.Equal(t, ChannelHealthHealthy, res.Channels["1"].HealthStatus)
	require.Equal(t, ChannelHealthDegraded, res.Channels["2"].HealthStatus)
	require.Equal(t, 1, res.Channels["2"].PublicStats.ErrorAccounts)
	require.Equal(t, 1, res.Channels["2"].PublicStats.RateLimitedAccounts)
	require.Equal(t, ChannelHealthDown, res.Channels["3"].HealthStatus)
	require.Equal(t, 1, res.Channels["3"].PublicStats.TempUnschedulableAccounts)
	require.Equal(t, ChannelHealthEmpty, res.Channels["4"].HealthStatus)
	require.Equal(t, ChannelHealthKindTeamExclusive, res.Channels["10"].Kind)
	require.Equal(t, ChannelHealthHealthy, res.Channels["10"].HealthStatus)

	require.Equal(t, ChannelHealthEmpty, res.AccountPoolBadges["101"].HealthStatus)
	require.Equal(t, 2, res.AccountPoolBadges["102"].OnlineSlots)
	require.Equal(t, ChannelHealthHealthy, res.AccountPoolBadges["102"].HealthStatus)

	require.True(t, svc.IsEmptyTeamExclusiveGroup(context.Background(), anthropicGrpID))
	require.False(t, svc.IsEmptyTeamExclusiveGroup(context.Background(), openaiGrpID))
	require.False(t, svc.IsEmptyTeamExclusiveGroup(context.Background(), 999999))
}

func TestChannelHealth_ProbeSkipsEmptyPoolAndRunsActiveE2E(t *testing.T) {
	teamID := int64(5)
	teamChID := int64(10)
	anthropicGrpID := int64(201)
	openaiGrpID := int64(202)
	router := &chHealthRouterStub{}
	var ranModels []string
	pelican := &PelicanGroupTestService{
		groups: &chHealthGroupRepoStub{
			groups: map[int64]*Group{
				anthropicGrpID: {ID: anthropicGrpID, Name: "Trial · Claude", Platform: PlatformAnthropic, Status: StatusActive},
				openaiGrpID:    {ID: openaiGrpID, Name: "Trial · Codex", Platform: PlatformOpenAI, Status: StatusActive},
			},
		},
		router: router,
		runAccount: func(_ context.Context, _ int64, model string, cfg *PelicanTestConfig) (*ScheduledTestResult, error) {
			ranModels = append(ranModels, model)
			return &ScheduledTestResult{
				Status:       "success",
				ResponseText: solveArithmeticFromPrompt(cfg.Prompt),
				LatencyMs:    120,
			}, nil
		},
		now: time.Now,
	}

	bff := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		require.Equal(t, http.MethodPost, r.Method)
		require.Equal(t, "/internal/admin/team-pools/5/probe", r.URL.Path)
		_ = json.NewEncoder(w).Encode(map[string]any{
			"code": 0,
			"data": BFFTeamProbeResponse{
				TeamID:   teamID,
				ProbedAt: time.Now(),
				Health: &TeamHealthSummary{
					TeamID:       teamID,
					TeamName:     "Trial Team",
					ChannelID:    &teamChID,
					HealthStatus: ChannelHealthHealthy,
					Platforms: []TeamPlatformHealthSummary{
						{Platform: PlatformAnthropic, Label: "Claude", GroupID: &anthropicGrpID, HealthStatus: ChannelHealthEmpty, OnlineSlots: 0},
						{Platform: PlatformOpenAI, Label: "Codex", GroupID: &openaiGrpID, HealthStatus: ChannelHealthHealthy, OnlineSlots: 2},
					},
				},
			},
		})
	}))
	defer bff.Close()

	svc := NewChannelHealthMonitorService(
		&chHealthChannelRepoStub{
			channels: []Channel{{ID: teamChID, Name: "Trial Exclusive", Status: StatusActive, GroupIDs: []int64{anthropicGrpID, openaiGrpID}}},
		},
		pelican.groups.(*chHealthGroupRepoStub),
		&chHealthAccountRepoStub{},
		NewTeamExclusivePoolService(&chHealthTeamPoolRepoStub{
			overviews: []AdminTeamExclusivePoolOverview{{
				TeamID:    teamID,
				TeamName:  "Trial Team",
				ChannelID: &teamChID,
				Pools: []TeamExclusivePool{
					{TeamID: teamID, Platform: PlatformAnthropic, ExclusiveGroupID: &anthropicGrpID, ChannelID: &teamChID},
					{TeamID: teamID, Platform: PlatformOpenAI, ExclusiveGroupID: &openaiGrpID, ChannelID: &teamChID},
				},
			}},
		}),
		pelican, nil, nil, nil,
	)
	svc.bffInternalURL = bff.URL
	svc.bffInternalSecret = "test-secret"

	resp, err := svc.ProbeChannel(context.Background(), teamChID, ChannelProbeRequest{IncludeE2E: true, Platform: "all"})
	require.NoError(t, err)
	require.Len(t, resp.E2EResults, 2)
	require.Equal(t, "skipped", resp.E2EResults[0].Status)
	require.Equal(t, "空池未上号", resp.E2EResults[0].Message)
	require.Equal(t, "success", resp.E2EResults[1].Status)
	require.Equal(t, "gpt-5.1-codex-mini", resp.E2EResults[1].Model)
	require.Equal(t, []string{"gpt-5.1-codex-mini"}, ranModels)
	require.Equal(t, 1, router.calls)
}

func TestChannelHealth_AlertFireDedupResolve(t *testing.T) {
	opsRepo := &chHealthOpsRepoStub{}
	settingRepo := &chHealthSettingRepoStub{values: map[string]string{
		SettingKeyOpsMonitoringEnabled: "true",
	}}
	opsSvc := NewOpsService(opsRepo, settingRepo, &config.Config{Ops: config.OpsConfig{Enabled: true}}, nil, nil, nil, nil, nil, nil, nil, nil)
	accRepo := &chHealthAccountRepoStub{}
	teamChID := int64(10)

	svc := NewChannelHealthMonitorService(nil, nil, accRepo, nil, nil, opsSvc, nil, nil)

	// 1. Entering degraded fires P2
	svc.evaluateTeamAlerts(context.Background(), TeamHealthSummary{
		TeamID: 5, TeamName: "Trial", ChannelID: &teamChID,
		Platforms: []TeamPlatformHealthSummary{{Platform: PlatformOpenAI, Label: "Codex", HealthStatus: ChannelHealthDegraded, OnlineSlots: 1, TotalSlots: 2}},
	})
	require.Len(t, opsRepo.created, 1)
	require.Equal(t, "P2", opsRepo.created[0].Severity)
	require.Equal(t, int64(0), opsRepo.created[0].RuleID)
	require.Equal(t, channelHealthAlertSource, opsRepo.created[0].Dimensions["source"])

	// 2. Staying degraded or moving to down deduplicates
	svc.evaluateTeamAlerts(context.Background(), TeamHealthSummary{
		TeamID: 5, TeamName: "Trial", ChannelID: &teamChID,
		Platforms: []TeamPlatformHealthSummary{{Platform: PlatformOpenAI, Label: "Codex", HealthStatus: ChannelHealthDown, OnlineSlots: 0, TotalSlots: 2}},
	})
	require.Len(t, opsRepo.created, 1)

	// 3. Returning to healthy resolves alert
	svc.evaluateTeamAlerts(context.Background(), TeamHealthSummary{
		TeamID: 5, TeamName: "Trial", ChannelID: &teamChID,
		Platforms: []TeamPlatformHealthSummary{{Platform: PlatformOpenAI, Label: "Codex", HealthStatus: ChannelHealthHealthy, OnlineSlots: 2, TotalSlots: 2}},
	})
	require.Equal(t, OpsAlertStatusResolved, opsRepo.resolved[opsRepo.created[0].ID])

	// 4. Subsequent down fires a fresh P1 alert
	svc.evaluateTeamAlerts(context.Background(), TeamHealthSummary{
		TeamID: 5, TeamName: "Trial", ChannelID: &teamChID,
		Platforms: []TeamPlatformHealthSummary{{Platform: PlatformOpenAI, Label: "Codex", HealthStatus: ChannelHealthDown, OnlineSlots: 0, TotalSlots: 2}},
	})
	require.Len(t, opsRepo.created, 2)
	require.Equal(t, "P1", opsRepo.created[1].Severity)

	// 5. Returning to empty resolves it too; never disables accounts
	svc.evaluateTeamAlerts(context.Background(), TeamHealthSummary{
		TeamID: 5, TeamName: "Trial", ChannelID: &teamChID,
		Platforms: []TeamPlatformHealthSummary{{Platform: PlatformOpenAI, Label: "Codex", HealthStatus: ChannelHealthEmpty}},
	})
	require.Equal(t, OpsAlertStatusResolved, opsRepo.resolved[opsRepo.created[1].ID])
	require.Equal(t, 0, accRepo.updated)
}

func TestChannelHealth_SyncChannelsToMonitorV3Idempotent(t *testing.T) {
	v3Repo := &monitorV3RepoFake{claims: make(map[string]int64)}
	settingRepo := &chHealthSettingRepoStub{values: map[string]string{
		SettingKeyChannelMonitorEnabled: "true",
		SettingKeyChannelMonitorMode:    ChannelMonitorModeV1,
	}}
	settingSvc := NewSettingService(settingRepo, &config.Config{})
	groupRepo := &chHealthGroupRepoStub{
		groups: map[int64]*Group{
			11: {ID: 11, Name: "Public Claude", Platform: PlatformAnthropic, Status: StatusActive},
			21: {ID: 21, Name: "Trial · Codex", Platform: PlatformOpenAI, Status: StatusActive},
		},
	}
	v3Svc := NewChannelMonitorV3Service(v3Repo, groupRepo)
	teamChID := int64(2)

	svc := NewChannelHealthMonitorService(
		&chHealthChannelRepoStub{
			channels: []Channel{
				{ID: 1, Name: "Public Ch", Status: StatusActive, GroupIDs: []int64{11}},
				{ID: teamChID, Name: "Trial Ch", Status: StatusActive, GroupIDs: []int64{21}},
			},
		},
		groupRepo,
		nil,
		NewTeamExclusivePoolService(&chHealthTeamPoolRepoStub{
			overviews: []AdminTeamExclusivePoolOverview{{TeamID: 5, TeamName: "Trial", ChannelID: &teamChID}},
		}),
		nil, nil, v3Svc, settingSvc,
	)

	first, err := svc.SyncChannelsToMonitorV3(context.Background(), true, true)
	require.NoError(t, err)
	require.Equal(t, 2, first.CategoriesCreated)
	require.Equal(t, 2, first.ComponentsCreated)
	require.Equal(t, 0, first.ComponentsExisting)
	require.Equal(t, ChannelMonitorModeV3, first.Mode)
	for _, c := range v3Repo.components {
		require.Equal(t, ChannelMonitorV3VisibilityGroup, c.Visibility)
	}

	second, err := svc.SyncChannelsToMonitorV3(context.Background(), false, false)
	require.NoError(t, err)
	require.Equal(t, 0, second.CategoriesCreated)
	require.Equal(t, 0, second.ComponentsCreated)
	require.Equal(t, 2, second.ComponentsExisting)
	require.Equal(t, ChannelMonitorModeV3, second.Mode)
}

func TestChannelHealth_ProxyWhitelist(t *testing.T) {
	var seenPath, seenQuery, seenMethod, seenSecret string
	bff := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		seenPath = r.URL.Path
		seenQuery = r.URL.RawQuery
		seenMethod = r.Method
		seenSecret = r.Header.Get("X-Internal-Secret")
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"code":0,"data":{"ok":true}}`))
	}))
	defer bff.Close()

	svc := NewChannelHealthMonitorService(nil, nil, nil, nil, nil, nil, nil, nil)
	svc.bffInternalURL = bff.URL
	svc.bffInternalSecret = "top-secret-value"

	// Allowed routes
	status, _, body, err := svc.ProxyAdminTeamPool(context.Background(), 5, "/slots/vm-1/probe", "fast=1", http.MethodPost, strings.NewReader(`{}`), "application/json")
	require.NoError(t, err)
	require.Equal(t, http.StatusOK, status)
	require.Equal(t, "/internal/admin/teams/5/slots/vm-1/probe", seenPath)
	require.Equal(t, "fast=1", seenQuery)
	require.Equal(t, http.MethodPost, seenMethod)
	require.Equal(t, "top-secret-value", seenSecret)
	require.Contains(t, string(body), `"ok":true`)

	for _, tc := range []struct {
		method string
		path   string
	}{
		{http.MethodGet, "pool"},
		{http.MethodGet, "capabilities"},
		{http.MethodGet, "unassigned-slots"},
		{http.MethodGet, "slots"},
		{http.MethodPost, "slots"},
		{http.MethodPost, "slots/claim"},
		{http.MethodPost, "slots/batch-import-rt"},
		{http.MethodGet, "slots/vm-1"},
		{http.MethodDelete, "slots/vm-1"},
		{http.MethodPost, "slots/vm-1/switch-proxy"},
		{http.MethodPost, "slots/vm-1/import-credential"},
		{http.MethodGet, "proxies"},
		{http.MethodPost, "proxies/import"},
		{http.MethodDelete, "proxies/px-1"},
		{http.MethodPost, "proxies/px-1/bind"},
		{http.MethodGet, "pools/openai/config"},
		{http.MethodPatch, "pools/openai/config"},
		{http.MethodPut, "pools/gemini/members"},
		{http.MethodPost, "pools/anthropic/reset-sticky"},
		{http.MethodGet, "monitor/overview"},
	} {
		_, _, _, err := svc.ProxyAdminTeamPool(context.Background(), 5, tc.path, "", tc.method, nil, "")
		require.NoError(t, err, "expected allowed %s %s", tc.method, tc.path)
	}

	// Rejected routes
	for _, tc := range []struct {
		method string
		path   string
	}{
		{http.MethodGet, "../internal/secret"},
		{http.MethodGet, "slots/../secret"},
		{http.MethodGet, `slots\..\secret`},
		{http.MethodGet, "slots/%2e%2e/secret"},
		{http.MethodGet, "slots//vm-1"},
		{http.MethodPost, "slots/vm-1/shell"},
		{http.MethodPost, "slots/vm-1/unknown-action"},
		{http.MethodGet, "slots/vm-1/probe"},
		{http.MethodGet, "slots/vm-1/switch-proxy"},
		{http.MethodGet, "slots/claim"},
		{http.MethodGet, "slots/batch-import-rt"},
		{http.MethodGet, "slots/vm-1/import-credential"},
		{http.MethodPut, "slots"},
		{http.MethodDelete, "capabilities"},
		{http.MethodPost, "proxies/px-1/hack"},
		{http.MethodGet, "pools/invalid/config"},
		{http.MethodDelete, "pools/openai/config"},
		{http.MethodPost, "monitor/overview"},
		{http.MethodGet, "monitor/events"},
		{http.MethodGet, ""},
	} {
		_, _, _, err := svc.ProxyAdminTeamPool(context.Background(), 5, tc.path, "", tc.method, io.NopCloser(strings.NewReader("")), "")
		require.Error(t, err, "expected rejected %s %s", tc.method, tc.path)
	}
}

func TestChannelMonitorV3Prober_SkipsEmptyTeamPool(t *testing.T) {
	v3Repo := &monitorV3RepoFake{claims: make(map[string]int64)}
	llmCalled := false
	pelican := &PelicanGroupTestService{
		groups: &chHealthGroupRepoStub{
			groups: map[int64]*Group{
				201: {ID: 201, Name: "Trial · Claude", Platform: PlatformAnthropic, Status: StatusActive},
			},
		},
		runAccount: func(_ context.Context, _ int64, _ string, _ *PelicanTestConfig) (*ScheduledTestResult, error) {
			llmCalled = true
			return &ScheduledTestResult{Status: "success", ResponseText: "1"}, nil
		},
		now: time.Now,
	}
	prober := NewChannelMonitorV3Prober(v3Repo, pelican, nil)
	prober.SetTeamPoolEmptyCheck(func(_ context.Context, groupID int64) bool {
		return groupID == 201
	})
	prober.runOne(context.Background(), channelMonitorV3ProbeTarget{
		GroupID: 201,
		Model:   "claude-sonnet-4-5",
	}, time.Now().Truncate(time.Minute), 5)

	require.False(t, llmCalled)
	require.Empty(t, v3Repo.claims)
	require.Empty(t, v3Repo.finished)
}

func TestChannelHealth_SyncEligibleUpstreamModels_ScopeAndProtection(t *testing.T) {
	teamAccID := int64(148)
	accounts := map[int64]*Account{
		// Eligible: team exclusive pool account (no pool_mode flag needed)
		teamAccID: {
			ID: teamAccID, Name: "vm2api-team-5-gemini", Platform: PlatformGemini,
			Type: AccountTypeAPIKey, Status: StatusActive, Schedulable: true,
		},
		// Eligible: extra.pool_mode = true
		201: {
			ID: 201, Name: "pool-extra", Platform: PlatformOpenAI,
			Type: AccountTypeAPIKey, Status: StatusActive, Schedulable: true,
			Extra: map[string]any{"pool_mode": true},
		},
		// Eligible: credentials.pool_mode = true
		202: {
			ID: 202, Name: "pool-creds", Platform: PlatformAnthropic,
			Type: AccountTypeAPIKey, Status: StatusActive, Schedulable: true,
			Credentials: map[string]any{"pool_mode": true},
		},
		// Eligible: explicit opt-in
		203: {
			ID: 203, Name: "public-opt-in", Platform: PlatformOpenAI,
			Type: AccountTypeAPIKey, Status: StatusActive, Schedulable: true,
			Extra: map[string]any{"model_whitelist_auto_sync": map[string]any{"enabled": true}},
		},
		// Protected: curated public account (tokease-*) with model_mapping and nil Extra
		301: {
			ID: 301, Name: "tokease-原厂直连-zp3", Platform: PlatformOpenAI,
			Type: AccountTypeAPIKey, Status: StatusActive, Schedulable: true,
			Credentials: map[string]any{"model_mapping": map[string]any{"deepseek-v3": "deepseek-v3", "glm-4.6": "glm-4.6"}},
		},
		// Protected: explicit opt-out overrides pool_mode
		302: {
			ID: 302, Name: "pool-opt-out", Platform: PlatformGemini,
			Type: AccountTypeAPIKey, Status: StatusActive, Schedulable: true,
			Extra: map[string]any{"pool_mode": true, "model_whitelist_auto_sync": map[string]any{"enabled": false}},
		},
		// Protected: inactive
		303: {
			ID: 303, Name: "pool-inactive", Platform: PlatformOpenAI,
			Type: AccountTypeAPIKey, Status: StatusError, Schedulable: true,
			Extra: map[string]any{"pool_mode": true},
		},
		// Protected: non-schedulable
		304: {
			ID: 304, Name: "pool-unschedulable", Platform: PlatformOpenAI,
			Type: AccountTypeAPIKey, Status: StatusActive, Schedulable: false,
			Extra: map[string]any{"pool_mode": true},
		},
		// Protected: OAuth account
		305: {
			ID: 305, Name: "oauth-pool", Platform: PlatformGemini,
			Type: AccountTypeOAuth, Status: StatusActive, Schedulable: true,
			Extra: map[string]any{"pool_mode": true},
		},
	}

	syncer := &upstreamModelSyncerStub{}
	svc := NewChannelHealthMonitorService(
		nil, nil,
		&chHealthAccountRepoStub{accounts: accounts},
		NewTeamExclusivePoolService(&chHealthTeamPoolRepoStub{
			overviews: []AdminTeamExclusivePoolOverview{{
				TeamID: 5,
				Pools:  []TeamExclusivePool{{TeamID: 5, Platform: PlatformGemini, AccountID: &teamAccID}},
			}},
		}),
		nil, nil, nil, nil,
	)
	svc.SetUpstreamModelSyncer(syncer)

	count := svc.SyncEligibleUpstreamModels(context.Background(), true)
	require.Equal(t, 4, count)

	got := make(map[int64]UpstreamModelSyncOptions, len(syncer.calls))
	for _, c := range syncer.calls {
		got[c.accountID] = c.options
	}
	wantOpts := UpstreamModelSyncOptions{Apply: true, Automatic: true}
	require.Len(t, got, 4)
	require.Equal(t, wantOpts, got[teamAccID])
	require.Equal(t, wantOpts, got[201])
	require.Equal(t, wantOpts, got[202])
	require.Equal(t, wantOpts, got[203])
	for _, protectedID := range []int64{301, 302, 303, 304, 305} {
		_, synced := got[protectedID]
		require.False(t, synced, "account %d must not be auto-synced", protectedID)
	}
}

func TestChannelHealth_ProbeChannel_TriggersModelSyncForEligibleAccounts(t *testing.T) {
	teamID := int64(5)
	teamChID := int64(10)
	anthropicAccID := int64(146)
	openaiAccID := int64(147)
	geminiAccID := int64(148)
	geminiGrpID := int64(203)

	bff := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_ = json.NewEncoder(w).Encode(map[string]any{
			"code": 0,
			"data": BFFTeamProbeResponse{
				TeamID:   teamID,
				ProbedAt: time.Now(),
				Health: &TeamHealthSummary{
					TeamID:       teamID,
					TeamName:     "Trial Team",
					ChannelID:    &teamChID,
					HealthStatus: ChannelHealthHealthy,
					Platforms: []TeamPlatformHealthSummary{
						{Platform: PlatformGemini, Label: "Gemini", GroupID: &geminiGrpID, AccountID: &geminiAccID, HealthStatus: ChannelHealthHealthy, OnlineSlots: 1},
					},
				},
			},
		})
	}))
	defer bff.Close()

	syncer := &upstreamModelSyncerStub{
		errByID: map[int64]error{
			geminiAccID: errors.New("temporary upstream error"),
		},
	}
	svc := NewChannelHealthMonitorService(
		&chHealthChannelRepoStub{
			channels: []Channel{{ID: teamChID, Name: "Trial Exclusive", Status: StatusActive, GroupIDs: []int64{geminiGrpID}}},
		},
		&chHealthGroupRepoStub{groups: map[int64]*Group{geminiGrpID: {ID: geminiGrpID, Name: "Trial · Gemini", Platform: PlatformGemini, Status: StatusActive}}},
		&chHealthAccountRepoStub{
			accounts: map[int64]*Account{
				anthropicAccID: {ID: anthropicAccID, Name: "vm2api-team-5-anthropic", Platform: PlatformAnthropic, Type: AccountTypeAPIKey, Status: StatusActive, Schedulable: true, Extra: map[string]any{"pool_mode": true}},
				openaiAccID:    {ID: openaiAccID, Name: "vm2api-team-5-openai", Platform: PlatformOpenAI, Type: AccountTypeAPIKey, Status: StatusActive, Schedulable: true, Extra: map[string]any{"pool_mode": true}},
				geminiAccID:    {ID: geminiAccID, Name: "vm2api-team-5-gemini", Platform: PlatformGemini, Type: AccountTypeAPIKey, Status: StatusActive, Schedulable: true, Extra: map[string]any{"pool_mode": true}},
			},
		},
		NewTeamExclusivePoolService(&chHealthTeamPoolRepoStub{
			overviews: []AdminTeamExclusivePoolOverview{{
				TeamID:    teamID,
				TeamName:  "Trial Team",
				ChannelID: &teamChID,
				Pools: []TeamExclusivePool{
					{TeamID: teamID, Platform: PlatformAnthropic, AccountID: &anthropicAccID, ChannelID: &teamChID},
					{TeamID: teamID, Platform: PlatformOpenAI, AccountID: &openaiAccID, ChannelID: &teamChID},
					{TeamID: teamID, Platform: PlatformGemini, AccountID: &geminiAccID, ExclusiveGroupID: &geminiGrpID, ChannelID: &teamChID},
				},
			}},
		}),
		nil, nil, nil, nil,
	)
	svc.bffInternalURL = bff.URL
	svc.bffInternalSecret = "test-secret"
	svc.SetUpstreamModelSyncer(syncer)

	resp, err := svc.ProbeChannel(context.Background(), teamChID, ChannelProbeRequest{IncludeE2E: false, Platform: "gemini"})
	require.NoError(t, err)
	require.Equal(t, ChannelHealthHealthy, resp.HealthStatus)

	require.Len(t, syncer.calls, 1)
	require.Equal(t, geminiAccID, syncer.calls[0].accountID)
	require.Equal(t, UpstreamModelSyncOptions{Apply: true, Automatic: false, WhitelistOnly: true}, syncer.calls[0].options)
}
