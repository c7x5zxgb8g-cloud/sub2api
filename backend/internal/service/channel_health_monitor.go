package service

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"os"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/Wei-Shaw/sub2api/internal/config"
	infraerrors "github.com/Wei-Shaw/sub2api/internal/pkg/errors"
)

const (
	ChannelHealthHealthy     = "healthy"
	ChannelHealthDegraded    = "degraded"
	ChannelHealthDown        = "down"
	ChannelHealthEmpty       = "empty"
	ChannelHealthUnreachable = "unreachable"

	ChannelHealthKindPublic        = "public"
	ChannelHealthKindTeamExclusive = "team_exclusive"

	channelHealthPollInterval = 60 * time.Second
	channelHealthCacheTTL     = 30 * time.Second
	channelHealthE2ETimeout   = 45 * time.Second

	channelUpstreamModelSyncInterval     = 10 * time.Minute
	channelUpstreamModelSyncInitialDelay = 15 * time.Second
	channelUpstreamModelSyncTimeout      = 15 * time.Second
	channelUpstreamModelSyncConcurrency  = 3

	channelHealthCategoryPublic = "公共渠道"
	channelHealthCategoryTeam   = "团队专属号池"
	channelHealthAlertSource    = "team_pool_health"
)

type upstreamModelSyncer interface {
	SyncUpstreamModelCatalogWithOptions(ctx context.Context, account *Account, options UpstreamModelSyncOptions) (*UpstreamModelCatalog, error)
}

var (
	proxySegmentSafeRe = regexp.MustCompile(`^[A-Za-z0-9._-]+$`)
	allowedSlotActions = map[string]bool{
		"start":         true,
		"stop":          true,
		"probe":         true,
		"refresh":       true,
		"recover":       true,
		"diagnose":      true,
		"schedulable":   true,
		"kernel-switch":     true,
		"switch-proxy":      true,
		"test-chat":         true,
		"import-credential": true,
	}
	allowedProxyActions = map[string]bool{
		"probe":  true,
		"bind":   true,
		"unbind": true,
	}
	allowedTeamPoolPlatforms = map[string]bool{
		TeamExclusivePoolPlatformAnthropic: true,
		TeamExclusivePoolPlatformOpenAI:    true,
		TeamExclusivePoolPlatformGemini:    true,
	}
)

// AdminChannelsHealthResponse is the unified health overview for all public and team exclusive channels.
type AdminChannelsHealthResponse struct {
	CheckedAt         time.Time                   `json:"checked_at"`
	VM2APIReachable   bool                        `json:"vm2api_reachable"`
	VM2APIError       string                      `json:"vm2api_error,omitempty"`
	Summary           ChannelHealthSummary        `json:"summary"`
	Channels          map[string]ChannelHealthEntry `json:"channels"`
	AccountPoolBadges map[string]AccountPoolBadge `json:"account_pool_badges"`
}

type ChannelHealthSummary struct {
	TotalChannels  int `json:"total_channels"`
	Healthy        int `json:"healthy"`
	Degraded       int `json:"degraded"`
	Down           int `json:"down"`
	Empty          int `json:"empty"`
	Unreachable    int `json:"unreachable"`
	TeamChannels   int `json:"team_channels"`
	PublicChannels int `json:"public_channels"`
}

type ChannelHealthEntry struct {
	ChannelID    int64                     `json:"channel_id"`
	ChannelName  string                    `json:"channel_name"`
	Kind         string                    `json:"kind"`
	TeamID       *int64                    `json:"team_id,omitempty"`
	TeamName     string                    `json:"team_name,omitempty"`
	HealthStatus string                    `json:"health_status"`
	PublicStats  *PublicChannelHealthStats `json:"public_stats,omitempty"`
	TeamPool     *TeamHealthSummary        `json:"team_pool,omitempty"`
	Issues       []string                  `json:"issues"`
	LastE2EProbe *ChannelE2EProbeSnapshot  `json:"last_e2e_probe,omitempty"`
}

type PublicChannelHealthStats struct {
	TotalAccounts             int `json:"total_accounts"`
	ActiveAccounts            int `json:"active_accounts"`
	SchedulableAccounts       int `json:"schedulable_accounts"`
	ErrorAccounts             int `json:"error_accounts"`
	RateLimitedAccounts       int `json:"rate_limited_accounts"`
	TempUnschedulableAccounts int `json:"temp_unschedulable_accounts"`
}

type AccountPoolBadge struct {
	TeamID           int64  `json:"team_id"`
	TeamName         string `json:"team_name"`
	ChannelID        int64  `json:"channel_id"`
	Platform         string `json:"platform"`
	Label            string `json:"label"`
	HealthStatus     string `json:"health_status"`
	OnlineSlots      int    `json:"online_slots"`
	TotalSlots       int    `json:"total_slots"`
	SchedulableSlots int    `json:"schedulable_slots"`
}

type BFFTeamPoolsHealthResponse struct {
	CheckedAt       time.Time           `json:"checked_at"`
	VM2APIReachable bool                `json:"vm2api_reachable"`
	VM2APIError     string              `json:"vm2api_error,omitempty"`
	Teams           []TeamHealthSummary `json:"teams"`
}

type TeamHealthSummary struct {
	TeamID           int64                       `json:"team_id"`
	TeamName         string                      `json:"team_name"`
	TeamStatus       string                      `json:"team_status"`
	ChannelID        *int64                      `json:"channel_id,omitempty"`
	HealthStatus     string                      `json:"health_status"`
	TotalSlots       int                         `json:"total_slots"`
	OnlineSlots      int                         `json:"online_slots"`
	SchedulableSlots int                         `json:"schedulable_slots"`
	UnhealthySlots   int                         `json:"unhealthy_slots"`
	LowQuotaSlots    int                         `json:"low_quota_slots"`
	ProxyTotal       int                         `json:"proxy_total"`
	ProxyOK          int                         `json:"proxy_ok"`
	ProxyFailed      int                         `json:"proxy_failed"`
	TodayRequests    int64                       `json:"today_requests"`
	TodayCost        float64                     `json:"today_cost"`
	SuccessRate24h   *float64                    `json:"success_rate_24h,omitempty"`
	Inflight         int                         `json:"inflight"`
	Issues           []string                    `json:"issues"`
	Platforms        []TeamPlatformHealthSummary `json:"platforms"`
	Slots            []json.RawMessage           `json:"slots,omitempty"`
	Proxies          []json.RawMessage           `json:"proxies,omitempty"`
}

type TeamPlatformHealthSummary struct {
	Platform         string   `json:"platform"`
	Label            string   `json:"label"`
	GroupID          *int64   `json:"group_id,omitempty"`
	AccountID        *int64   `json:"account_id,omitempty"`
	VM2APIPoolID     string   `json:"vm2api_pool_id,omitempty"`
	PoolStatus       string   `json:"pool_status,omitempty"`
	HealthStatus     string   `json:"health_status"`
	TotalSlots       int      `json:"total_slots"`
	OnlineSlots      int      `json:"online_slots"`
	SchedulableSlots int      `json:"schedulable_slots"`
	UnhealthySlots   int      `json:"unhealthy_slots"`
	LowQuotaSlots    int      `json:"low_quota_slots"`
	TodayRequests    int64    `json:"today_requests"`
	TodayCost        float64  `json:"today_cost"`
	SuccessRate24h   *float64 `json:"success_rate_24h,omitempty"`
	Inflight         int      `json:"inflight"`
	Issues           []string `json:"issues"`
}

type BFFTeamProbeResponse struct {
	TeamID       int64                `json:"team_id"`
	ProbedAt     time.Time            `json:"probed_at"`
	SlotResults  []BFFProbeSlotResult `json:"slot_results"`
	ProxyResults []BFFProbeProxyResult `json:"proxy_results"`
	Health       *TeamHealthSummary   `json:"health,omitempty"`
}

type BFFProbeSlotResult struct {
	VMID     string `json:"vm_id"`
	Name     string `json:"name"`
	Platform string `json:"platform"`
	OK       bool   `json:"ok"`
	Error    string `json:"error,omitempty"`
}

type BFFProbeProxyResult struct {
	ProxyID string `json:"proxy_id"`
	OK      bool   `json:"ok"`
	Error   string `json:"error,omitempty"`
}

type ChannelProbeRequest struct {
	IncludeE2E bool   `json:"include_e2e"`
	Platform   string `json:"platform"`
	Model      string `json:"model"`
}

type ChannelE2EProbeResult struct {
	GroupID   int64     `json:"group_id"`
	GroupName string    `json:"group_name"`
	Platform  string    `json:"platform"`
	Model     string    `json:"model"`
	Status    string    `json:"status"` // "success" | "failed" | "skipped"
	LatencyMs int64     `json:"latency_ms"`
	Message   string    `json:"message"`
	CheckedAt time.Time `json:"checked_at"`
}

