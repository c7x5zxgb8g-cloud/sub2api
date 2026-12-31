package service

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"sort"
	"sync"
	"testing"
	"time"

	"github.com/stretchr/testify/require"
)

type teamPoolTestUserRepo struct {
	UserRepository
	users map[int64]*User
}

func (r *teamPoolTestUserRepo) GetByID(_ context.Context, id int64) (*User, error) {
	u, ok := r.users[id]
	if !ok {
		return nil, ErrUserNotFound
	}
	return u, nil
}

type teamPoolTestGroupRepo struct {
	GroupRepository
	groups []Group
}

func (r *teamPoolTestGroupRepo) ListActive(context.Context) ([]Group, error) {
	return append([]Group(nil), r.groups...), nil
}

func (r *teamPoolTestGroupRepo) GetByID(_ context.Context, id int64) (*Group, error) {
	for i := range r.groups {
		if r.groups[i].ID == id {
			g := r.groups[i]
			return &g, nil
		}
	}
	return nil, ErrGroupNotFound
}

type teamPoolTestSubRepo struct {
	UserSubscriptionRepository
}

func (r *teamPoolTestSubRepo) ListActiveByUserID(context.Context, int64) ([]UserSubscription, error) {
	return nil, nil
}

type teamPoolKey struct {
	teamID   int64
	platform string
}

type memTeamExclusivePoolRepo struct {
	mu           sync.Mutex
	pools        map[teamPoolKey]*TeamExclusivePool
	teamActive   map[int64]bool
	memberStatus map[int64]map[int64]string // teamID -> userID -> status ("active"|"suspended"|"removed")
	syncedNames  map[int64]string
}

func newMemTeamExclusivePoolRepo() *memTeamExclusivePoolRepo {
	return &memTeamExclusivePoolRepo{
		pools:        make(map[teamPoolKey]*TeamExclusivePool),
		teamActive:   make(map[int64]bool),
		memberStatus: make(map[int64]map[int64]string),
		syncedNames:  make(map[int64]string),
	}
}

func (r *memTeamExclusivePoolRepo) setMember(teamID, userID int64, status string) {
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.memberStatus[teamID] == nil {
		r.memberStatus[teamID] = make(map[int64]string)
	}
	r.memberStatus[teamID][userID] = status
}

func platformSortRank(p string) int {
	switch p {
	case TeamExclusivePoolPlatformAnthropic:
		return 1
	case TeamExclusivePoolPlatformOpenAI:
		return 2
	case TeamExclusivePoolPlatformGemini:
		return 3
	default:
		return 9
	}
}

func (r *memTeamExclusivePoolRepo) ListByTeamID(_ context.Context, teamID int64) ([]TeamExclusivePool, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	out := make([]TeamExclusivePool, 0)
	for k, p := range r.pools {
		if k.teamID == teamID {
			out = append(out, *p)
		}
	}
	sort.Slice(out, func(i, j int) bool {
		ri, rj := platformSortRank(out[i].Platform), platformSortRank(out[j].Platform)
		if ri != rj {
			return ri < rj
		}
		return out[i].Platform < out[j].Platform
	})
	return out, nil
}

func (r *memTeamExclusivePoolRepo) GetByTeamIDAndPlatform(_ context.Context, teamID int64, platform string) (*TeamExclusivePool, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	p, ok := r.pools[teamPoolKey{teamID: teamID, platform: platform}]
	if !ok {
		return nil, ErrTeamExclusivePoolNotFound
	}
	cp := *p
	return &cp, nil
}

func (r *memTeamExclusivePoolRepo) Upsert(_ context.Context, pool *TeamExclusivePool) (*TeamExclusivePool, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	cp := *pool
	if cp.Platform == "" {
		cp.Platform = TeamExclusivePoolPlatformAnthropic
	}
	key := teamPoolKey{teamID: cp.TeamID, platform: cp.Platform}
	now := time.Now()
	if existing, ok := r.pools[key]; ok {
		cp.CreatedAt = existing.CreatedAt
	} else {
		cp.CreatedAt = now
	}
	cp.UpdatedAt = now
	r.pools[key] = &cp
	out := cp
	return &out, nil
}

