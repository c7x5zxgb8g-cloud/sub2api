package service

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"log/slog"
	"math"
	"net/http"
	"os"
	"strings"
	"time"

	infraerrors "github.com/Wei-Shaw/sub2api/internal/pkg/errors"
)

const (
	TeamExclusivePoolStatusPending = "pending"
	TeamExclusivePoolStatusActive  = "active"
	TeamExclusivePoolStatusError   = "error"

	TeamExclusivePoolPlatformAnthropic = "anthropic"
	TeamExclusivePoolPlatformOpenAI    = "openai"
	TeamExclusivePoolPlatformGemini    = "gemini"
)

var (
	ErrTeamExclusivePoolNotFound = infraerrors.NotFound("TEAM_EXCLUSIVE_POOL_NOT_FOUND", "team exclusive pool not found")
	ErrTeamProxyAlreadyOwned     = infraerrors.Conflict("PROXY_ALREADY_OWNED", "proxy is already owned by another team")
	ErrTeamPendingSlotOwnership  = infraerrors.Conflict("PENDING_SLOT_ALREADY_OWNED", "pending slot is already owned by another team")
)

// NormalizeTeamExclusivePoolPlatform validates and normalizes a pool platform name.
// Empty input defaults to "anthropic".
func NormalizeTeamExclusivePoolPlatform(platform string) (string, error) {
	p := strings.ToLower(strings.TrimSpace(platform))
	if p == "" {
		return TeamExclusivePoolPlatformAnthropic, nil
	}
	switch p {
	case TeamExclusivePoolPlatformAnthropic, TeamExclusivePoolPlatformOpenAI, TeamExclusivePoolPlatformGemini:
		return p, nil
	default:
		return "", infraerrors.BadRequest("INVALID_POOL_PLATFORM", "platform must be anthropic, openai, or gemini")
	}
}

// TeamExclusivePoolPlatformLabel returns the display suffix for a platform's exclusive group.
func TeamExclusivePoolPlatformLabel(platform string) string {
	switch strings.ToLower(strings.TrimSpace(platform)) {
	case TeamExclusivePoolPlatformAnthropic:
		return "Claude"
	case TeamExclusivePoolPlatformOpenAI:
		return "Codex"
	case TeamExclusivePoolPlatformGemini:
		return "Gemini"
	default:
		return strings.TrimSpace(platform)
	}
}

type channelDisplayAllTeamsContext struct{}

// WithTeamKeyContext attaches a team ID scope to ctx for team-scoped group lookup and binding checks.
func WithTeamKeyContext(ctx context.Context, teamID int64) context.Context {
	if teamID <= 0 {
		return ctx
	}
	return context.WithValue(ctx, teamKeyContext{}, teamID)
}

// WithChannelDisplayAllTeams marks ctx so GetAvailableGroups includes exclusive pool groups
// from all active teams the user actively belongs to (used by user channel listing).
func WithChannelDisplayAllTeams(ctx context.Context) context.Context {
	return context.WithValue(ctx, channelDisplayAllTeamsContext{}, true)
}

func isChannelDisplayAllTeams(ctx context.Context) bool {
	v, _ := ctx.Value(channelDisplayAllTeamsContext{}).(bool)
	return v
}

// TeamExclusivePool maps a (team_id, platform) pair to its exclusive group/channel/account and vm2api pool.
type TeamExclusivePool struct {
	TeamID           int64     `json:"team_id"`
	Platform         string    `json:"platform"`
	ExclusiveGroupID *int64    `json:"exclusive_group_id,omitempty"`
	ChannelID        *int64    `json:"channel_id,omitempty"`
	AccountID        *int64    `json:"account_id,omitempty"`
	VM2APIOwnerID    string    `json:"vm2api_owner_id"`
	VM2APIPoolID     string    `json:"vm2api_pool_id"`
	VM2APIAPIKeyID   string    `json:"vm2api_api_key_id"`
	Status           string    `json:"status"`
	LastError        string    `json:"last_error"`
	CreatedAt        time.Time `json:"created_at"`
	UpdatedAt        time.Time `json:"updated_at"`
}

// TeamCRAGQuota holds per-team enhanced mode (CRAG) authorization and seat cap.
type TeamCRAGQuota struct {
	TeamID       int64     `json:"team_id"`
	AllowCRAG    bool      `json:"allow_crag"`
	MaxCRAGSlots int       `json:"max_crag_slots"`
	UpdatedAt    time.Time `json:"updated_at,omitempty"`
}

