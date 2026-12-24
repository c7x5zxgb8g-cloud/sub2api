package service

import (
	"context"
	"testing"

	"github.com/stretchr/testify/require"
)

type multiGroupRepoStub struct {
	GroupRepository
	groups map[int64]*Group
}

func (s multiGroupRepoStub) GetByIDLite(_ context.Context, id int64) (*Group, error) {
	if group := s.groups[id]; group != nil {
		return group, nil
	}
	return nil, ErrGroupNotFound
}

type multiGroupRateStub struct {
	UserGroupRateRepository
	rates  map[int64]float64
	denied map[int64][]string
}

func (s multiGroupRateStub) GetByUserAndGroup(_ context.Context, _, groupID int64) (*float64, error) {
	if rate, ok := s.rates[groupID]; ok {
		return &rate, nil
	}
	return nil, nil
}
func (s multiGroupRateStub) GetRPMOverrideByUserAndGroup(context.Context, int64, int64) (*int, error) {
	return nil, nil
}
func (s multiGroupRateStub) GetDeniedModelsByUserAndGroup(_ context.Context, _, groupID int64) ([]string, error) {
	return s.denied[groupID], nil
}

type multiGroupRouterStub map[int64]APIKeyGroupAvailability

func (s multiGroupRouterStub) ProbeAPIKeyGroup(_ context.Context, group *Group, _, _ string) (APIKeyGroupAvailability, error) {
	return s[group.ID], nil
}

func TestAPIKeyMultiGroupSelectionUsesActualGroupAndDoesNotMutateAuthSnapshot(t *testing.T) {
	primary := int64(1)
	groups := map[int64]*Group{
		1: {ID: 1, Status: StatusActive, RateMultiplier: 0.5},
		2: {ID: 2, Status: StatusActive, RateMultiplier: 0.8},
		3: {ID: 3, Status: StatusActive, RateMultiplier: 0.1},
	}
	key := &APIKey{ID: 11, UserID: 7, GroupID: &primary, GroupIDs: []int64{1, 2, 3}, Group: groups[1], User: &User{ID: 7, Balance: 10, UserGroupDeniedModels: []string{"original"}}}
	svc := &APIKeyService{groupRepo: multiGroupRepoStub{groups: groups}, userGroupRateRepo: multiGroupRateStub{rates: map[int64]float64{2: 0.2}}, groupRouter: multiGroupRouterStub{1: {Available: true}, 2: {Available: true}}}
	got, err := svc.SelectRequestGroup(context.Background(), key, []string{"gpt-5"}, "token", nil, nil, true)
	require.NoError(t, err)
	require.Equal(t, int64(2), *got.GroupID)
	require.Same(t, groups[2], got.Group)
	require.Equal(t, key.GroupIDs, got.GroupIDs)
	require.Equal(t, int64(1), *key.GroupID)
	require.Equal(t, []string{"original"}, key.User.UserGroupDeniedModels)
	require.NotSame(t, key.User, got.User)

	// A lower price cannot override user-specific model restrictions.
	svc.userGroupRateRepo = multiGroupRateStub{rates: map[int64]float64{2: 0.2}, denied: map[int64][]string{2: {"gpt-5"}}}
	got, err = svc.SelectRequestGroup(context.Background(), key, []string{"gpt-5"}, "token", nil, nil, true)
	require.NoError(t, err)
	require.Equal(t, int64(1), *got.GroupID)
}

func TestAPIKeyMultiGroupSelectionPrefersReadyCapacityAndRejectsRevokedGroups(t *testing.T) {
	primary := int64(1)
	groups := map[int64]*Group{1: {ID: 1, Status: StatusActive, RateMultiplier: 0.1}, 2: {ID: 2, Status: StatusActive, RateMultiplier: 0.3}, 3: {ID: 3, Status: StatusActive, RateMultiplier: 0, IsExclusive: true}}
	key := &APIKey{UserID: 7, GroupID: &primary, GroupIDs: []int64{1, 2, 3}, Group: groups[1], User: &User{ID: 7, Balance: 10}}
	svc := &APIKeyService{groupRepo: multiGroupRepoStub{groups: groups}, groupRouter: multiGroupRouterStub{1: {Available: true, Busy: true, Load: 1}, 2: {Available: true, Load: 0.1}, 3: {Available: true}}}
	got, err := svc.SelectRequestGroup(context.Background(), key, nil, "token", nil, nil, true)
	require.NoError(t, err)
	require.Equal(t, int64(2), *got.GroupID)

	_, err = svc.PinAPIKeyGroup(context.Background(), key, 3)
	require.ErrorIs(t, err, ErrGroupNotAllowed)
	svc.groupRouter = multiGroupRouterStub{}
	_, err = svc.SelectRequestGroup(context.Background(), key, nil, "token", nil, nil, true)
	require.Error(t, err)
}