func (r *memTeamExclusivePoolRepo) GetActiveGroupIDsForUser(_ context.Context, userID int64) ([]int64, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	var out []int64
	for key, pool := range r.pools {
		if !r.teamActive[key.teamID] || pool.ExclusiveGroupID == nil {
			continue
		}
		if r.memberStatus[key.teamID][userID] == TeamMemberStatusActive {
			out = append(out, *pool.ExclusiveGroupID)
		}
	}
	sort.Slice(out, func(i, j int) bool { return out[i] < out[j] })
	return out, nil
}

func (r *memTeamExclusivePoolRepo) GetAllTeamExclusiveGroupIDs(context.Context) (map[int64]int64, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	out := make(map[int64]int64)
	for key, pool := range r.pools {
		if pool.ExclusiveGroupID != nil {
			out[*pool.ExclusiveGroupID] = key.teamID
		}
	}
	return out, nil
}

func (r *memTeamExclusivePoolRepo) GetTeamIDByGroupID(_ context.Context, groupID int64) (int64, bool, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	for key, pool := range r.pools {
		if pool.ExclusiveGroupID != nil && *pool.ExclusiveGroupID == groupID {
			return key.teamID, true, nil
		}
	}
	return 0, false, nil
}

func (r *memTeamExclusivePoolRepo) GetGroupIDsByTeamID(_ context.Context, teamID int64) ([]int64, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	var out []int64
	for key, pool := range r.pools {
		if key.teamID == teamID && pool.ExclusiveGroupID != nil {
			out = append(out, *pool.ExclusiveGroupID)
		}
	}
	sort.Slice(out, func(i, j int) bool { return out[i] < out[j] })
	return out, nil
}

func (r *memTeamExclusivePoolRepo) IsActiveTeamMember(_ context.Context, teamID, userID int64) (bool, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	if !r.teamActive[teamID] {
		return false, nil
	}
	return r.memberStatus[teamID][userID] == TeamMemberStatusActive, nil
}

func (r *memTeamExclusivePoolRepo) SyncTeamExclusiveNames(_ context.Context, teamID int64, newName string) error {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.syncedNames[teamID] = newName
	return nil
}

func (r *memTeamExclusivePoolRepo) GetTeamCRAGQuota(_ context.Context, teamID int64) (*TeamCRAGQuota, error) {
	return &TeamCRAGQuota{TeamID: teamID, AllowCRAG: false, MaxCRAGSlots: 0}, nil
}

func (r *memTeamExclusivePoolRepo) UpdateTeamCRAGQuota(_ context.Context, teamID int64, allowCRAG bool, maxCRAGSlots int) (*TeamCRAGQuota, error) {
	return &TeamCRAGQuota{TeamID: teamID, AllowCRAG: allowCRAG, MaxCRAGSlots: maxCRAGSlots}, nil
}

func (r *memTeamExclusivePoolRepo) ListTeamsWithExclusivePools(context.Context) ([]AdminTeamExclusivePoolOverview, error) {
	return []AdminTeamExclusivePoolOverview{}, nil
}

func (r *memTeamExclusivePoolRepo) AdjustTeamBalance(_ context.Context, teamID, _ int64, operation string, amount float64, note string) (*AdminTeamBalanceAdjustResult, error) {
	return &AdminTeamBalanceAdjustResult{
		TeamID:        teamID,
		Operation:     operation,
		Delta:         amount,
		BalanceBefore: 0,
		BalanceAfter:  amount,
		Note:          note,
		Adjusted:      true,
	}, nil
}

func (r *memTeamExclusivePoolRepo) ListProxyOwners(context.Context) ([]TeamExclusiveProxyOwner, error) {
	return []TeamExclusiveProxyOwner{}, nil
}

func (r *memTeamExclusivePoolRepo) ClaimProxyOwner(_ context.Context, teamID int64, proxyID, vm2apiOwnerID string, _ bool) (*TeamExclusiveProxyOwner, error) {
	return &TeamExclusiveProxyOwner{ProxyID: proxyID, TeamID: teamID, VM2APIOwnerID: vm2apiOwnerID}, nil
}