type ChannelE2EProbeSnapshot struct {
	ProbedAt  time.Time               `json:"probed_at"`
	OverallOK bool                    `json:"overall_ok"`
	Results   []ChannelE2EProbeResult `json:"results"`
}

type ChannelProbeResponse struct {
	ChannelID    int64                   `json:"channel_id"`
	ChannelName  string                  `json:"channel_name"`
	Kind         string                  `json:"kind"`
	HealthStatus string                  `json:"health_status"`
	ProbedAt     time.Time               `json:"probed_at"`
	ControlPlane any                     `json:"control_plane,omitempty"`
	E2EResults   []ChannelE2EProbeResult `json:"e2e_results"`
	Issues       []string                `json:"issues"`
}

type SyncMonitorV3Request struct {
	EnableV3Mode    bool `json:"enable_v3_mode"`
	EnableIdleProbe bool `json:"enable_idle_probe"`
}

type SyncMonitorV3Result struct {
	CategoriesCreated  int    `json:"categories_created"`
	ComponentsCreated  int    `json:"components_created"`
	ComponentsExisting int    `json:"components_existing"`
	Mode               string `json:"mode"`
}

type teamPlatformKey struct {
	teamID   int64
	platform string
}

type bffEnvelope struct {
	Code    int             `json:"code"`
	Reason  string          `json:"reason"`
	Message string          `json:"message"`
	Data    json.RawMessage `json:"data"`
}

// ChannelHealthMonitorService aggregates health across public channels and team
// exclusive pools, triggers control-plane & E2E probes, syncs V3 monitor
// components, proxies whitelisted admin team-pool actions, and deduplicates
// ops alert transitions on a 60s background poll.
type ChannelHealthMonitorService struct {
	channelRepo        ChannelRepository
	groupRepo          GroupRepository
	accountRepo        AccountRepository
	teamExclusivePools *TeamExclusivePoolService
	pelicanTests       *PelicanGroupTestService
	opsService         *OpsService
	monitorV3          *ChannelMonitorV3Service
	settingService     *SettingService
	modelSyncer        upstreamModelSyncer

	bffInternalURL        string
	bffInternalSecret     string
	httpClient            *http.Client
	proxyHTTPClient       *http.Client
	now                   func() time.Time
	pollInterval          time.Duration
	modelSyncInterval     time.Duration
	modelSyncInitialDelay time.Duration

	mu               sync.RWMutex
	cachedBFF        *BFFTeamPoolsHealthResponse
	cachedBFFAt      time.Time
	emptyGroupIDs    map[int64]bool
	latestE2E        map[int64]*ChannelE2EProbeSnapshot
	activeAlertIDs   map[teamPlatformKey]int64
	activeAlertLevel map[teamPlatformKey]string

	ctx       context.Context
	cancel    context.CancelFunc
	startOnce sync.Once
	stopOnce  sync.Once
}

func NewChannelHealthMonitorService(
	channelRepo ChannelRepository,
	groupRepo GroupRepository,
	accountRepo AccountRepository,
	teamExclusivePools *TeamExclusivePoolService,
	pelicanTests *PelicanGroupTestService,
	opsService *OpsService,
	monitorV3 *ChannelMonitorV3Service,
	settingService *SettingService,
) *ChannelHealthMonitorService {
	ctx, cancel := context.WithCancel(context.Background())
	return &ChannelHealthMonitorService{
		channelRepo:        channelRepo,
		groupRepo:          groupRepo,
		accountRepo:        accountRepo,
		teamExclusivePools: teamExclusivePools,
		pelicanTests:       pelicanTests,
		opsService:         opsService,
		monitorV3:          monitorV3,
		settingService:     settingService,
		bffInternalURL:     strings.TrimRight(strings.TrimSpace(os.Getenv("TEAM_POOL_BFF_INTERNAL_URL")), "/"),
		bffInternalSecret:  strings.TrimSpace(os.Getenv("TEAM_POOL_BFF_INTERNAL_SECRET")),
		httpClient:         &http.Client{Timeout: 15 * time.Second},
		proxyHTTPClient:    &http.Client{Timeout: 60 * time.Second},
		now:                   time.Now,
		pollInterval:          channelHealthPollInterval,
		modelSyncInterval:     channelUpstreamModelSyncInterval,
		modelSyncInitialDelay: channelUpstreamModelSyncInitialDelay,
		emptyGroupIDs:         make(map[int64]bool),
		latestE2E:          make(map[int64]*ChannelE2EProbeSnapshot),
		activeAlertIDs:     make(map[teamPlatformKey]int64),
		activeAlertLevel:   make(map[teamPlatformKey]string),
		ctx:                ctx,
		cancel:             cancel,
	}
}

// SetUpstreamModelSyncer attaches the service used for periodic and
// probe-triggered upstream model catalog synchronization.
func (s *ChannelHealthMonitorService) SetUpstreamModelSyncer(syncer upstreamModelSyncer) {
	if s == nil {
		return
	}
	s.modelSyncer = syncer
}

// ProvideChannelHealthMonitorService constructs the service and starts its 60s
// background poller and periodic upstream model sync only when cfg allows
// background jobs.
func ProvideChannelHealthMonitorService(
	channelRepo ChannelRepository,
	groupRepo GroupRepository,
	accountRepo AccountRepository,
	teamExclusivePools *TeamExclusivePoolService,
	pelicanTests *PelicanGroupTestService,
	opsService *OpsService,
	monitorV3 *ChannelMonitorV3Service,
	settingService *SettingService,
	accountTestService *AccountTestService,
	cfg *config.Config,
) *ChannelHealthMonitorService {
	svc := NewChannelHealthMonitorService(
		channelRepo,
		groupRepo,
		accountRepo,
		teamExclusivePools,
		pelicanTests,
		opsService,
		monitorV3,
		settingService,
	)
	if accountTestService != nil {
		svc.SetUpstreamModelSyncer(accountTestService)
	}
	startBackgroundService(cfg, svc)
	return svc
}

// Start launches the 60s background health poller and periodic upstream model sync loop.
func (s *ChannelHealthMonitorService) Start() {
	if s == nil {
		return
	}
	s.startOnce.Do(func() {
		go s.pollLoop()
		go s.modelSyncLoop()
	})
}

// Stop terminates the background health poller.
func (s *ChannelHealthMonitorService) Stop() {
	if s == nil {
		return
	}
	s.stopOnce.Do(s.cancel)
}

func (s *ChannelHealthMonitorService) modelSyncLoop() {
	delay := s.modelSyncInitialDelay
	if delay > 0 {
		timer := time.NewTimer(delay)
		defer timer.Stop()
		select {
		case <-s.ctx.Done():
			return
		case <-timer.C:
		}
	}
	s.SyncEligibleUpstreamModels(s.ctx, true)

	interval := s.modelSyncInterval
	if interval <= 0 {
		interval = channelUpstreamModelSyncInterval
	}
	ticker := time.NewTicker(interval)
	defer ticker.Stop()
	for {
		select {
		case <-s.ctx.Done():
			return
		case <-ticker.C:
			s.SyncEligibleUpstreamModels(s.ctx, true)
		}
	}
}

func extraBoolTrue(extra map[string]any, key string) bool {
	if extra == nil {
		return false
	}
	v, ok := extra[key]
	if !ok {
		return false
	}
	b, ok := v.(bool)
	return ok && b
}

func hasExplicitModelWhitelistAutoSyncEnabled(account *Account) bool {
	if account == nil || account.Extra == nil {
		return false
	}
	raw, exists := account.Extra[ModelWhitelistAutoSyncExtraKey]
	if !exists {
		return false
	}
	cfg, ok := raw.(map[string]any)
	if !ok {
		return false
	}
	enabled, ok := cfg["enabled"].(bool)
	return ok && enabled
}

func isEligibleForAutoUpstreamModelSync(account *Account, teamAccountIDs map[int64]bool) bool {
	if account == nil || account.ID <= 0 {
		return false
	}
	if account.Status != StatusActive || !account.Schedulable {
		return false
	}
	if account.Type != AccountTypeAPIKey {
		return false
	}
	if !account.ModelWhitelistAutoSyncEnabled() {
		return false
	}
	if teamAccountIDs != nil && teamAccountIDs[account.ID] {
		return true
	}
	if account.IsPoolMode() || extraBoolTrue(account.Extra, "pool_mode") {
		return true
	}
	return hasExplicitModelWhitelistAutoSyncEnabled(account)
}

