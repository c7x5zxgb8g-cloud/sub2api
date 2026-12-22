package service

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"log/slog"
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
)

var (
	ErrTeamExclusivePoolNotFound = infraerrors.NotFound("TEAM_EXCLUSIVE_POOL_NOT_FOUND", "team exclusive pool not found")
)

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

// TeamExclusivePool maps a sub2api team to its exclusive group/channel/account and vm2api pool.
type TeamExclusivePool struct {
	TeamID           int64     `json:"team_id"`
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

// TeamExclusivePoolRepository manages persistence for team_exclusive_pools.
type TeamExclusivePoolRepository interface {
	GetByTeamID(ctx context.Context, teamID int64) (*TeamExclusivePool, error)
	Upsert(ctx context.Context, pool *TeamExclusivePool) (*TeamExclusivePool, error)
	GetActiveGroupIDsForUser(ctx context.Context, userID int64) ([]int64, error)
	GetAllTeamExclusiveGroupIDs(ctx context.Context) (map[int64]int64, error)
	GetTeamIDByGroupID(ctx context.Context, groupID int64) (int64, bool, error)
	GetGroupIDByTeamID(ctx context.Context, teamID int64) (int64, bool, error)
	IsActiveTeamMember(ctx context.Context, teamID, userID int64) (bool, error)
	SyncTeamExclusiveNames(ctx context.Context, teamID int64, newName string) error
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

func (s *TeamExclusivePoolService) GetByTeamID(ctx context.Context, teamID int64) (*TeamExclusivePool, error) {
	if s == nil || s.repo == nil {
		return nil, ErrServiceUnavailable
	}
	if teamID <= 0 {
		return nil, infraerrors.BadRequest("INVALID_TEAM_ID", "invalid team_id")
	}
	return s.repo.GetByTeamID(ctx, teamID)
}

func (s *TeamExclusivePoolService) Upsert(ctx context.Context, pool *TeamExclusivePool) (*TeamExclusivePool, error) {
	if s == nil || s.repo == nil {
		return nil, ErrServiceUnavailable
	}
	if pool == nil || pool.TeamID <= 0 {
		return nil, infraerrors.BadRequest("INVALID_TEAM_ID", "invalid team_id")
	}
	cp := *pool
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

func (s *TeamExclusivePoolService) GetGroupIDByTeamID(ctx context.Context, teamID int64) (int64, bool, error) {
	if s == nil || s.repo == nil || teamID <= 0 {
		return 0, false, nil
	}
	return s.repo.GetGroupIDByTeamID(ctx, teamID)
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