func (r *memTeamExclusivePoolRepo) ReleaseProxyOwner(context.Context, int64, string) error {
	return nil
}

func (r *memTeamExclusivePoolRepo) ListPendingSlots(context.Context, int64) ([]TeamPendingSlot, error) {
	return []TeamPendingSlot{}, nil
}

func (r *memTeamExclusivePoolRepo) CreatePendingSlot(_ context.Context, slot *TeamPendingSlot) (*TeamPendingSlot, error) {
	cp := *slot
	return &cp, nil
}

func (r *memTeamExclusivePoolRepo) DeletePendingSlot(context.Context, int64, string) error {
	return nil
}

func TestTeamExclusivePoolServiceAdjustTeamBalanceValidation(t *testing.T) {
	svc := NewTeamExclusivePoolService(&memTeamExclusivePoolRepo{})
	ctx := context.Background()

	_, err := svc.AdjustTeamBalance(ctx, 0, 1, "add", 10, "")
	require.Error(t, err)

	_, err = svc.AdjustTeamBalance(ctx, 5, 1, "multiply", 10, "")
	require.Error(t, err)

	_, err = svc.AdjustTeamBalance(ctx, 5, 1, "add", 0, "")
	require.Error(t, err)

	_, err = svc.AdjustTeamBalance(ctx, 5, 1, "subtract", -5, "")
	require.Error(t, err)

	_, err = svc.AdjustTeamBalance(ctx, 5, 1, "set", -1, "")
	require.Error(t, err)

	res, err := svc.AdjustTeamBalance(ctx, 5, 1, "set", 0, "  reset  ")
	require.NoError(t, err)
	require.Equal(t, "reset", res.Note)

	res, err = svc.AdjustTeamBalance(ctx, 5, 1, "ADD", 25.5, "offline wire")
	require.NoError(t, err)
	require.Equal(t, "add", res.Operation)
	require.Equal(t, 25.5, res.BalanceAfter)
}

func groupIDsOf(groups []Group) []int64 {
	ids := make([]int64, 0, len(groups))
	for _, g := range groups {
		ids = append(ids, g.ID)
	}
	return ids
}