// SyncEligibleUpstreamModels refreshes upstream model catalogs for team exclusive
// pool accounts, pool-mode accounts, and accounts explicitly opted in via
// extra.model_whitelist_auto_sync.enabled=true. Curated public accounts without
// an explicit opt-in are intentionally left untouched.
func (s *ChannelHealthMonitorService) SyncEligibleUpstreamModels(ctx context.Context, automatic bool) int {
	if s == nil || s.modelSyncer == nil || s.accountRepo == nil || ctx.Err() != nil {
		return 0
	}
	teamAccountIDs := make(map[int64]bool)
	if s.teamExclusivePools != nil {
		overviews, err := s.teamExclusivePools.ListTeamsWithExclusivePools(ctx)
		if err != nil {
			slog.Warn("channel_health_upstream_model_sync_list_teams_failed", "error", err)
		} else {
			for _, ov := range overviews {
				for _, p := range ov.Pools {
					if p.AccountID != nil && *p.AccountID > 0 {
						teamAccountIDs[*p.AccountID] = true
					}
				}
			}
		}
	}

	accounts, err := s.accountRepo.ListActive(ctx)
	if err != nil {
		slog.Warn("channel_health_upstream_model_sync_list_accounts_failed", "error", err)
		return 0
	}

	eligible := make([]*Account, 0)
	for i := range accounts {
		if isEligibleForAutoUpstreamModelSync(&accounts[i], teamAccountIDs) {
			cp := accounts[i]
			eligible = append(eligible, &cp)
		}
	}
	if len(eligible) == 0 {
		return 0
	}

	sem := make(chan struct{}, channelUpstreamModelSyncConcurrency)
	var wg sync.WaitGroup
	for _, acc := range eligible {
		if ctx.Err() != nil {
			break
		}
		sem <- struct{}{}
		wg.Add(1)
		go func(a *Account) {
			defer wg.Done()
			defer func() { <-sem }()
			s.syncSingleAccountUpstreamModels(ctx, a, automatic)
		}(acc)
	}
	wg.Wait()
	return len(eligible)
}

func (s *ChannelHealthMonitorService) syncSingleAccountUpstreamModels(ctx context.Context, acc *Account, automatic bool) {
	if s == nil || s.modelSyncer == nil || acc == nil || ctx.Err() != nil {
		return
	}
	syncCtx, cancel := context.WithTimeout(ctx, channelUpstreamModelSyncTimeout)
	defer cancel()

	var opts UpstreamModelSyncOptions
	if automatic {
		opts = UpstreamModelSyncOptions{Apply: true, Automatic: true}
	} else {
		opts = UpstreamModelSyncOptions{Apply: true, WhitelistOnly: true}
	}

	catalog, err := s.modelSyncer.SyncUpstreamModelCatalogWithOptions(syncCtx, acc, opts)
	if err != nil {
		slog.Warn("channel_health_upstream_model_sync_failed",
			"account_id", acc.ID,
			"account_name", acc.Name,
			"platform", acc.Platform,
			"automatic", automatic,
			"error", err,
		)
		return
	}
	if catalog != nil && catalog.Applied && catalog.Changed {
		slog.Info("channel_health_upstream_models_synced",
			"account_id", acc.ID,
			"account_name", acc.Name,
			"platform", acc.Platform,
			"model_count", len(catalog.Models),
			"automatic", automatic,
		)
	}
}

func (s *ChannelHealthMonitorService) pollLoop() {
	interval := s.pollInterval
	if interval <= 0 {
		interval = channelHealthPollInterval
	}
	s.pollOnce(s.ctx)
	ticker := time.NewTicker(interval)
	defer ticker.Stop()
	for {
		select {
		case <-s.ctx.Done():
			return
		case <-ticker.C:
			s.pollOnce(s.ctx)
		}
	}
}

func (s *ChannelHealthMonitorService) pollOnce(ctx context.Context) {
	if ctx.Err() != nil {
		return
	}
	snap, err := s.fetchBFFHealth(ctx, false)
	if err != nil {
		slog.Warn("channel_health_poll_failed", "error", err)
		return
	}
	s.updateBFFCache(snap)
	s.evaluateAlerts(ctx, snap)
}

// GetChannelsHealth returns unified health across all public and team exclusive channels.
func (s *ChannelHealthMonitorService) GetChannelsHealth(ctx context.Context, forceRefresh bool) (*AdminChannelsHealthResponse, error) {
	if s == nil || s.channelRepo == nil {
		return nil, ErrServiceUnavailable
	}
	now := s.now()
	channels, err := s.channelRepo.ListAll(ctx)
	if err != nil {
		return nil, err
	}

	teamOverviews := make([]AdminTeamExclusivePoolOverview, 0)
	teamByChannelID := make(map[int64]*AdminTeamExclusivePoolOverview)
	if s.teamExclusivePools != nil {
		list, tErr := s.teamExclusivePools.ListTeamsWithExclusivePools(ctx)
		if tErr != nil {
			slog.Warn("channel_health_list_teams_failed", "error", tErr)
		} else {
			teamOverviews = list
			for i := range teamOverviews {
				ov := &teamOverviews[i]
				if ov.ChannelID != nil && *ov.ChannelID > 0 {
					teamByChannelID[*ov.ChannelID] = ov
				}
				for _, p := range ov.Pools {
					if p.ChannelID != nil && *p.ChannelID > 0 {
						teamByChannelID[*p.ChannelID] = ov
					}
				}
			}
		}
	}

	bffSnap := s.getOrFetchBFFHealth(ctx, forceRefresh)
	bffByTeamID := make(map[int64]*TeamHealthSummary)
	bffByChannelID := make(map[int64]*TeamHealthSummary)
	vm2apiReachable := false
	vm2apiError := ""
	if bffSnap != nil {
		vm2apiReachable = bffSnap.VM2APIReachable
		vm2apiError = bffSnap.VM2APIError
		for i := range bffSnap.Teams {
			tm := &bffSnap.Teams[i]
			bffByTeamID[tm.TeamID] = tm
			if tm.ChannelID != nil && *tm.ChannelID > 0 {
				bffByChannelID[*tm.ChannelID] = tm
			}
		}
	}

	// Collect account IDs for all public channels in a single batch read.
	publicGroupSet := make(map[int64]struct{})
	publicGroupIDs := make([]int64, 0)
	channelAccountIDs := make(map[int64][]int64)
	allAccountIDsSet := make(map[int64]struct{})
	allAccountIDs := make([]int64, 0)
	for _, ch := range channels {
		if _, isTeam := teamByChannelID[ch.ID]; isTeam {
			continue
		}
		if _, isTeamBFF := bffByChannelID[ch.ID]; isTeamBFF {
			continue
		}
		if len(ch.GroupIDs) == 0 || s.groupRepo == nil {
			continue
		}
		ids, gErr := s.groupRepo.GetAccountIDsByGroupIDs(ctx, ch.GroupIDs)
		if gErr != nil {
			slog.Warn("channel_health_group_accounts_failed", "channel_id", ch.ID, "error", gErr)
			continue
		}
		channelAccountIDs[ch.ID] = ids
		for _, id := range ids {
			if _, ok := allAccountIDsSet[id]; !ok {
				allAccountIDsSet[id] = struct{}{}
				allAccountIDs = append(allAccountIDs, id)
			}
		}
		for _, gid := range ch.GroupIDs {
			if _, ok := publicGroupSet[gid]; !ok {
				publicGroupSet[gid] = struct{}{}
				publicGroupIDs = append(publicGroupIDs, gid)
			}
		}
	}
	_ = publicGroupIDs

	accountsByID := make(map[int64]*Account, len(allAccountIDs))
	if len(allAccountIDs) > 0 && s.accountRepo != nil {
		accs, aErr := s.accountRepo.GetByIDs(ctx, allAccountIDs)
		if aErr != nil {
			slog.Warn("channel_health_accounts_batch_failed", "error", aErr)
		} else {
			for _, a := range accs {
				if a != nil {
					accountsByID[a.ID] = a
				}
			}
		}
	}

	s.mu.RLock()
	e2eCopy := make(map[int64]*ChannelE2EProbeSnapshot, len(s.latestE2E))
	for cid, snap := range s.latestE2E {
		if snap != nil {
			cp := *snap
			cp.Results = append([]ChannelE2EProbeResult(nil), snap.Results...)
			e2eCopy[cid] = &cp
		}
	}
	s.mu.RUnlock()

	resp := &AdminChannelsHealthResponse{
		CheckedAt:         now,
		VM2APIReachable:   vm2apiReachable,
		VM2APIError:       vm2apiError,
		Channels:          make(map[string]ChannelHealthEntry, len(channels)),
		AccountPoolBadges: make(map[string]AccountPoolBadge),
	}

	for _, ch := range channels {
		entry := ChannelHealthEntry{
			ChannelID:    ch.ID,
			ChannelName:  ch.Name,
			Issues:       []string{},
			LastE2EProbe: e2eCopy[ch.ID],
		}

		teamOverview := teamByChannelID[ch.ID]
		teamHealth := bffByChannelID[ch.ID]
		if teamHealth == nil && teamOverview != nil {
			teamHealth = bffByTeamID[teamOverview.TeamID]
		}

		if teamOverview != nil || teamHealth != nil {
			entry.Kind = ChannelHealthKindTeamExclusive
			resp.Summary.TeamChannels++
			if teamOverview != nil {
				tid := teamOverview.TeamID
				entry.TeamID = &tid
				entry.TeamName = teamOverview.TeamName
			} else if teamHealth != nil {
				tid := teamHealth.TeamID
				entry.TeamID = &tid
				entry.TeamName = teamHealth.TeamName
			}
			if teamHealth != nil {
				tmCopy := cloneTeamHealthSummary(teamHealth)
				entry.TeamPool = tmCopy
				entry.HealthStatus = normalizeChannelHealthStatus(tmCopy.HealthStatus)
				if len(tmCopy.Issues) > 0 {
					entry.Issues = append(entry.Issues, tmCopy.Issues...)
				}
				for _, p := range tmCopy.Platforms {
					if p.AccountID != nil && *p.AccountID > 0 {
						label := p.Label
						if label == "" {
							label = TeamExclusivePoolPlatformLabel(p.Platform)
						}
						resp.AccountPoolBadges[strconv.FormatInt(*p.AccountID, 10)] = AccountPoolBadge{
							TeamID:           tmCopy.TeamID,
							TeamName:         tmCopy.TeamName,
							ChannelID:        ch.ID,
							Platform:         p.Platform,
							Label:            label,
							HealthStatus:     normalizeChannelHealthStatus(p.HealthStatus),
							OnlineSlots:      p.OnlineSlots,
							TotalSlots:       p.TotalSlots,
							SchedulableSlots: p.SchedulableSlots,
						}
					}
				}
			} else {
				entry.HealthStatus = ChannelHealthUnreachable
				if vm2apiError != "" {
					entry.Issues = append(entry.Issues, vm2apiError)
				} else {
					entry.Issues = append(entry.Issues, "控制面暂时不可达")
				}
			}
		} else {
			entry.Kind = ChannelHealthKindPublic
			resp.Summary.PublicChannels++
			stats, issues := computePublicChannelHealth(channelAccountIDs[ch.ID], accountsByID, now)
			entry.PublicStats = &stats
			entry.HealthStatus = classifyPublicChannelHealth(stats)
			entry.Issues = issues
		}

		resp.Summary.TotalChannels++
		switch entry.HealthStatus {
		case ChannelHealthHealthy:
			resp.Summary.Healthy++
		case ChannelHealthDegraded:
			resp.Summary.Degraded++
		case ChannelHealthDown:
			resp.Summary.Down++
		case ChannelHealthEmpty:
			resp.Summary.Empty++
		case ChannelHealthUnreachable:
			resp.Summary.Unreachable++
		}
		resp.Channels[strconv.FormatInt(ch.ID, 10)] = entry
	}

	return resp, nil
}