// AdminTeamExclusivePoolOverview summarizes a team and its exclusive pools for admin management.
type AdminTeamExclusivePoolOverview struct {
	TeamID       int64               `json:"team_id"`
	TeamName     string              `json:"team_name"`
	TeamStatus   string              `json:"team_status"`
	OwnerEmail   string              `json:"owner_email,omitempty"`
	AllowCRAG     bool                `json:"allow_crag"`
	MaxCRAGSlots  int                 `json:"max_crag_slots"`
	Balance       float64             `json:"balance"`
	FrozenBalance float64             `json:"frozen_balance"`
	ChannelID     *int64              `json:"channel_id,omitempty"`
	Pools         []TeamExclusivePool `json:"pools"`
	CreatedAt     time.Time           `json:"created_at"`
	UpdatedAt     time.Time           `json:"updated_at"`
}

// AdminTeamBalanceAdjustResult represents the committed outcome of an admin team balance adjustment.
type AdminTeamBalanceAdjustResult struct {
	TeamID        int64     `json:"team_id"`
	Operation     string    `json:"operation"`
	Delta         float64   `json:"delta"`
	BalanceBefore float64   `json:"balance_before"`
	BalanceAfter  float64   `json:"balance_after"`
	LedgerID      *int64    `json:"ledger_id,omitempty"`
	RefID         string    `json:"ref_id,omitempty"`
	Note          string    `json:"note,omitempty"`
	Adjusted      bool      `json:"adjusted"`
	UpdatedAt     time.Time `json:"updated_at"`
}

// TeamExclusiveProxyOwner persists authoritative team ownership for a vm2api proxy ID.
type TeamExclusiveProxyOwner struct {
	ProxyID       string    `json:"proxy_id"`
	TeamID        int64     `json:"team_id"`
	VM2APIOwnerID string    `json:"vm2api_owner_id"`
	CreatedAt     time.Time `json:"created_at"`
	UpdatedAt     time.Time `json:"updated_at"`
}

// TeamPendingSlot persists a local placeholder slot awaiting proxy binding and vm2api materialization.
type TeamPendingSlot struct {
	ID            string    `json:"id"`
	TeamID        int64     `json:"team_id"`
	Platform      string    `json:"platform"`
	Name          string    `json:"name"`
	VM2APIOwnerID string    `json:"vm2api_owner_id"`
	CreatedAt     time.Time `json:"created_at"`
	UpdatedAt     time.Time `json:"updated_at"`
}

// TeamExclusivePoolRepository manages persistence for team_exclusive_pools.
type TeamExclusivePoolRepository interface {
	ListByTeamID(ctx context.Context, teamID int64) ([]TeamExclusivePool, error)
	GetByTeamIDAndPlatform(ctx context.Context, teamID int64, platform string) (*TeamExclusivePool, error)
	Upsert(ctx context.Context, pool *TeamExclusivePool) (*TeamExclusivePool, error)
	GetActiveGroupIDsForUser(ctx context.Context, userID int64) ([]int64, error)
	GetAllTeamExclusiveGroupIDs(ctx context.Context) (map[int64]int64, error)
	GetTeamIDByGroupID(ctx context.Context, groupID int64) (int64, bool, error)
	GetGroupIDsByTeamID(ctx context.Context, teamID int64) ([]int64, error)
	IsActiveTeamMember(ctx context.Context, teamID, userID int64) (bool, error)
	SyncTeamExclusiveNames(ctx context.Context, teamID int64, newName string) error
	GetTeamCRAGQuota(ctx context.Context, teamID int64) (*TeamCRAGQuota, error)
	UpdateTeamCRAGQuota(ctx context.Context, teamID int64, allowCRAG bool, maxCRAGSlots int) (*TeamCRAGQuota, error)
	ListTeamsWithExclusivePools(ctx context.Context) ([]AdminTeamExclusivePoolOverview, error)
	AdjustTeamBalance(ctx context.Context, teamID, actorUserID int64, operation string, amount float64, note string) (*AdminTeamBalanceAdjustResult, error)
	ListProxyOwners(ctx context.Context) ([]TeamExclusiveProxyOwner, error)
	ClaimProxyOwner(ctx context.Context, teamID int64, proxyID, vm2apiOwnerID string, force bool) (*TeamExclusiveProxyOwner, error)
	ReleaseProxyOwner(ctx context.Context, teamID int64, proxyID string) error
	ListPendingSlots(ctx context.Context, teamID int64) ([]TeamPendingSlot, error)
	CreatePendingSlot(ctx context.Context, slot *TeamPendingSlot) (*TeamPendingSlot, error)
	DeletePendingSlot(ctx context.Context, teamID int64, slotID string) error
}