func TestTeamExclusivePoolIsolation(t *testing.T) {
	const (
		publicGroupID      = int64(1)
		teamAClaudeGroupID = int64(101)
		teamACodexGroupID  = int64(102)
		teamBClaudeGroupID = int64(201)

		sharedChannelAID = int64(501)
		sharedChannelBID = int64(502)

		teamAID = int64(10)
		teamBID = int64(20)

		memberAUserID   = int64(1001)
		memberABUserID  = int64(1002)
		nonMemberUserID = int64(1003)
	)

	groupAClaude := Group{ID: teamAClaudeGroupID, Name: "Team A · Claude", Platform: PlatformAnthropic, Status: StatusActive, IsExclusive: true, SubscriptionType: SubscriptionTypeStandard}
	groupACodex := Group{ID: teamACodexGroupID, Name: "Team A · Codex", Platform: PlatformOpenAI, Status: StatusActive, IsExclusive: true, SubscriptionType: SubscriptionTypeStandard}
	groupBClaude := Group{ID: teamBClaudeGroupID, Name: "Team B · Claude", Platform: PlatformAnthropic, Status: StatusActive, IsExclusive: true, SubscriptionType: SubscriptionTypeStandard}
	groupPub := Group{ID: publicGroupID, Name: "Public Pool", Platform: PlatformAnthropic, Status: StatusActive, IsExclusive: false, SubscriptionType: SubscriptionTypeStandard}

	poolRepo := newMemTeamExclusivePoolRepo()
	poolRepo.teamActive[teamAID] = true
	poolRepo.teamActive[teamBID] = true

	gAClaude, gACodex, gBClaude := teamAClaudeGroupID, teamACodexGroupID, teamBClaudeGroupID
	chA, chB := sharedChannelAID, sharedChannelBID
	_, err := poolRepo.Upsert(context.Background(), &TeamExclusivePool{
		TeamID: teamAID, Platform: TeamExclusivePoolPlatformAnthropic,
		ExclusiveGroupID: &gAClaude, ChannelID: &chA, Status: TeamExclusivePoolStatusActive,
	})
	require.NoError(t, err)
	_, err = poolRepo.Upsert(context.Background(), &TeamExclusivePool{
		TeamID: teamAID, Platform: TeamExclusivePoolPlatformOpenAI,
		ExclusiveGroupID: &gACodex, ChannelID: &chA, Status: TeamExclusivePoolStatusActive,
	})
	require.NoError(t, err)
	_, err = poolRepo.Upsert(context.Background(), &TeamExclusivePool{
		TeamID: teamBID, Platform: TeamExclusivePoolPlatformAnthropic,
		ExclusiveGroupID: &gBClaude, ChannelID: &chB, Status: TeamExclusivePoolStatusActive,
	})
	require.NoError(t, err)

	poolRepo.setMember(teamAID, memberAUserID, TeamMemberStatusActive)
	poolRepo.setMember(teamAID, memberABUserID, TeamMemberStatusActive)
	poolRepo.setMember(teamBID, memberABUserID, TeamMemberStatusActive)

	// Deliberately put Team A's anthropic + openai exclusive group IDs in personal AllowedGroups
	// to prove strict isolation still blocks personal keys and non-members for BOTH platforms.
	users := &teamPoolTestUserRepo{
		users: map[int64]*User{
			memberAUserID:   {ID: memberAUserID, Status: StatusActive, AllowedGroups: []int64{teamAClaudeGroupID, teamACodexGroupID}},
			memberABUserID:  {ID: memberABUserID, Status: StatusActive},
			nonMemberUserID: {ID: nonMemberUserID, Status: StatusActive, AllowedGroups: []int64{teamAClaudeGroupID, teamACodexGroupID}},
		},
	}
	groups := &teamPoolTestGroupRepo{groups: []Group{groupPub, groupAClaude, groupACodex, groupBClaude}}
	poolSvc := NewTeamExclusivePoolService(poolRepo)

	apiKeySvc := &APIKeyService{
		userRepo:           users,
		groupRepo:          groups,
		userSubRepo:        &teamPoolTestSubRepo{},
		teamExclusivePools: poolSvc,
	}

	t.Run("(a) non-member cannot see or bind any platform exclusive group", func(t *testing.T) {
		ctx := context.Background()
		u := users.users[nonMemberUserID]

		avail, err := apiKeySvc.GetAvailableGroups(ctx, nonMemberUserID)
		require.NoError(t, err)
		require.Equal(t, []int64{publicGroupID}, groupIDsOf(avail))

		availCh, err := apiKeySvc.GetAvailableGroups(WithChannelDisplayAllTeams(ctx), nonMemberUserID)
		require.NoError(t, err)
		require.Equal(t, []int64{publicGroupID}, groupIDsOf(availCh))

		availTeamA, err := apiKeySvc.GetAvailableGroups(WithTeamKeyContext(ctx, teamAID), nonMemberUserID)
		require.NoError(t, err)
		require.Equal(t, []int64{publicGroupID}, groupIDsOf(availTeamA))

		require.False(t, apiKeySvc.canUserBindGroup(ctx, u, &groupAClaude))
		require.False(t, apiKeySvc.canUserBindGroup(ctx, u, &groupACodex))
		require.False(t, apiKeySvc.canUserBindGroup(WithTeamKeyContext(ctx, teamAID), u, &groupAClaude))
		require.False(t, apiKeySvc.canUserBindGroup(WithTeamKeyContext(ctx, teamAID), u, &groupACodex))
		require.True(t, apiKeySvc.canUserBindGroup(ctx, u, &groupPub))
	})

	t.Run("(b) active member sees both anthropic and openai groups in channel display and can bind both in Team A key", func(t *testing.T) {
		ctx := context.Background()
		u := users.users[memberAUserID]

		availCh, err := apiKeySvc.GetAvailableGroups(WithChannelDisplayAllTeams(ctx), memberAUserID)
		require.NoError(t, err)
		require.Equal(t, []int64{publicGroupID, teamAClaudeGroupID, teamACodexGroupID}, groupIDsOf(availCh))

		teamACtx := WithTeamKeyContext(ctx, teamAID)
		availTeamA, err := apiKeySvc.GetAvailableGroups(teamACtx, memberAUserID)
		require.NoError(t, err)
		require.Equal(t, []int64{publicGroupID, teamAClaudeGroupID, teamACodexGroupID}, groupIDsOf(availTeamA))
		require.True(t, apiKeySvc.canUserBindGroup(teamACtx, u, &groupAClaude))
		require.True(t, apiKeySvc.canUserBindGroup(teamACtx, u, &groupACodex))
		require.True(t, apiKeySvc.canUserBindGroup(teamACtx, u, &groupPub))
		require.False(t, apiKeySvc.canUserBindGroup(teamACtx, u, &groupBClaude))
	})

	t.Run("(c) personal key (team_id == nil) is rejected from binding both anthropic and openai exclusive groups", func(t *testing.T) {
		ctx := context.Background()
		u := users.users[memberAUserID]

		avail, err := apiKeySvc.GetAvailableGroups(ctx, memberAUserID)
		require.NoError(t, err)
		require.Equal(t, []int64{publicGroupID}, groupIDsOf(avail))

		require.False(t, apiKeySvc.canUserBindGroup(ctx, u, &groupAClaude))
		require.False(t, apiKeySvc.canUserBindGroup(ctx, u, &groupACodex))
	})

	t.Run("(d) Team B key is rejected from binding both Team A anthropic and openai exclusive groups", func(t *testing.T) {
		ctx := context.Background()
		u := users.users[memberABUserID]

		// Channel display shows ALL active teams' platforms (Team A Claude + Codex, Team B Claude)
		availCh, err := apiKeySvc.GetAvailableGroups(WithChannelDisplayAllTeams(ctx), memberABUserID)
		require.NoError(t, err)
		require.Equal(t, []int64{publicGroupID, teamAClaudeGroupID, teamACodexGroupID, teamBClaudeGroupID}, groupIDsOf(availCh))

		// Team B key context ONLY exposes Team B exclusive group
		teamBCtx := WithTeamKeyContext(ctx, teamBID)
		availTeamB, err := apiKeySvc.GetAvailableGroups(teamBCtx, memberABUserID)
		require.NoError(t, err)
		require.Equal(t, []int64{publicGroupID, teamBClaudeGroupID}, groupIDsOf(availTeamB))

		require.False(t, apiKeySvc.canUserBindGroup(teamBCtx, u, &groupAClaude))
		require.False(t, apiKeySvc.canUserBindGroup(teamBCtx, u, &groupACodex))
		require.True(t, apiKeySvc.canUserBindGroup(teamBCtx, u, &groupBClaude))
	})

	t.Run("(e) suspended or removed member immediately loses access to both platforms", func(t *testing.T) {
		ctx := context.Background()
		u := users.users[memberAUserID]
		teamACtx := WithTeamKeyContext(ctx, teamAID)

		poolRepo.setMember(teamAID, memberAUserID, TeamMemberStatusSuspended)

		availCh, err := apiKeySvc.GetAvailableGroups(WithChannelDisplayAllTeams(ctx), memberAUserID)
		require.NoError(t, err)
		require.Equal(t, []int64{publicGroupID}, groupIDsOf(availCh))

		availTeamA, err := apiKeySvc.GetAvailableGroups(teamACtx, memberAUserID)
		require.NoError(t, err)
		require.Equal(t, []int64{publicGroupID}, groupIDsOf(availTeamA))
		require.False(t, apiKeySvc.canUserBindGroup(teamACtx, u, &groupAClaude))
		require.False(t, apiKeySvc.canUserBindGroup(teamACtx, u, &groupACodex))

		poolRepo.setMember(teamAID, memberAUserID, TeamMemberStatusRemoved)
		require.False(t, apiKeySvc.canUserBindGroup(teamACtx, u, &groupAClaude))
		require.False(t, apiKeySvc.canUserBindGroup(teamACtx, u, &groupACodex))
	})
}