// ProbeChannel runs a targeted control-plane and/or E2E probe on one channel.
func (s *ChannelHealthMonitorService) ProbeChannel(ctx context.Context, channelID int64, req ChannelProbeRequest) (*ChannelProbeResponse, error) {
	if s == nil || s.channelRepo == nil {
		return nil, ErrServiceUnavailable
	}
	if channelID <= 0 {
		return nil, infraerrors.BadRequest("INVALID_CHANNEL_ID", "invalid channel id")
	}
	ch, err := s.channelRepo.GetByID(ctx, channelID)
	if err != nil {
		return nil, err
	}
	if ch == nil {
		return nil, infraerrors.NotFound("CHANNEL_NOT_FOUND", "channel not found")
	}
	if len(ch.GroupIDs) == 0 {
		if gids, gErr := s.channelRepo.GetGroupIDs(ctx, ch.ID); gErr == nil {
			ch.GroupIDs = gids
		}
	}

	probedAt := s.now()
	targetPlatform := strings.ToLower(strings.TrimSpace(req.Platform))
	if targetPlatform == "" {
		targetPlatform = "all"
	}

	teamOverview := s.findTeamByChannelID(ctx, channelID)
	resp := &ChannelProbeResponse{
		ChannelID:   ch.ID,
		ChannelName: ch.Name,
		ProbedAt:    probedAt,
		E2EResults:  []ChannelE2EProbeResult{},
		Issues:      []string{},
	}

	if teamOverview != nil {
		resp.Kind = ChannelHealthKindTeamExclusive
		var probeResp *BFFTeamProbeResponse
		if s.bffInternalURL != "" {
			pr, pErr := s.postBFFTeamProbe(ctx, teamOverview.TeamID, targetPlatform)
			if pErr != nil {
				slog.Warn("channel_health_bff_probe_failed", "channel_id", channelID, "team_id", teamOverview.TeamID, "error", pErr)
				resp.Issues = append(resp.Issues, "控制面探活失败: "+pErr.Error())
				resp.HealthStatus = ChannelHealthUnreachable
			} else {
				probeResp = pr
				resp.ControlPlane = pr
				if pr.Health != nil {
					resp.HealthStatus = normalizeChannelHealthStatus(pr.Health.HealthStatus)
					resp.Issues = append(resp.Issues, pr.Health.Issues...)
					s.mergeTeamHealthIntoCache(pr.Health)
				}
			}
		} else {
			resp.HealthStatus = ChannelHealthUnreachable
			resp.Issues = append(resp.Issues, "控制面内部地址未配置")
		}

		// Recompute alert transitions after fresh probe if health snapshot returned.
		if probeResp != nil && probeResp.Health != nil {
			s.evaluateTeamAlerts(ctx, *probeResp.Health)
		}

		// Best-effort upstream model catalog refresh for matching team pool accounts.
		if s.modelSyncer != nil && s.accountRepo != nil {
			teamAccountIDs := make(map[int64]bool)
			syncAccountIDs := make([]int64, 0, len(teamOverview.Pools))
			for _, pool := range teamOverview.Pools {
				normP := strings.ToLower(strings.TrimSpace(pool.Platform))
				if targetPlatform != "all" && normP != targetPlatform {
					continue
				}
				if pool.AccountID != nil && *pool.AccountID > 0 {
					teamAccountIDs[*pool.AccountID] = true
					syncAccountIDs = append(syncAccountIDs, *pool.AccountID)
				}
			}
			if len(syncAccountIDs) > 0 {
				if accs, aErr := s.accountRepo.GetByIDs(ctx, syncAccountIDs); aErr == nil {
					for _, acc := range accs {
						if isEligibleForAutoUpstreamModelSync(acc, teamAccountIDs) {
							s.syncSingleAccountUpstreamModels(ctx, acc, false)
						}
					}
				}
			}
		}

		if req.IncludeE2E {
			platformHealthMap := make(map[string]TeamPlatformHealthSummary)
			if probeResp != nil && probeResp.Health != nil {
				for _, p := range probeResp.Health.Platforms {
					platformHealthMap[strings.ToLower(p.Platform)] = p
				}
			} else if snap := s.getCachedBFF(); snap != nil {
				for _, tm := range snap.Teams {
					if tm.TeamID == teamOverview.TeamID {
						for _, p := range tm.Platforms {
							platformHealthMap[strings.ToLower(p.Platform)] = p
						}
						break
					}
				}
			}

			for _, pool := range teamOverview.Pools {
				normP := strings.ToLower(strings.TrimSpace(pool.Platform))
				if targetPlatform != "all" && normP != targetPlatform {
					continue
				}
				if pool.ExclusiveGroupID == nil || *pool.ExclusiveGroupID <= 0 {
					continue
				}
				groupID := *pool.ExclusiveGroupID
				groupName := fmt.Sprintf("%s · %s", teamOverview.TeamName, TeamExclusivePoolPlatformLabel(normP))
				if s.groupRepo != nil {
					if g, gErr := s.groupRepo.GetByID(ctx, groupID); gErr == nil && g != nil && g.Name != "" {
						groupName = g.Name
					}
				}
				ph, hasPH := platformHealthMap[normP]
				if hasPH && (ph.HealthStatus == ChannelHealthEmpty || ph.OnlineSlots <= 0) {
					resp.E2EResults = append(resp.E2EResults, ChannelE2EProbeResult{
						GroupID:   groupID,
						GroupName: groupName,
						Platform:  normP,
						Model:     pickProbeModel(req.Model, normP, ch.ModelPricing),
						Status:    "skipped",
						LatencyMs: 0,
						Message:   "空池未上号",
						CheckedAt: s.now(),
					})
					continue
				}
				model := pickProbeModel(req.Model, normP, ch.ModelPricing)
				resp.E2EResults = append(resp.E2EResults, s.runE2EProbe(ctx, groupID, groupName, normP, model))
			}
		}

		if resp.HealthStatus == "" {
			resp.HealthStatus = ChannelHealthUnknownFallback(resp.E2EResults)
		}
	} else {
		resp.Kind = ChannelHealthKindPublic
		accountIDs := []int64{}
		if len(ch.GroupIDs) > 0 && s.groupRepo != nil {
			if ids, gErr := s.groupRepo.GetAccountIDsByGroupIDs(ctx, ch.GroupIDs); gErr == nil {
				accountIDs = ids
			}
		}
		accountsByID := make(map[int64]*Account, len(accountIDs))
		if len(accountIDs) > 0 && s.accountRepo != nil {
			if accs, aErr := s.accountRepo.GetByIDs(ctx, accountIDs); aErr == nil {
				for _, a := range accs {
					if a != nil {
						accountsByID[a.ID] = a
					}
				}
			}
		}
		stats, issues := computePublicChannelHealth(accountIDs, accountsByID, probedAt)
		resp.HealthStatus = classifyPublicChannelHealth(stats)
		resp.Issues = issues
		resp.ControlPlane = stats

		// Best-effort upstream model catalog refresh for pool-mode or explicitly opted-in accounts only.
		if s.modelSyncer != nil {
			for _, acc := range accountsByID {
				if isEligibleForAutoUpstreamModelSync(acc, nil) {
					s.syncSingleAccountUpstreamModels(ctx, acc, false)
				}
			}
		}

		if req.IncludeE2E && len(ch.GroupIDs) > 0 && s.groupRepo != nil {
			pricingList := ch.ModelPricing
			if len(pricingList) == 0 {
				if pl, pErr := s.channelRepo.ListModelPricing(ctx, ch.ID); pErr == nil {
					pricingList = pl
				}
			}
			for _, gid := range ch.GroupIDs {
				g, gErr := s.groupRepo.GetByID(ctx, gid)
				if gErr != nil || g == nil || g.Status != StatusActive {
					continue
				}
				normP := strings.ToLower(strings.TrimSpace(g.Platform))
				if targetPlatform != "all" && normP != targetPlatform {
					continue
				}
				model := pickProbeModel(req.Model, normP, pricingList)
				resp.E2EResults = append(resp.E2EResults, s.runE2EProbe(ctx, g.ID, g.Name, normP, model))
			}
		}
	}

	if req.IncludeE2E && len(resp.E2EResults) > 0 {
		overallOK := true
		for _, r := range resp.E2EResults {
			if r.Status == "failed" {
				overallOK = false
				break
			}
		}
		s.mu.Lock()
		s.latestE2E[ch.ID] = &ChannelE2EProbeSnapshot{
			ProbedAt:  probedAt,
			OverallOK: overallOK,
			Results:   append([]ChannelE2EProbeResult(nil), resp.E2EResults...),
		}
		s.mu.Unlock()
	}

	return resp, nil
}