// TeamExclusivePoolService coordinates team exclusive pool metadata, access checks, and BFF notifications.
type TeamExclusivePoolService struct {
	repo              TeamExclusivePoolRepository
	bffInternalURL    string
	bffInternalSecret string
	httpClient        *http.Client
}

// NewTeamExclusivePoolService constructs a TeamExclusivePoolService configured via env vars.
func NewTeamExclusivePoolService(repo TeamExclusivePoolRepository) *TeamExclusivePoolService {
	return &TeamExclusivePoolService{
		repo:              repo,
		bffInternalURL:    strings.TrimRight(strings.TrimSpace(os.Getenv("TEAM_POOL_BFF_INTERNAL_URL")), "/"),
		bffInternalSecret: strings.TrimSpace(os.Getenv("TEAM_POOL_BFF_INTERNAL_SECRET")),
		httpClient: &http.Client{
			Timeout: 5 * time.Second,
		},
	}
}

func (s *TeamExclusivePoolService) ListByTeamID(ctx context.Context, teamID int64) ([]TeamExclusivePool, error) {
	if s == nil || s.repo == nil {
		return nil, ErrServiceUnavailable
	}
	if teamID <= 0 {
		return nil, infraerrors.BadRequest("INVALID_TEAM_ID", "invalid team_id")
	}
	pools, err := s.repo.ListByTeamID(ctx, teamID)
	if err != nil {
		return nil, err
	}
	if pools == nil {
		pools = []TeamExclusivePool{}
	}
	return pools, nil
}

func (s *TeamExclusivePoolService) GetByTeamIDAndPlatform(ctx context.Context, teamID int64, platform string) (*TeamExclusivePool, error) {
	if s == nil || s.repo == nil {
		return nil, ErrServiceUnavailable
	}
	if teamID <= 0 {
		return nil, infraerrors.BadRequest("INVALID_TEAM_ID", "invalid team_id")
	}
	normPlatform, err := NormalizeTeamExclusivePoolPlatform(platform)
	if err != nil {
		return nil, err
	}
	return s.repo.GetByTeamIDAndPlatform(ctx, teamID, normPlatform)
}

func (s *TeamExclusivePoolService) Upsert(ctx context.Context, pool *TeamExclusivePool) (*TeamExclusivePool, error) {
	if s == nil || s.repo == nil {
		return nil, ErrServiceUnavailable
	}
	if pool == nil || pool.TeamID <= 0 {
		return nil, infraerrors.BadRequest("INVALID_TEAM_ID", "invalid team_id")
	}
	normPlatform, err := NormalizeTeamExclusivePoolPlatform(pool.Platform)
	if err != nil {
		return nil, err
	}
	cp := *pool
	cp.Platform = normPlatform
	cp.Status = strings.ToLower(strings.TrimSpace(cp.Status))
	if cp.Status == "" {
		cp.Status = TeamExclusivePoolStatusPending
	}
	switch cp.Status {
	case TeamExclusivePoolStatusPending, TeamExclusivePoolStatusActive, TeamExclusivePoolStatusError:
	default:
		return nil, infraerrors.BadRequest("INVALID_POOL_STATUS", "status must be pending, active, or error")
	}
	cp.VM2APIOwnerID = strings.TrimSpace(cp.VM2APIOwnerID)
	cp.VM2APIPoolID = strings.TrimSpace(cp.VM2APIPoolID)
	cp.VM2APIAPIKeyID = strings.TrimSpace(cp.VM2APIAPIKeyID)
	return s.repo.Upsert(ctx, &cp)
}

func (s *TeamExclusivePoolService) GetActiveGroupIDsForUser(ctx context.Context, userID int64) ([]int64, error) {
	if s == nil || s.repo == nil || userID <= 0 {
		return nil, nil
	}
	return s.repo.GetActiveGroupIDsForUser(ctx, userID)
}