func TestTeamExclusivePoolNotifierAndUpsertValidation(t *testing.T) {
	var mu sync.Mutex
	var gotPaths []string
	var gotSecrets []string
	var gotBodies []map[string]any

	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var body map[string]any
		_ = json.NewDecoder(r.Body).Decode(&body)
		mu.Lock()
		gotPaths = append(gotPaths, r.URL.Path)
		gotSecrets = append(gotSecrets, r.Header.Get("X-Internal-Secret"))
		gotBodies = append(gotBodies, body)
		mu.Unlock()
		w.WriteHeader(http.StatusOK)
	}))
	defer srv.Close()

	repo := newMemTeamExclusivePoolRepo()
	svc := &TeamExclusivePoolService{
		repo:              repo,
		bffInternalURL:    srv.URL,
		bffInternalSecret: "test-secret-123",
		httpClient:        srv.Client(),
	}

	svc.NotifyEnsurePool(context.Background(), 42, "Alpha Team")
	svc.NotifyRenamePool(context.Background(), 42, "Beta Team")

	mu.Lock()
	require.Equal(t, []string{"/internal/teams/42/ensure-pool", "/internal/teams/42/rename"}, gotPaths)
	require.Equal(t, []string{"test-secret-123", "test-secret-123"}, gotSecrets)
	require.Equal(t, "Alpha Team", gotBodies[0]["team_name"])
	require.Equal(t, "Beta Team", gotBodies[1]["name"])
	mu.Unlock()

	// Status & platform validation
	_, err := svc.Upsert(context.Background(), &TeamExclusivePool{TeamID: 42, Status: "invalid"})
	require.Error(t, err)

	_, err = svc.Upsert(context.Background(), &TeamExclusivePool{TeamID: 42, Platform: "unknown"})
	require.Error(t, err)

	// Default platform is "anthropic", default status is "pending"
	chID := int64(700)
	gClaude := int64(801)
	gCodex := int64(802)
	savedAnthropic, err := svc.Upsert(context.Background(), &TeamExclusivePool{
		TeamID:           42,
		ExclusiveGroupID: &gClaude,
		ChannelID:        &chID,
		VM2APIPoolID:     "pool-42-anthropic",
	})
	require.NoError(t, err)
	require.Equal(t, TeamExclusivePoolPlatformAnthropic, savedAnthropic.Platform)
	require.Equal(t, TeamExclusivePoolStatusPending, savedAnthropic.Status)
	require.Equal(t, "pool-42-anthropic", savedAnthropic.VM2APIPoolID)

	// Upsert second platform sharing the same channel_id
	savedOpenAI, err := svc.Upsert(context.Background(), &TeamExclusivePool{
		TeamID:           42,
		Platform:         TeamExclusivePoolPlatformOpenAI,
		ExclusiveGroupID: &gCodex,
		ChannelID:        &chID,
		VM2APIPoolID:     "pool-42-openai",
		Status:           TeamExclusivePoolStatusActive,
	})
	require.NoError(t, err)
	require.Equal(t, TeamExclusivePoolPlatformOpenAI, savedOpenAI.Platform)
	require.Equal(t, TeamExclusivePoolStatusActive, savedOpenAI.Status)

	// ListByTeamID returns both in deterministic order
	list, err := svc.ListByTeamID(context.Background(), 42)
	require.NoError(t, err)
	require.Len(t, list, 2)
	require.Equal(t, TeamExclusivePoolPlatformAnthropic, list[0].Platform)
	require.Equal(t, TeamExclusivePoolPlatformOpenAI, list[1].Platform)

	// GetByTeamIDAndPlatform returns exact row or 404/400
	gotCodex, err := svc.GetByTeamIDAndPlatform(context.Background(), 42, "openai")
	require.NoError(t, err)
	require.Equal(t, "pool-42-openai", gotCodex.VM2APIPoolID)

	_, err = svc.GetByTeamIDAndPlatform(context.Background(), 42, "gemini")
	require.ErrorIs(t, err, ErrTeamExclusivePoolNotFound)

	_, err = svc.GetByTeamIDAndPlatform(context.Background(), 42, "bogus")
	require.Error(t, err)

	// GetGroupIDsByTeamID returns both group IDs
	gids, err := svc.GetGroupIDsByTeamID(context.Background(), 42)
	require.NoError(t, err)
	require.Equal(t, []int64{gClaude, gCodex}, gids)
}