func TestNormalizeAPIKeyGroupIDsCompatibilityAndValidation(t *testing.T) {
	id := int64(7)
	ids, err := normalizeAPIKeyGroupIDs(&id, nil)
	require.NoError(t, err)
	require.Equal(t, []int64{7}, ids)
	for _, invalid := range [][]int64{{7, 7}, {7, 0}, {8, 7}} {
		_, err := normalizeAPIKeyGroupIDs(&id, invalid)
		require.Error(t, err)
	}
	svc := &APIKeyService{}
	key := &APIKey{ID: 1, UserID: 7, GroupID: &id, GroupIDs: []int64{7, 8}, User: &User{ID: 7}}
	roundtrip := svc.snapshotToAPIKey("unused", svc.snapshotFromAPIKey(context.Background(), key))
	require.Equal(t, []int64{7, 8}, roundtrip.GroupIDs)
}

func setupTeamExclusiveRoutingFixture(t *testing.T) (*APIKeyService, *APIKey, map[int64]*Group) {
	t.Helper()
	const (
		teamID       = int64(42)
		userID       = int64(7)
		exclClaudeID = int64(14)
		exclCodexID  = int64(15)
		pubClaudeID  = int64(2)
		pubCompID    = int64(3)
	)
	groups := map[int64]*Group{
		exclClaudeID: {
			ID:             exclClaudeID,
			Name:           "Team Exclusive Claude",
			Platform:       PlatformAnthropic,
			Status:         StatusActive,
			RateMultiplier: 1.0,
			IsExclusive:    true,
			ModelAllowlist: GroupModelAllowlist{Enabled: true, Models: []string{"claude-sonnet-4"}},
		},
		exclCodexID: {
			ID:             exclCodexID,
			Name:           "Team Exclusive Codex",
			Platform:       PlatformOpenAI,
			Status:         StatusActive,
			RateMultiplier: 1.0,
			IsExclusive:    true,
			ModelAllowlist: GroupModelAllowlist{Enabled: true, Models: []string{"gpt-5-codex"}},
		},
		pubClaudeID: {
			ID:             pubClaudeID,
			Name:           "Public Cheap Claude",
			Platform:       PlatformAnthropic,
			Status:         StatusActive,
			RateMultiplier: 0.5,
			IsExclusive:    false,
		},
		pubCompID: {
			ID:             pubCompID,
			Name:           "Public Composite",
			Platform:       PlatformGemini,
			Status:         StatusActive,
			RateMultiplier: 0.5,
			IsExclusive:    false,
		},
	}

	poolRepo := newMemTeamExclusivePoolRepo()
	poolRepo.teamActive[teamID] = true
	poolRepo.setMember(teamID, userID, TeamMemberStatusActive)
	gClaude, gCodex := exclClaudeID, exclCodexID
	_, err := poolRepo.Upsert(context.Background(), &TeamExclusivePool{
		TeamID:           teamID,
		Platform:         TeamExclusivePoolPlatformAnthropic,
		ExclusiveGroupID: &gClaude,
		Status:           TeamExclusivePoolStatusActive,
	})
	require.NoError(t, err)
	_, err = poolRepo.Upsert(context.Background(), &TeamExclusivePool{
		TeamID:           teamID,
		Platform:         TeamExclusivePoolPlatformOpenAI,
		ExclusiveGroupID: &gCodex,
		Status:           TeamExclusivePoolStatusActive,
	})
	require.NoError(t, err)

	tid := teamID
	primary := exclClaudeID
	key := &APIKey{
		ID:       101,
		UserID:   userID,
		TeamID:   &tid,
		GroupID:  &primary,
		GroupIDs: []int64{exclClaudeID, pubClaudeID},
		Group:    groups[exclClaudeID],
		User:     &User{ID: userID, Status: StatusActive, Balance: 100},
	}
	svc := &APIKeyService{
		groupRepo:          multiGroupRepoStub{groups: groups},
		teamExclusivePools: NewTeamExclusivePoolService(poolRepo),
	}
	return svc, key, groups
}

func TestAPIKeyGroupTeamExclusivePriorityOverCheaperPublic(t *testing.T) {
	svc, key, _ := setupTeamExclusiveRoutingFixture(t)
	svc.groupRouter = multiGroupRouterStub{
		14: {Available: true, Busy: false, Load: 0.2},
		2:  {Available: true, Busy: false, Load: 0.1},
	}
	for i := 0; i < 20; i++ {
		got, err := svc.SelectRequestGroup(context.Background(), key, []string{"claude-sonnet-4"}, "token", nil, nil, true)
		require.NoError(t, err)
		require.Equal(t, int64(14), *got.GroupID, "iteration %d should prefer team exclusive pool over cheaper public pool", i)
	}

	// Same priority holds when all candidates are busy.
	svc.groupRouter = multiGroupRouterStub{
		14: {Available: true, Busy: true, Load: 0.9},
		2:  {Available: true, Busy: true, Load: 0.1},
	}
	got, err := svc.SelectRequestGroup(context.Background(), key, []string{"claude-sonnet-4"}, "token", nil, nil, true)
	require.NoError(t, err)
	require.Equal(t, int64(14), *got.GroupID)
}