func (s *TeamExclusivePoolService) GetAllTeamExclusiveGroupIDs(ctx context.Context) (map[int64]int64, error) {
	if s == nil || s.repo == nil {
		return nil, nil
	}
	return s.repo.GetAllTeamExclusiveGroupIDs(ctx)
}

func (s *TeamExclusivePoolService) GetTeamIDByGroupID(ctx context.Context, groupID int64) (int64, bool, error) {
	if s == nil || s.repo == nil || groupID <= 0 {
		return 0, false, nil
	}
	return s.repo.GetTeamIDByGroupID(ctx, groupID)
}

func (s *TeamExclusivePoolService) GetGroupIDsByTeamID(ctx context.Context, teamID int64) ([]int64, error) {
	if s == nil || s.repo == nil || teamID <= 0 {
		return nil, nil
	}
	return s.repo.GetGroupIDsByTeamID(ctx, teamID)
}

func (s *TeamExclusivePoolService) IsActiveTeamMember(ctx context.Context, teamID, userID int64) (bool, error) {
	if s == nil || s.repo == nil || teamID <= 0 || userID <= 0 {
		return false, nil
	}
	return s.repo.IsActiveTeamMember(ctx, teamID, userID)
}

func (s *TeamExclusivePoolService) SyncTeamExclusiveNames(ctx context.Context, teamID int64, newName string) error {
	if s == nil || s.repo == nil || teamID <= 0 {
		return nil
	}
	return s.repo.SyncTeamExclusiveNames(ctx, teamID, newName)
}

func (s *TeamExclusivePoolService) GetTeamCRAGQuota(ctx context.Context, teamID int64) (*TeamCRAGQuota, error) {
	if s == nil || s.repo == nil {
		return nil, ErrServiceUnavailable
	}
	if teamID <= 0 {
		return nil, infraerrors.BadRequest("INVALID_TEAM_ID", "invalid team_id")
	}
	return s.repo.GetTeamCRAGQuota(ctx, teamID)
}

func (s *TeamExclusivePoolService) UpdateTeamCRAGQuota(ctx context.Context, teamID int64, allowCRAG bool, maxCRAGSlots int) (*TeamCRAGQuota, error) {
	if s == nil || s.repo == nil {
		return nil, ErrServiceUnavailable
	}
	if teamID <= 0 {
		return nil, infraerrors.BadRequest("INVALID_TEAM_ID", "invalid team_id")
	}
	if maxCRAGSlots < 0 || maxCRAGSlots > 1000 {
		return nil, infraerrors.BadRequest("INVALID_CRAG_QUOTA", "max_crag_slots must be between 0 and 1000")
	}
	return s.repo.UpdateTeamCRAGQuota(ctx, teamID, allowCRAG, maxCRAGSlots)
}

func (s *TeamExclusivePoolService) ListTeamsWithExclusivePools(ctx context.Context) ([]AdminTeamExclusivePoolOverview, error) {
	if s == nil || s.repo == nil {
		return nil, ErrServiceUnavailable
	}
	list, err := s.repo.ListTeamsWithExclusivePools(ctx)
	if err != nil {
		return nil, err
	}
	if list == nil {
		list = []AdminTeamExclusivePoolOverview{}
	}
	return list, nil
}

// AdjustTeamBalance atomically adds, subtracts, or sets a team's wallet balance and writes an admin_adjust ledger row.
func (s *TeamExclusivePoolService) AdjustTeamBalance(ctx context.Context, teamID, actorUserID int64, operation string, amount float64, note string) (*AdminTeamBalanceAdjustResult, error) {
	if s == nil || s.repo == nil {
		return nil, ErrServiceUnavailable
	}
	if teamID <= 0 {
		return nil, infraerrors.BadRequest("INVALID_TEAM_ID", "invalid team_id")
	}
	op := strings.ToLower(strings.TrimSpace(operation))
	switch op {
	case "add", "subtract", "set":
	default:
		return nil, infraerrors.BadRequest("INVALID_OPERATION", "operation must be add, subtract, or set")
	}
	if math.IsNaN(amount) || math.IsInf(amount, 0) {
		return nil, infraerrors.BadRequest("INVALID_AMOUNT", "amount must be a finite number")
	}
	const maxTeamBalanceAdjustAmount = 1_000_000.0
	if op == "set" {
		if amount < 0 || amount > maxTeamBalanceAdjustAmount {
			return nil, infraerrors.BadRequest("INVALID_AMOUNT", "amount must be between 0 and 1000000")
		}
	} else {
		if amount <= 0 || amount > maxTeamBalanceAdjustAmount {
			return nil, infraerrors.BadRequest("INVALID_AMOUNT", "amount must be greater than 0 and at most 1000000")
		}
	}
	cleanNote := strings.TrimSpace(note)
	if runes := []rune(cleanNote); len(runes) > 500 {
		cleanNote = string(runes[:500])
	}
	return s.repo.AdjustTeamBalance(ctx, teamID, actorUserID, op, amount, cleanNote)
}