// ProbeAllChannels probes all channels and returns the refreshed health snapshot.
func (s *ChannelHealthMonitorService) ProbeAllChannels(ctx context.Context, includeE2E bool) (*AdminChannelsHealthResponse, error) {
	if s == nil || s.channelRepo == nil {
		return nil, ErrServiceUnavailable
	}
	channels, err := s.channelRepo.ListAll(ctx)
	if err != nil {
		return nil, err
	}
	// Force fresh BFF health first, then probe each active channel boundedly.
	if snap, bErr := s.fetchBFFHealth(ctx, true); bErr == nil {
		s.updateBFFCache(snap)
		s.evaluateAlerts(ctx, snap)
	}
	sem := make(chan struct{}, 3)
	var wg sync.WaitGroup
	for _, ch := range channels {
		if ch.Status != StatusActive {
			continue
		}
		sem <- struct{}{}
		wg.Add(1)
		go func(channelID int64) {
			defer wg.Done()
			defer func() { <-sem }()
			_, _ = s.ProbeChannel(ctx, channelID, ChannelProbeRequest{
				IncludeE2E: includeE2E,
				Platform:   "all",
			})
		}(ch.ID)
	}
	wg.Wait()
	return s.GetChannelsHealth(ctx, false)
}

// SyncChannelsToMonitorV3 idempotently populates V3 categories and components for
// every active channel's groups (visibility="group") and optionally switches mode to v3.
func (s *ChannelHealthMonitorService) SyncChannelsToMonitorV3(ctx context.Context, enableV3Mode, enableIdleProbe bool) (*SyncMonitorV3Result, error) {
	if s == nil || s.channelRepo == nil || s.monitorV3 == nil {
		return nil, ErrServiceUnavailable
	}
	settings, err := s.monitorV3.Settings(ctx)
	if err != nil {
		return nil, err
	}
	res := &SyncMonitorV3Result{}

	categoryByName := make(map[string]int64, len(settings.Categories))
	for _, cat := range settings.Categories {
		categoryByName[strings.TrimSpace(cat.Name)] = cat.ID
	}

	ensureCategory := func(name, desc string) (int64, error) {
		if id, ok := categoryByName[name]; ok && id > 0 {
			return id, nil
		}
		created, cErr := s.monitorV3.CreateCategory(ctx, ChannelMonitorV3CategoryInput{
			Name:        name,
			Description: desc,
		})
		if cErr != nil {
			return 0, cErr
		}
		categoryByName[name] = created.ID
		res.CategoriesCreated++
		return created.ID, nil
	}

	publicCatID, err := ensureCategory(channelHealthCategoryPublic, "公共渠道分组运行状态")
	if err != nil {
		return nil, err
	}
	teamCatID, err := ensureCategory(channelHealthCategoryTeam, "团队专属号池分组运行状态")
	if err != nil {
		return nil, err
	}

	existingByGroupID := make(map[int64]bool, len(settings.Components))
	for _, comp := range settings.Components {
		existingByGroupID[comp.GroupID] = true
	}

	teamChannelIDs := make(map[int64]bool)
	if s.teamExclusivePools != nil {
		if teams, tErr := s.teamExclusivePools.ListTeamsWithExclusivePools(ctx); tErr == nil {
			for _, ov := range teams {
				if ov.ChannelID != nil && *ov.ChannelID > 0 {
					teamChannelIDs[*ov.ChannelID] = true
				}
				for _, p := range ov.Pools {
					if p.ChannelID != nil && *p.ChannelID > 0 {
						teamChannelIDs[*p.ChannelID] = true
					}
				}
			}
		}
	}

	channels, err := s.channelRepo.ListAll(ctx)
	if err != nil {
		return nil, err
	}

	probeGroups := append([]ChannelMonitorV3IdleProbeGroup(nil), settings.IdleProbe.Groups...)
	probeGroupSeen := make(map[int64]bool, len(probeGroups))
	for _, pg := range probeGroups {
		probeGroupSeen[pg.GroupID] = true
	}

	for _, ch := range channels {
		if ch.Status != StatusActive {
			continue
		}
		isTeam := teamChannelIDs[ch.ID]
		catID := publicCatID
		if isTeam {
			catID = teamCatID
		}
		groupIDs := ch.GroupIDs
		if len(groupIDs) == 0 {
			if gids, gErr := s.channelRepo.GetGroupIDs(ctx, ch.ID); gErr == nil {
				groupIDs = gids
			}
		}
		for _, gid := range groupIDs {
			if existingByGroupID[gid] {
				res.ComponentsExisting++
				continue
			}
			var groupName, groupPlatform string
			if s.groupRepo != nil {
				g, gErr := s.groupRepo.GetByID(ctx, gid)
				if gErr != nil || g == nil || g.Status != StatusActive {
					continue
				}
				groupName = g.Name
				groupPlatform = g.Platform
			} else {
				groupName = fmt.Sprintf("%s #%d", ch.Name, gid)
			}
			_, cErr := s.monitorV3.CreateComponent(ctx, ChannelMonitorV3ComponentInput{
				CategoryID:  &catID,
				Name:        groupName,
				Description: ch.Name,
				GroupID:     gid,
				Visibility:  ChannelMonitorV3VisibilityGroup,
				Enabled:     true,
			})
			if cErr != nil {
				return nil, cErr
			}
			existingByGroupID[gid] = true
			res.ComponentsCreated++
			if enableIdleProbe && !probeGroupSeen[gid] {
				if model := defaultProbeModelForPlatform(groupPlatform); model != "" {
					probeGroups = append(probeGroups, ChannelMonitorV3IdleProbeGroup{
						GroupID: gid,
						Model:   model,
					})
					probeGroupSeen[gid] = true
				}
			}
		}
	}

	if enableIdleProbe {
		if _, pErr := s.monitorV3.UpdateIdleProbe(ctx, ChannelMonitorV3IdleProbe{
			Enabled: true,
			Groups:  probeGroups,
		}); pErr != nil {
			slog.Warn("channel_health_sync_enable_idle_probe_failed", "error", pErr)
		}
	}

	if enableV3Mode && s.settingService != nil {
		mode, mErr := s.settingService.SetChannelMonitorMode(ctx, ChannelMonitorModeV3)
		if mErr != nil {
			return nil, mErr
		}
		res.Mode = mode
	} else if s.settingService != nil {
		res.Mode = s.settingService.GetChannelMonitorRuntime(ctx).Mode
	}

	return res, nil
}

