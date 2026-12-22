package service

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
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

type memTeamExclusivePoolRepo struct {
	mu           sync.Mutex
	pools        map[int64]*TeamExclusivePool
	teamActive   map[int64]bool
	memberStatus map[int64]map[int64]string // teamID -> userID -> status ("active"|"suspended"|"removed")
	syncedNames  map[int64]string
}

func newMemTeamExclusivePoolRepo() *memTeamExclusivePoolRepo {
	return &memTeamExclusivePoolRepo{
		pools:        make(map[int64]*TeamExclusivePool),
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

func (r *memTeamExclusivePoolRepo) GetByTeamID(_ context.Context, teamID int64) (*TeamExclusivePool, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	p, ok := r.pools[teamID]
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
	now := time.Now()
	if existing, ok := r.pools[pool.TeamID]; ok {
		cp.CreatedAt = existing.CreatedAt
	} else {
		cp.CreatedAt = now
	}
	cp.UpdatedAt = now
	r.pools[pool.TeamID] = &cp
	out := cp
	return &out, nil
}

func (r *memTeamExclusivePoolRepo) GetActiveGroupIDsForUser(_ context.Context, userID int64) ([]int64, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	var out []int64
	for teamID, pool := range r.pools {
		if !r.teamActive[teamID] || pool.ExclusiveGroupID == nil {
			continue
		}
		if r.memberStatus[teamID][userID] == TeamMemberStatusActive {
			out = append(out, *pool.ExclusiveGroupID)
		}
	}
	return out, nil
}

func (r *memTeamExclusivePoolRepo) GetAllTeamExclusiveGroupIDs(context.Context) (map[int64]int64, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	out := make(map[int64]int64)
	for teamID, pool := range r.pools {
		if pool.ExclusiveGroupID != nil {
			out[*pool.ExclusiveGroupID] = teamID
		}
	}
	return out, nil
}

func (r *memTeamExclusivePoolRepo) GetTeamIDByGroupID(_ context.Context, groupID int64) (int64, bool, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	for teamID, pool := range r.pools {
		if pool.ExclusiveGroupID != nil && *pool.ExclusiveGroupID == groupID {
			return teamID, true, nil
		}
	}
	return 0, false, nil
}

func (r *memTeamExclusivePoolRepo) GetGroupIDByTeamID(_ context.Context, teamID int64) (int64, bool, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	pool, ok := r.pools[teamID]
	if !ok || pool.ExclusiveGroupID == nil {
		return 0, false, nil
	}
	return *pool.ExclusiveGroupID, true, nil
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

func groupIDsOf(groups []Group) []int64 {
	ids := make([]int64, 0, len(groups))
	for _, g := range groups {
		ids = append(ids, g.ID)
	}
	return ids
}

func TestTeamExclusivePoolIsolation(t *testing.T) {
	const (
		publicGroupID = int64(1)
		teamAGroupID  = int64(101)
		teamBGroupID  = int64(102)

		teamAID = int64(10)
		teamBID = int64(20)

		memberAUserID   = int64(1001)
		memberABUserID  = int64(1002)
		nonMemberUserID = int64(1003)
	)

	groupA := Group{ID: teamAGroupID, Name: "Team A Pool", Platform: PlatformAnthropic, Status: StatusActive, IsExclusive: true, SubscriptionType: SubscriptionTypeStandard}
	groupB := Group{ID: teamBGroupID, Name: "Team B Pool", Platform: PlatformAnthropic, Status: StatusActive, IsExclusive: true, SubscriptionType: SubscriptionTypeStandard}
	groupPub := Group{ID: publicGroupID, Name: "Public Pool", Platform: PlatformAnthropic, Status: StatusActive, IsExclusive: false, SubscriptionType: SubscriptionTypeStandard}

	poolRepo := newMemTeamExclusivePoolRepo()
	poolRepo.teamActive[teamAID] = true
	poolRepo.teamActive[teamBID] = true
	gA, gB := teamAGroupID, teamBGroupID
	_, err := poolRepo.Upsert(context.Background(), &TeamExclusivePool{TeamID: teamAID, ExclusiveGroupID: &gA, Status: TeamExclusivePoolStatusActive})
	require.NoError(t, err)
	_, err = poolRepo.Upsert(context.Background(), &TeamExclusivePool{TeamID: teamBID, ExclusiveGroupID: &gB, Status: TeamExclusivePoolStatusActive})
	require.NoError(t, err)

	poolRepo.setMember(teamAID, memberAUserID, TeamMemberStatusActive)
	poolRepo.setMember(teamAID, memberABUserID, TeamMemberStatusActive)
	poolRepo.setMember(teamBID, memberABUserID, TeamMemberStatusActive)

	// Deliberately put teamAGroupID in memberA's personal AllowedGroups to prove strict isolation still blocks personal keys.
	users := &teamPoolTestUserRepo{
		users: map[int64]*User{
			memberAUserID:   {ID: memberAUserID, Status: StatusActive, AllowedGroups: []int64{teamAGroupID}},
			memberABUserID:  {ID: memberABUserID, Status: StatusActive},
			nonMemberUserID: {ID: nonMemberUserID, Status: StatusActive, AllowedGroups: []int64{teamAGroupID}},
		},
	}
	groups := &teamPoolTestGroupRepo{groups: []Group{groupPub, groupA, groupB}}
	poolSvc := NewTeamExclusivePoolService(poolRepo)

	apiKeySvc := &APIKeyService{
		userRepo:           users,
		groupRepo:          groups,
		userSubRepo:        &teamPoolTestSubRepo{},
		teamExclusivePools: poolSvc,
	}

	t.Run("(a) non-member cannot see or bind team exclusive group", func(t *testing.T) {
		ctx := context.Background()
		u := users.users[nonMemberUserID]

		// Personal context
		avail, err := apiKeySvc.GetAvailableGroups(ctx, nonMemberUserID)
		require.NoError(t, err)
		require.Equal(t, []int64{publicGroupID}, groupIDsOf(avail))

		// Channel display context
		availCh, err := apiKeySvc.GetAvailableGroups(WithChannelDisplayAllTeams(ctx), nonMemberUserID)
		require.NoError(t, err)
		require.Equal(t, []int64{publicGroupID}, groupIDsOf(availCh))

		// Team A query context
		availTeamA, err := apiKeySvc.GetAvailableGroups(WithTeamKeyContext(ctx, teamAID), nonMemberUserID)
		require.NoError(t, err)
		require.Equal(t, []int64{publicGroupID}, groupIDsOf(availTeamA))

		// Bind checks
		require.False(t, apiKeySvc.canUserBindGroup(ctx, u, &groupA))
		require.False(t, apiKeySvc.canUserBindGroup(WithTeamKeyContext(ctx, teamAID), u, &groupA))
		require.True(t, apiKeySvc.canUserBindGroup(ctx, u, &groupPub))
	})

	t.Run("(b) active member sees it in channel display and can bind in Team T key", func(t *testing.T) {
		ctx := context.Background()
		u := users.users[memberAUserID]

		// Channel display includes Team A exclusive group + public group (not Team B)
		availCh, err := apiKeySvc.GetAvailableGroups(WithChannelDisplayAllTeams(ctx), memberAUserID)
		require.NoError(t, err)
		require.Equal(t, []int64{publicGroupID, teamAGroupID}, groupIDsOf(availCh))

		// Team A key context includes Team A exclusive group + public group
		teamACtx := WithTeamKeyContext(ctx, teamAID)
		availTeamA, err := apiKeySvc.GetAvailableGroups(teamACtx, memberAUserID)
		require.NoError(t, err)
		require.Equal(t, []int64{publicGroupID, teamAGroupID}, groupIDsOf(availTeamA))
		require.True(t, apiKeySvc.canUserBindGroup(teamACtx, u, &groupA))
		require.True(t, apiKeySvc.canUserBindGroup(teamACtx, u, &groupPub))
	})

	t.Run("(c) personal key (team_id == nil) is rejected from binding Team T exclusive group", func(t *testing.T) {
		ctx := context.Background()
		u := users.users[memberAUserID]

		// Personal available groups excludes ALL team exclusive groups
		avail, err := apiKeySvc.GetAvailableGroups(ctx, memberAUserID)
		require.NoError(t, err)
		require.Equal(t, []int64{publicGroupID}, groupIDsOf(avail))

		// Personal bind check is strictly rejected even though user.AllowedGroups contains teamAGroupID
		require.False(t, apiKeySvc.canUserBindGroup(ctx, u, &groupA))
	})

	t.Run("(d) Team B key is rejected from binding Team A exclusive group", func(t *testing.T) {
		ctx := context.Background()
		u := users.users[memberABUserID] // Active member of BOTH Team A and Team B

		// Channel display shows BOTH Team A and Team B exclusive groups
		availCh, err := apiKeySvc.GetAvailableGroups(WithChannelDisplayAllTeams(ctx), memberABUserID)
		require.NoError(t, err)
		require.Equal(t, []int64{publicGroupID, teamAGroupID, teamBGroupID}, groupIDsOf(availCh))

		// Team B key context ONLY exposes Team B exclusive group (NOT Team A)
		teamBCtx := WithTeamKeyContext(ctx, teamBID)
		availTeamB, err := apiKeySvc.GetAvailableGroups(teamBCtx, memberABUserID)
		require.NoError(t, err)
		require.Equal(t, []int64{publicGroupID, teamBGroupID}, groupIDsOf(availTeamB))

		// Cross-team bind strictly forbidden
		require.False(t, apiKeySvc.canUserBindGroup(teamBCtx, u, &groupA))
		require.True(t, apiKeySvc.canUserBindGroup(teamBCtx, u, &groupB))
	})

	t.Run("(e) suspended or removed member immediately loses access", func(t *testing.T) {
		ctx := context.Background()
		u := users.users[memberAUserID]
		teamACtx := WithTeamKeyContext(ctx, teamAID)

		// Suspend memberA
		poolRepo.setMember(teamAID, memberAUserID, TeamMemberStatusSuspended)

		availCh, err := apiKeySvc.GetAvailableGroups(WithChannelDisplayAllTeams(ctx), memberAUserID)
		require.NoError(t, err)
		require.Equal(t, []int64{publicGroupID}, groupIDsOf(availCh))

		availTeamA, err := apiKeySvc.GetAvailableGroups(teamACtx, memberAUserID)
		require.NoError(t, err)
		require.Equal(t, []int64{publicGroupID}, groupIDsOf(availTeamA))
		require.False(t, apiKeySvc.canUserBindGroup(teamACtx, u, &groupA))

		// Remove memberA
		poolRepo.setMember(teamAID, memberAUserID, TeamMemberStatusRemoved)
		require.False(t, apiKeySvc.canUserBindGroup(teamACtx, u, &groupA))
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

	// Upsert validation
	_, err := svc.Upsert(context.Background(), &TeamExclusivePool{TeamID: 42, Status: "invalid"})
	require.Error(t, err)

	saved, err := svc.Upsert(context.Background(), &TeamExclusivePool{TeamID: 42, VM2APIPoolID: "pool-42"})
	require.NoError(t, err)
	require.Equal(t, TeamExclusivePoolStatusPending, saved.Status)
	require.Equal(t, "pool-42", saved.VM2APIPoolID)
}