func normalizeProxyOwnerID(proxyID string) (string, error) {
	id := strings.TrimSpace(proxyID)
	if id == "" || len([]rune(id)) > 128 {
		return "", infraerrors.BadRequest("INVALID_PROXY_ID", "proxy_id must be non-empty and at most 128 characters")
	}
	return id, nil
}

// ListProxyOwners returns all persisted team-to-proxy ownership rows.
func (s *TeamExclusivePoolService) ListProxyOwners(ctx context.Context) ([]TeamExclusiveProxyOwner, error) {
	if s == nil || s.repo == nil {
		return nil, ErrServiceUnavailable
	}
	items, err := s.repo.ListProxyOwners(ctx)
	if err != nil {
		return nil, err
	}
	if items == nil {
		items = []TeamExclusiveProxyOwner{}
	}
	return items, nil
}

// ClaimProxyOwner atomically assigns proxyID to teamID (or updates vm2api_owner_id if already owned by teamID).
func (s *TeamExclusivePoolService) ClaimProxyOwner(ctx context.Context, teamID int64, proxyID, vm2apiOwnerID string, force bool) (*TeamExclusiveProxyOwner, error) {
	if s == nil || s.repo == nil {
		return nil, ErrServiceUnavailable
	}
	if teamID <= 0 {
		return nil, infraerrors.BadRequest("INVALID_TEAM_ID", "invalid team_id")
	}
	cleanProxyID, err := normalizeProxyOwnerID(proxyID)
	if err != nil {
		return nil, err
	}
	cleanOwnerID := strings.TrimSpace(vm2apiOwnerID)
	if len([]rune(cleanOwnerID)) > 128 {
		return nil, infraerrors.BadRequest("INVALID_OWNER_ID", "vm2api_owner_id must be at most 128 characters")
	}
	return s.repo.ClaimProxyOwner(ctx, teamID, cleanProxyID, cleanOwnerID, force)
}

// ReleaseProxyOwner idempotently removes proxyID ownership if owned by teamID, or returns 409 if owned by another team.
func (s *TeamExclusivePoolService) ReleaseProxyOwner(ctx context.Context, teamID int64, proxyID string) error {
	if s == nil || s.repo == nil {
		return ErrServiceUnavailable
	}
	if teamID <= 0 {
		return infraerrors.BadRequest("INVALID_TEAM_ID", "invalid team_id")
	}
	cleanProxyID, err := normalizeProxyOwnerID(proxyID)
	if err != nil {
		return err
	}
	return s.repo.ReleaseProxyOwner(ctx, teamID, cleanProxyID)
}

func normalizePendingSlotID(slotID string) (string, error) {
	id := strings.TrimSpace(slotID)
	if id == "" || len([]rune(id)) > 128 {
		return "", infraerrors.BadRequest("INVALID_PENDING_SLOT_ID", "slot id must be non-empty and at most 128 characters")
	}
	return id, nil
}

// ListPendingSlots returns placeholder slots for teamID, or for all teams when teamID <= 0.
func (s *TeamExclusivePoolService) ListPendingSlots(ctx context.Context, teamID int64) ([]TeamPendingSlot, error) {
	if s == nil || s.repo == nil {
		return nil, ErrServiceUnavailable
	}
	items, err := s.repo.ListPendingSlots(ctx, teamID)
	if err != nil {
		return nil, err
	}
	if items == nil {
		items = []TeamPendingSlot{}
	}
	return items, nil
}