// IsEmptyTeamExclusiveGroup reports whether groupID belongs to a team exclusive
// pool platform currently marked empty in the cached BFF health snapshot.
// Fails open (returns false) when cache is unavailable or group is not found.
func (s *ChannelHealthMonitorService) IsEmptyTeamExclusiveGroup(_ context.Context, groupID int64) bool {
	if s == nil || groupID <= 0 {
		return false
	}
	s.mu.RLock()
	empty := s.emptyGroupIDs[groupID]
	s.mu.RUnlock()
	return empty
}

// ProxyAdminTeamPool validates a whitelisted admin team-pool subpath and forwards
// the request to BFF /internal/admin/teams/{teamID}/{subpath} with X-Internal-Secret.
func (s *ChannelHealthMonitorService) ProxyAdminTeamPool(
	ctx context.Context,
	teamID int64,
	subpath string,
	rawQuery string,
	method string,
	body io.Reader,
	contentType string,
) (int, http.Header, []byte, error) {
	if s == nil {
		return 0, nil, nil, ErrServiceUnavailable
	}
	if teamID <= 0 {
		return 0, nil, nil, infraerrors.BadRequest("INVALID_TEAM_ID", "invalid team id")
	}
	cleanSubpath, err := validateAdminTeamPoolProxyPath(method, subpath)
	if err != nil {
		return 0, nil, nil, err
	}
	if s.bffInternalURL == "" {
		return 0, nil, nil, infraerrors.ServiceUnavailable("TEAM_POOL_BFF_NOT_CONFIGURED", "team pool BFF internal URL is not configured")
	}

	targetURL := fmt.Sprintf("%s/internal/admin/teams/%d/%s", s.bffInternalURL, teamID, cleanSubpath)
	if rawQuery != "" {
		targetURL += "?" + rawQuery
	}
	req, err := http.NewRequestWithContext(ctx, strings.ToUpper(strings.TrimSpace(method)), targetURL, body)
	if err != nil {
		return 0, nil, nil, infraerrors.BadRequest("INVALID_PROXY_REQUEST", "failed to build upstream request")
	}
	if contentType != "" {
		req.Header.Set("Content-Type", contentType)
	}
	if s.bffInternalSecret != "" {
		req.Header.Set("X-Internal-Secret", s.bffInternalSecret)
	}

	client := s.proxyHTTPClient
	if client == nil {
		timeout := 60 * time.Second
		if cleanSubpath == "slots/batch-import-rt" {
			timeout = 180 * time.Second
		}
		client = &http.Client{Timeout: timeout}
	} else if cleanSubpath == "slots/batch-import-rt" && client.Timeout > 0 && client.Timeout < 180*time.Second {
		cloned := *client
		cloned.Timeout = 180 * time.Second
		client = &cloned
	}
	resp, err := client.Do(req)
	if err != nil {
		slog.Warn("channel_health_proxy_failed", "team_id", teamID, "subpath", cleanSubpath, "method", method, "error", err)
		return 0, nil, nil, infraerrors.ServiceUnavailable("TEAM_POOL_BFF_UNREACHABLE", "team pool control plane unreachable")
	}
	defer func() { _ = resp.Body.Close() }()

	respBody, err := io.ReadAll(io.LimitReader(resp.Body, 10<<20))
	if err != nil {
		return 0, nil, nil, infraerrors.ServiceUnavailable("TEAM_POOL_BFF_READ_FAILED", "failed to read control plane response")
	}
	outHeaders := make(http.Header)
	if ct := resp.Header.Get("Content-Type"); ct != "" {
		outHeaders.Set("Content-Type", ct)
	}
	if cc := resp.Header.Get("Cache-Control"); cc != "" {
		outHeaders.Set("Cache-Control", cc)
	}
	return resp.StatusCode, outHeaders, respBody, nil
}

func validateAdminTeamPoolProxyPath(method, rawSubpath string) (string, error) {
	m := strings.ToUpper(strings.TrimSpace(method))
	p := strings.TrimPrefix(rawSubpath, "/")
	if p == "" {
		return "", infraerrors.BadRequest("INVALID_PROXY_PATH", "subpath is required")
	}
	if strings.ContainsAny(p, "\\\x00?#%") {
		return "", infraerrors.BadRequest("INVALID_PROXY_PATH", "invalid characters in subpath")
	}
	segments := strings.Split(p, "/")
	for _, seg := range segments {
		if seg == "" || seg == "." || seg == ".." || !proxySegmentSafeRe.MatchString(seg) {
			return "", infraerrors.BadRequest("INVALID_PROXY_PATH", "path traversal or empty segment rejected")
		}
	}

	switch len(segments) {
	case 1:
		switch segments[0] {
		case "pool":
			if m == http.MethodGet {
				return p, nil
			}
		case "capabilities":
			if m == http.MethodGet {
				return p, nil
			}
		case "unassigned-slots":
			if m == http.MethodGet {
				return p, nil
			}
		case "slots":
			if m == http.MethodGet || m == http.MethodPost {
				return p, nil
			}
		case "proxies":
			if m == http.MethodGet {
				return p, nil
			}
		}
	case 2:
		switch segments[0] {
		case "slots":
			if segments[1] == "claim" {
				if m == http.MethodPost {
					return p, nil
				}
				return "", infraerrors.Forbidden("DISALLOWED_PROXY_METHOD", "method not allowed for slots/claim")
			}
			if segments[1] == "batch-import-rt" {
				if m == http.MethodPost {
					return p, nil
				}
				return "", infraerrors.Forbidden("DISALLOWED_PROXY_METHOD", "method not allowed for slots/batch-import-rt")
			}
			if m == http.MethodGet || m == http.MethodDelete {
				return p, nil
			}
		case "proxies":
			if segments[1] == "import" {
				if m == http.MethodPost {
					return p, nil
				}
				return "", infraerrors.Forbidden("DISALLOWED_PROXY_METHOD", "method not allowed for proxies/import")
			}
			if m == http.MethodDelete {
				return p, nil
			}
		case "monitor":
			if segments[1] == "overview" && m == http.MethodGet {
				return p, nil
			}
		}
	case 3:
		switch segments[0] {
		case "slots":
			if allowedSlotActions[segments[2]] && m == http.MethodPost {
				return p, nil
			}
			if !allowedSlotActions[segments[2]] {
				return "", infraerrors.Forbidden("DISALLOWED_PROXY_ACTION", "slot action is not whitelisted")
			}
			return "", infraerrors.Forbidden("DISALLOWED_PROXY_METHOD", "method not allowed for slot action")
		case "proxies":
			if allowedProxyActions[segments[2]] && m == http.MethodPost {
				return p, nil
			}
			if !allowedProxyActions[segments[2]] {
				return "", infraerrors.Forbidden("DISALLOWED_PROXY_ACTION", "proxy action is not whitelisted")
			}
			return "", infraerrors.Forbidden("DISALLOWED_PROXY_METHOD", "method not allowed for proxy action")
		case "pools":
			if !allowedTeamPoolPlatforms[strings.ToLower(segments[1])] {
				return "", infraerrors.BadRequest("INVALID_POOL_PLATFORM", "unsupported pool platform")
			}
			switch segments[2] {
			case "config":
				if m == http.MethodGet || m == http.MethodPatch {
					return p, nil
				}
			case "members":
				if m == http.MethodPut {
					return p, nil
				}
			case "reset-sticky":
				if m == http.MethodPost {
					return p, nil
				}
			default:
				return "", infraerrors.Forbidden("DISALLOWED_PROXY_ACTION", "pool action is not whitelisted")
			}
			return "", infraerrors.Forbidden("DISALLOWED_PROXY_METHOD", "method not allowed for pool route")
		}
	}

	return "", infraerrors.Forbidden("DISALLOWED_PROXY_PATH", "team pool subpath or method is not allowed")
}