func TestAPIKeyGroupTeamExclusiveFallbackWhenUnavailable(t *testing.T) {
	svc, key, _ := setupTeamExclusiveRoutingFixture(t)
	svc.groupRouter = multiGroupRouterStub{
		14: {Available: false},
		2:  {Available: true, Busy: false, Load: 0.1},
	}
	got, err := svc.SelectRequestGroup(context.Background(), key, []string{"claude-sonnet-4"}, "token", nil, nil, true)
	require.NoError(t, err)
	require.Equal(t, int64(2), *got.GroupID)
}

func TestAPIKeyGroupTeamExclusiveOverflowWhenBusy(t *testing.T) {
	svc, key, _ := setupTeamExclusiveRoutingFixture(t)
	svc.groupRouter = multiGroupRouterStub{
		14: {Available: true, Busy: true, Load: 0.9},
		2:  {Available: true, Busy: false, Load: 0.1},
	}
	got, err := svc.SelectRequestGroup(context.Background(), key, []string{"claude-sonnet-4"}, "token", nil, nil, true)
	require.NoError(t, err)
	require.Equal(t, int64(2), *got.GroupID)
}

func TestAPIKeyGroupSingleKeyCrossVendorRouting(t *testing.T) {
	svc, key, _ := setupTeamExclusiveRoutingFixture(t)
	key.GroupIDs = []int64{14, 15, 3}
	svc.groupRouter = multiGroupRouterStub{
		14: {Available: true, Busy: false, Load: 0.2},
		15: {Available: true, Busy: false, Load: 0.2},
		3:  {Available: true, Busy: false, Load: 0.1},
	}

	gotClaude, err := svc.SelectRequestGroup(context.Background(), key, []string{"claude-sonnet-4"}, "token", nil, nil, true)
	require.NoError(t, err)
	require.Equal(t, int64(14), *gotClaude.GroupID)

	gotCodex, err := svc.SelectRequestGroup(context.Background(), key, []string{"gpt-5-codex"}, "token", nil, nil, true)
	require.NoError(t, err)
	require.Equal(t, int64(15), *gotCodex.GroupID)

	gotGemini, err := svc.SelectRequestGroup(context.Background(), key, []string{"gemini-2.5-pro"}, "token", nil, nil, true)
	require.NoError(t, err)
	require.Equal(t, int64(3), *gotGemini.GroupID)
}

func TestAPIKeyGroupPersonalKeyUnchanged(t *testing.T) {
	primary := int64(1)
	groups := map[int64]*Group{
		1: {ID: 1, Status: StatusActive, RateMultiplier: 1.0, IsExclusive: false},
		2: {ID: 2, Status: StatusActive, RateMultiplier: 0.5, IsExclusive: false},
		3: {ID: 3, Status: StatusActive, RateMultiplier: 0.5, IsExclusive: false},
		4: {ID: 4, Status: StatusActive, RateMultiplier: 0.1, IsExclusive: true},
	}
	key := &APIKey{
		ID:       202,
		UserID:   7,
		TeamID:   nil,
		GroupID:  &primary,
		GroupIDs: []int64{1, 2, 3, 4},
		Group:    groups[1],
		User:     &User{ID: 7, Status: StatusActive, Balance: 100},
	}
	poolRepo := newMemTeamExclusivePoolRepo()
	poolRepo.teamActive[42] = true
	g4 := int64(4)
	_, err := poolRepo.Upsert(context.Background(), &TeamExclusivePool{
		TeamID:           42,
		Platform:         TeamExclusivePoolPlatformAnthropic,
		ExclusiveGroupID: &g4,
		Status:           TeamExclusivePoolStatusActive,
	})
	require.NoError(t, err)

	svc := &APIKeyService{
		groupRepo:          multiGroupRepoStub{groups: groups},
		teamExclusivePools: NewTeamExclusivePoolService(poolRepo),
		groupRouter: multiGroupRouterStub{
			1: {Available: true, Busy: false, Load: 0.1},
			2: {Available: true, Busy: false, Load: 0.8},
			3: {Available: true, Busy: false, Load: 0.2},
			4: {Available: true, Busy: false, Load: 0.01},
		},
	}
	// Personal key ignores team exclusive pool (blocked by canUserBindGroup)
	// and routes public pools purely by (!Busy, rate, Load).
	for i := 0; i < 20; i++ {
		got, err := svc.SelectRequestGroup(context.Background(), key, []string{"claude-sonnet-4"}, "token", nil, nil, true)
		require.NoError(t, err)
		require.Equal(t, int64(3), *got.GroupID)
	}

	// When cheaper pools are busy, personal key picks the idle higher-rate pool.
	svc.groupRouter = multiGroupRouterStub{
		1: {Available: true, Busy: false, Load: 0.5},
		2: {Available: true, Busy: true, Load: 0.1},
		3: {Available: true, Busy: true, Load: 0.1},
		4: {Available: true, Busy: false, Load: 0.01},
	}
	got, err := svc.SelectRequestGroup(context.Background(), key, []string{"claude-sonnet-4"}, "token", nil, nil, true)
	require.NoError(t, err)
	require.Equal(t, int64(1), *got.GroupID)
}