// CreatePendingSlot validates and persists a placeholder slot for a team.
func (s *TeamExclusivePoolService) CreatePendingSlot(ctx context.Context, slot *TeamPendingSlot) (*TeamPendingSlot, error) {
	if s == nil || s.repo == nil {
		return nil, ErrServiceUnavailable
	}
	if slot == nil || slot.TeamID <= 0 {
		return nil, infraerrors.BadRequest("INVALID_TEAM_ID", "invalid team_id")
	}
	cleanID, err := normalizePendingSlotID(slot.ID)
	if err != nil {
		return nil, err
	}
	rawPlat := strings.TrimSpace(slot.Platform)
	if rawPlat == "" {
		rawPlat = TeamExclusivePoolPlatformGemini
	}
	normPlatform, err := NormalizeTeamExclusivePoolPlatform(rawPlat)
	if err != nil {
		return nil, err
	}
	cleanName := strings.TrimSpace(slot.Name)
	if runes := []rune(cleanName); len(runes) > 128 {
		cleanName = string(runes[:128])
	}
	cleanOwner := strings.TrimSpace(slot.VM2APIOwnerID)
	if len([]rune(cleanOwner)) > 128 {
		return nil, infraerrors.BadRequest("INVALID_OWNER_ID", "vm2api_owner_id must be at most 128 characters")
	}
	return s.repo.CreatePendingSlot(ctx, &TeamPendingSlot{
		ID:            cleanID,
		TeamID:        slot.TeamID,
		Platform:      normPlatform,
		Name:          cleanName,
		VM2APIOwnerID: cleanOwner,
	})
}

// DeletePendingSlot idempotently removes slotID if owned by teamID, or returns 409 if owned by another team.
func (s *TeamExclusivePoolService) DeletePendingSlot(ctx context.Context, teamID int64, slotID string) error {
	if s == nil || s.repo == nil {
		return ErrServiceUnavailable
	}
	if teamID <= 0 {
		return infraerrors.BadRequest("INVALID_TEAM_ID", "invalid team_id")
	}
	cleanID, err := normalizePendingSlotID(slotID)
	if err != nil {
		return err
	}
	return s.repo.DeletePendingSlot(ctx, teamID, cleanID)
}

// NotifyEnsurePool notifies the external team-pool-bff to provision the team's exclusive pool.
func (s *TeamExclusivePoolService) NotifyEnsurePool(ctx context.Context, teamID int64, teamName string) {
	if s == nil || s.bffInternalURL == "" || teamID <= 0 {
		return
	}
	url := fmt.Sprintf("%s/internal/teams/%d/ensure-pool", s.bffInternalURL, teamID)
	payload := map[string]any{
		"team_id":   teamID,
		"team_name": teamName,
	}
	s.postInternalBFF(ctx, url, payload, "notify_ensure_pool", teamID)
}

// NotifyRenamePool notifies the external team-pool-bff that the team was renamed.
func (s *TeamExclusivePoolService) NotifyRenamePool(ctx context.Context, teamID int64, newName string) {
	if s == nil || s.bffInternalURL == "" || teamID <= 0 {
		return
	}
	url := fmt.Sprintf("%s/internal/teams/%d/rename", s.bffInternalURL, teamID)
	payload := map[string]any{
		"team_id":   teamID,
		"team_name": newName,
		"name":      newName,
	}
	s.postInternalBFF(ctx, url, payload, "notify_rename_pool", teamID)
}

func (s *TeamExclusivePoolService) postInternalBFF(ctx context.Context, url string, payload map[string]any, op string, teamID int64) {
	body, err := json.Marshal(payload)
	if err != nil {
		slog.Warn("team_exclusive_pool_bff_marshal_failed", "op", op, "team_id", teamID, "error", err)
		return
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, url, bytes.NewReader(body))
	if err != nil {
		slog.Warn("team_exclusive_pool_bff_request_failed", "op", op, "team_id", teamID, "error", err)
		return
	}
	req.Header.Set("Content-Type", "application/json")
	if s.bffInternalSecret != "" {
		req.Header.Set("X-Internal-Secret", s.bffInternalSecret)
	}
	client := s.httpClient
	if client == nil {
		client = &http.Client{Timeout: 5 * time.Second}
	}
	resp, err := client.Do(req)
	if err != nil {
		slog.Warn("team_exclusive_pool_bff_call_failed", "op", op, "team_id", teamID, "url", url, "error", err)
		return
	}
	defer func() { _ = resp.Body.Close() }()
	_, _ = io.Copy(io.Discard, io.LimitReader(resp.Body, 4096))
	if resp.StatusCode >= 300 {
		slog.Warn("team_exclusive_pool_bff_non_2xx", "op", op, "team_id", teamID, "url", url, "status", resp.StatusCode)
	}
}