func (s *ChannelHealthMonitorService) runE2EProbe(ctx context.Context, groupID int64, groupName, platform, model string) ChannelE2EProbeResult {
	checkedAt := s.now()
	if s.pelicanTests == nil {
		return ChannelE2EProbeResult{
			GroupID:   groupID,
			GroupName: groupName,
			Platform:  platform,
			Model:     model,
			Status:    "failed",
			Message:   "探活服务未初始化",
			CheckedAt: checkedAt,
		}
	}
	probeCtx, cancel := context.WithTimeout(ctx, channelHealthE2ETimeout)
	defer cancel()
	res := s.pelicanTests.ProbeGroupArithmetic(probeCtx, groupID, model)
	if res == nil {
		return ChannelE2EProbeResult{
			GroupID:   groupID,
			GroupName: groupName,
			Platform:  platform,
			Model:     model,
			Status:    "failed",
			Message:   "探活未返回结果",
			CheckedAt: s.now(),
		}
	}
	status := "failed"
	msg := res.ErrorMessage
	if res.Status == "success" {
		status = "success"
		if msg == "" {
			msg = "ok"
		}
	}
	return ChannelE2EProbeResult{
		GroupID:   groupID,
		GroupName: groupName,
		Platform:  platform,
		Model:     model,
		Status:    status,
		LatencyMs: res.LatencyMs,
		Message:   msg,
		CheckedAt: s.now(),
	}
}

func (s *ChannelHealthMonitorService) findTeamByChannelID(ctx context.Context, channelID int64) *AdminTeamExclusivePoolOverview {
	if s.teamExclusivePools == nil {
		return nil
	}
	teams, err := s.teamExclusivePools.ListTeamsWithExclusivePools(ctx)
	if err != nil {
		return nil
	}
	for i := range teams {
		ov := &teams[i]
		if ov.ChannelID != nil && *ov.ChannelID == channelID {
			return ov
		}
		for _, p := range ov.Pools {
			if p.ChannelID != nil && *p.ChannelID == channelID {
				return ov
			}
		}
	}
	return nil
}

func (s *ChannelHealthMonitorService) getCachedBFF() *BFFTeamPoolsHealthResponse {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.cachedBFF
}

func (s *ChannelHealthMonitorService) getOrFetchBFFHealth(ctx context.Context, forceRefresh bool) *BFFTeamPoolsHealthResponse {
	if !forceRefresh {
		s.mu.RLock()
		cached := s.cachedBFF
		age := s.now().Sub(s.cachedBFFAt)
		s.mu.RUnlock()
		if cached != nil && age < channelHealthCacheTTL {
			return cached
		}
	}
	snap, err := s.fetchBFFHealth(ctx, forceRefresh)
	if err != nil {
		slog.Warn("channel_health_bff_fetch_failed", "refresh", forceRefresh, "error", err)
		s.mu.RLock()
		fallback := s.cachedBFF
		s.mu.RUnlock()
		if fallback != nil {
			cp := *fallback
			cp.VM2APIReachable = false
			cp.VM2APIError = err.Error()
			return &cp
		}
		return &BFFTeamPoolsHealthResponse{
			CheckedAt:       s.now(),
			VM2APIReachable: false,
			VM2APIError:     err.Error(),
			Teams:           []TeamHealthSummary{},
		}
	}
	s.updateBFFCache(snap)
	s.evaluateAlerts(ctx, snap)
	return snap
}

func (s *ChannelHealthMonitorService) updateBFFCache(snap *BFFTeamPoolsHealthResponse) {
	if snap == nil {
		return
	}
	emptyMap := make(map[int64]bool)
	for _, tm := range snap.Teams {
		for _, p := range tm.Platforms {
			if p.GroupID != nil && *p.GroupID > 0 && p.HealthStatus == ChannelHealthEmpty {
				emptyMap[*p.GroupID] = true
			}
		}
	}
	s.mu.Lock()
	s.cachedBFF = snap
	s.cachedBFFAt = s.now()
	s.emptyGroupIDs = emptyMap
	s.mu.Unlock()
}

func (s *ChannelHealthMonitorService) mergeTeamHealthIntoCache(tm *TeamHealthSummary) {
	if tm == nil {
		return
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.cachedBFF == nil {
		s.cachedBFF = &BFFTeamPoolsHealthResponse{
			CheckedAt:       s.now(),
			VM2APIReachable: true,
			Teams:           []TeamHealthSummary{*cloneTeamHealthSummary(tm)},
		}
	} else {
		replaced := false
		for i := range s.cachedBFF.Teams {
			if s.cachedBFF.Teams[i].TeamID == tm.TeamID {
				s.cachedBFF.Teams[i] = *cloneTeamHealthSummary(tm)
				replaced = true
				break
			}
		}
		if !replaced {
			s.cachedBFF.Teams = append(s.cachedBFF.Teams, *cloneTeamHealthSummary(tm))
		}
	}
	for _, p := range tm.Platforms {
		if p.GroupID != nil && *p.GroupID > 0 {
			if p.HealthStatus == ChannelHealthEmpty {
				s.emptyGroupIDs[*p.GroupID] = true
			} else {
				delete(s.emptyGroupIDs, *p.GroupID)
			}
		}
	}
}

func (s *ChannelHealthMonitorService) fetchBFFHealth(ctx context.Context, refresh bool) (*BFFTeamPoolsHealthResponse, error) {
	if s.bffInternalURL == "" {
		return nil, errors.New("team pool BFF internal URL is not configured")
	}
	q := "0"
	if refresh {
		q = "1"
	}
	u := fmt.Sprintf("%s/internal/admin/team-pools/health?refresh=%s", s.bffInternalURL, q)
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, u, nil)
	if err != nil {
		return nil, err
	}
	if s.bffInternalSecret != "" {
		req.Header.Set("X-Internal-Secret", s.bffInternalSecret)
	}
	client := s.httpClient
	if client == nil {
		client = &http.Client{Timeout: 15 * time.Second}
	}
	resp, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	defer func() { _ = resp.Body.Close() }()
	raw, err := io.ReadAll(io.LimitReader(resp.Body, 10<<20))
	if err != nil {
		return nil, err
	}
	if resp.StatusCode >= 300 {
		return nil, fmt.Errorf("bff health returned status %d", resp.StatusCode)
	}
	var out BFFTeamPoolsHealthResponse
	if err := decodeBFFPayload(raw, &out); err != nil {
		return nil, err
	}
	if out.Teams == nil {
		out.Teams = []TeamHealthSummary{}
	}
	return &out, nil
}

func (s *ChannelHealthMonitorService) postBFFTeamProbe(ctx context.Context, teamID int64, platform string) (*BFFTeamProbeResponse, error) {
	u := fmt.Sprintf("%s/internal/admin/team-pools/%d/probe", s.bffInternalURL, teamID)
	payload, _ := json.Marshal(map[string]any{
		"platform":      platform,
		"probe_proxies": true,
	})
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, u, strings.NewReader(string(payload)))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	if s.bffInternalSecret != "" {
		req.Header.Set("X-Internal-Secret", s.bffInternalSecret)
	}
	client := s.proxyHTTPClient
	if client == nil {
		client = &http.Client{Timeout: 60 * time.Second}
	}
	resp, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	defer func() { _ = resp.Body.Close() }()
	raw, err := io.ReadAll(io.LimitReader(resp.Body, 10<<20))
	if err != nil {
		return nil, err
	}
	if resp.StatusCode >= 300 {
		return nil, fmt.Errorf("bff probe returned status %d", resp.StatusCode)
	}
	var out BFFTeamProbeResponse
	if err := decodeBFFPayload(raw, &out); err != nil {
		return nil, err
	}
	return &out, nil
}

func decodeBFFPayload(raw []byte, dst any) error {
	var env bffEnvelope
	if err := json.Unmarshal(raw, &env); err == nil && len(env.Data) > 0 && string(env.Data) != "null" {
		return json.Unmarshal(env.Data, dst)
	}
	return json.Unmarshal(raw, dst)
}

func (s *ChannelHealthMonitorService) evaluateAlerts(ctx context.Context, snap *BFFTeamPoolsHealthResponse) {
	if s == nil || s.opsService == nil || snap == nil {
		return
	}
	for _, tm := range snap.Teams {
		s.evaluateTeamAlerts(ctx, tm)
	}
}

func (s *ChannelHealthMonitorService) evaluateTeamAlerts(ctx context.Context, tm TeamHealthSummary) {
	if s == nil || s.opsService == nil {
		return
	}
	now := s.now()
	var channelID int64
	if tm.ChannelID != nil {
		channelID = *tm.ChannelID
	}
	for _, p := range tm.Platforms {
		platform := strings.ToLower(strings.TrimSpace(p.Platform))
		if platform == "" {
			continue
		}
		key := teamPlatformKey{teamID: tm.TeamID, platform: platform}
		status := normalizeChannelHealthStatus(p.HealthStatus)
		label := p.Label
		if label == "" {
			label = TeamExclusivePoolPlatformLabel(platform)
		}

		switch status {
		case ChannelHealthDown, ChannelHealthUnreachable, ChannelHealthDegraded:
			severity := "P2"
			if status == ChannelHealthDown || status == ChannelHealthUnreachable {
				severity = "P1"
			}
			s.mu.RLock()
			existingID := s.activeAlertIDs[key]
			s.mu.RUnlock()
			if existingID > 0 {
				continue
			}
			title := fmt.Sprintf("团队专属号池异常：%s (%s) %s", tm.TeamName, label, healthStatusCN(status))
			desc := fmt.Sprintf("团队 #%d（%s）的 %s 号池当前状态为 %s（在线 %d/%d，可调度 %d）。",
				tm.TeamID, tm.TeamName, label, healthStatusCN(status), p.OnlineSlots, p.TotalSlots, p.SchedulableSlots)
			if len(p.Issues) > 0 {
				desc += " 详情：" + strings.Join(p.Issues, "；")
			}
			ev, err := s.opsService.CreateAlertEvent(ctx, &OpsAlertEvent{
				RuleID:      0,
				Severity:    severity,
				Status:      OpsAlertStatusFiring,
				Title:       title,
				Description: desc,
				Dimensions: map[string]any{
					"team_id":    tm.TeamID,
					"channel_id": channelID,
					"platform":   platform,
					"source":     channelHealthAlertSource,
				},
				FiredAt: now,
			})
			if err != nil {
				slog.Warn("channel_health_alert_create_failed", "team_id", tm.TeamID, "platform", platform, "error", err)
				continue
			}
			if ev != nil && ev.ID > 0 {
				s.mu.Lock()
				s.activeAlertIDs[key] = ev.ID
				s.activeAlertLevel[key] = severity
				s.mu.Unlock()
			}
		case ChannelHealthHealthy, ChannelHealthEmpty:
			s.mu.RLock()
			existingID := s.activeAlertIDs[key]
			s.mu.RUnlock()
			if existingID <= 0 {
				continue
			}
			if err := s.opsService.UpdateAlertEventStatus(ctx, existingID, OpsAlertStatusResolved, &now); err != nil {
				slog.Warn("channel_health_alert_resolve_failed", "event_id", existingID, "team_id", tm.TeamID, "platform", platform, "error", err)
				continue
			}
			s.mu.Lock()
			delete(s.activeAlertIDs, key)
			delete(s.activeAlertLevel, key)
			s.mu.Unlock()
		}
	}
}

func computePublicChannelHealth(accountIDs []int64, accountsByID map[int64]*Account, now time.Time) (PublicChannelHealthStats, []string) {
	var stats PublicChannelHealthStats
	seen := make(map[int64]bool, len(accountIDs))
	for _, id := range accountIDs {
		if seen[id] {
			continue
		}
		seen[id] = true
		acc := accountsByID[id]
		if acc == nil {
			continue
		}
		stats.TotalAccounts++
		if acc.Status == StatusActive {
			stats.ActiveAccounts++
		}
		if acc.Status == StatusError {
			stats.ErrorAccounts++
		}
		isRateLimited := acc.RateLimitResetAt != nil && now.Before(*acc.RateLimitResetAt)
		if isRateLimited {
			stats.RateLimitedAccounts++
		}
		isTempUnsched := acc.TempUnschedulableUntil != nil && now.Before(*acc.TempUnschedulableUntil)
		if isTempUnsched {
			stats.TempUnschedulableAccounts++
		}
		if acc.IsSchedulable() {
			stats.SchedulableAccounts++
		}
	}
	issues := []string{}
	if stats.TotalAccounts == 0 {
		issues = append(issues, "未绑定账号")
	} else if stats.SchedulableAccounts == 0 {
		issues = append(issues, "无可调度账号")
	}
	if stats.ErrorAccounts > 0 {
		issues = append(issues, fmt.Sprintf("%d 个账号异常", stats.ErrorAccounts))
	}
	if stats.RateLimitedAccounts > 0 {
		issues = append(issues, fmt.Sprintf("%d 个账号限流中", stats.RateLimitedAccounts))
	}
	if stats.TempUnschedulableAccounts > 0 {
		issues = append(issues, fmt.Sprintf("%d 个账号临时不可调度", stats.TempUnschedulableAccounts))
	}
	return stats, issues
}

func classifyPublicChannelHealth(stats PublicChannelHealthStats) string {
	switch {
	case stats.TotalAccounts == 0:
		return ChannelHealthEmpty
	case stats.SchedulableAccounts == 0:
		return ChannelHealthDown
	case stats.ErrorAccounts > 0 || stats.RateLimitedAccounts > 0 || stats.TempUnschedulableAccounts > 0:
		return ChannelHealthDegraded
	default:
		return ChannelHealthHealthy
	}
}

func normalizeChannelHealthStatus(status string) string {
	switch strings.ToLower(strings.TrimSpace(status)) {
	case ChannelHealthHealthy:
		return ChannelHealthHealthy
	case ChannelHealthDegraded:
		return ChannelHealthDegraded
	case ChannelHealthDown:
		return ChannelHealthDown
	case ChannelHealthEmpty:
		return ChannelHealthEmpty
	case ChannelHealthUnreachable:
		return ChannelHealthUnreachable
	default:
		return ChannelHealthUnreachable
	}
}

func healthStatusCN(status string) string {
	switch status {
	case ChannelHealthHealthy:
		return "健康"
	case ChannelHealthDegraded:
		return "降级"
	case ChannelHealthDown:
		return "不可用"
	case ChannelHealthEmpty:
		return "空池"
	case ChannelHealthUnreachable:
		return "不可达"
	default:
		return status
	}
}

func defaultProbeModelForPlatform(platform string) string {
	switch strings.ToLower(strings.TrimSpace(platform)) {
	case PlatformAnthropic:
		return "claude-sonnet-4-5"
	case PlatformOpenAI:
		return "gpt-5.1-codex-mini"
	case PlatformGemini:
		return "gemini-2.5-flash"
	default:
		return ""
	}
}

func pickProbeModel(requested, platform string, pricing []ChannelModelPricing) string {
	if m := strings.TrimSpace(requested); m != "" {
		return m
	}
	normP := strings.ToLower(strings.TrimSpace(platform))
	for _, entry := range pricing {
		if normP != "" && entry.Platform != "" && !strings.EqualFold(entry.Platform, normP) {
			continue
		}
		for _, m := range entry.Models {
			m = strings.TrimSpace(m)
			if m != "" && !strings.Contains(m, "*") {
				return m
			}
		}
	}
	if def := defaultProbeModelForPlatform(normP); def != "" {
		return def
	}
	return ""
}

func ChannelHealthUnknownFallback(results []ChannelE2EProbeResult) string {
	if len(results) == 0 {
		return ChannelHealthUnreachable
	}
	var anyOK, anyFail bool
	for _, r := range results {
		switch r.Status {
		case "success":
			anyOK = true
		case "failed":
			anyFail = true
		}
	}
	switch {
	case anyOK && anyFail:
		return ChannelHealthDegraded
	case anyOK:
		return ChannelHealthHealthy
	case anyFail:
		return ChannelHealthDown
	default:
		return ChannelHealthEmpty
	}
}

func cloneTeamHealthSummary(in *TeamHealthSummary) *TeamHealthSummary {
	if in == nil {
		return nil
	}
	cp := *in
	if in.ChannelID != nil {
		v := *in.ChannelID
		cp.ChannelID = &v
	}
	if in.SuccessRate24h != nil {
		v := *in.SuccessRate24h
		cp.SuccessRate24h = &v
	}
	cp.Issues = append([]string{}, in.Issues...)
	cp.Platforms = make([]TeamPlatformHealthSummary, len(in.Platforms))
	for i, p := range in.Platforms {
		pc := p
		if p.GroupID != nil {
			v := *p.GroupID
			pc.GroupID = &v
		}
		if p.AccountID != nil {
			v := *p.AccountID
			pc.AccountID = &v
		}
		if p.SuccessRate24h != nil {
			v := *p.SuccessRate24h
			pc.SuccessRate24h = &v
		}
		pc.Issues = append([]string{}, p.Issues...)
		cp.Platforms[i] = pc
	}
	if in.Slots != nil {
		cp.Slots = append([]json.RawMessage(nil), in.Slots...)
	}
	if in.Proxies != nil {
		cp.Proxies = append([]json.RawMessage(nil), in.Proxies...)
	}
	return &cp
}
