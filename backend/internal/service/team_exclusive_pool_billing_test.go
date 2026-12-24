package service

import (
	"context"
	"testing"
	"time"

	"github.com/Wei-Shaw/sub2api/internal/config"
	"github.com/stretchr/testify/require"
)

type stubTeamFreeUserRepo struct {
	UserRepository
	balance float64
}

func (r *stubTeamFreeUserRepo) GetByID(context.Context, int64) (*User, error) {
	return &User{ID: 10, Status: StatusActive, Balance: r.balance}, nil
}

type stubTeamFreeTeamRepo struct {
	TeamRuntimeRepository
	balance float64
}

func (r *stubTeamFreeTeamRepo) TeamBalance(context.Context, int64) (float64, error) {
	return r.balance, nil
}

type stubTeamFreeKeyRateLimitLoader struct {
	data *APIKeyRateLimitData
}

func (l *stubTeamFreeKeyRateLimitLoader) GetRateLimitData(context.Context, int64) (*APIKeyRateLimitData, error) {
	return l.data, nil
}

func TestAPIKeyIsTeamSelfOwnedFreeGroup(t *testing.T) {
	teamID := int64(5)
	ownFree := &Group{ID: 14, Status: StatusActive, IsExclusive: true, RateMultiplier: 0}
	ownPaid := &Group{ID: 15, Status: StatusActive, IsExclusive: true, RateMultiplier: 0.05}
	publicFree := &Group{ID: 99, Status: StatusActive, IsExclusive: false, RateMultiplier: 0}
	otherTeamFree := &Group{ID: 200, Status: StatusActive, IsExclusive: true, RateMultiplier: 0}

	teamKey := &APIKey{
		ID:                    1,
		UserID:                10,
		TeamID:                &teamID,
		TeamExclusiveGroupIDs: []int64{14, 15},
	}
	personalKey := &APIKey{
		ID:                    2,
		UserID:                10,
		TeamExclusiveGroupIDs: []int64{14},
	}

	require.True(t, teamKey.IsTeamExclusiveGroup(14))
	require.True(t, teamKey.IsTeamSelfOwnedFreeGroup(ownFree))
	require.False(t, teamKey.IsTeamSelfOwnedFreeGroup(ownPaid))
	require.False(t, teamKey.IsTeamSelfOwnedFreeGroup(publicFree))
	require.False(t, teamKey.IsTeamSelfOwnedFreeGroup(otherTeamFree))
	require.False(t, teamKey.IsTeamSelfOwnedFreeGroup(nil))
	require.False(t, personalKey.IsTeamExclusiveGroup(14))
	require.False(t, personalKey.IsTeamSelfOwnedFreeGroup(ownFree))
}

func TestTeamSkipBalanceCheckContext(t *testing.T) {
	require.False(t, IsTeamSkipBalanceCheck(context.Background()))
	ctx := WithTeamSkipBalanceCheck(context.Background())
	require.True(t, IsTeamSkipBalanceCheck(ctx))
}

func TestBillingCacheServiceCheckBillingEligibilityTeamSelfOwnedFree(t *testing.T) {
	teamID := int64(5)
	ownFree := &Group{ID: 14, Status: StatusActive, IsExclusive: true, RateMultiplier: 0}
	ownPaid := &Group{ID: 15, Status: StatusActive, IsExclusive: true, RateMultiplier: 0.05}
	publicGroup := &Group{ID: 20, Status: StatusActive, IsExclusive: false, RateMultiplier: 1.0}
	user := &User{ID: 10, Status: StatusActive, Team: &Team{ID: teamID, Balance: 0}}

	now := time.Now()
	svc := &BillingCacheService{
		cfg:                   &config.Config{RunMode: config.RunModeStandard},
		userRepo:              &stubTeamFreeUserRepo{balance: 0},
		teamRepo:              &stubTeamFreeTeamRepo{balance: 0},
		apiKeyRateLimitLoader: &stubTeamFreeKeyRateLimitLoader{data: &APIKeyRateLimitData{Usage5h: 10, Window5hStart: &now}},
	}

	t.Run("zero balance allowed on own 0x exclusive pool", func(t *testing.T) {
		key := &APIKey{ID: 1, UserID: 10, TeamID: &teamID, GroupID: &ownFree.ID, Group: ownFree, TeamExclusiveGroupIDs: []int64{ownFree.ID}}
		err := svc.CheckBillingEligibility(context.Background(), user, key, ownFree, nil, PlatformAnthropic)
		require.NoError(t, err)
	})

	t.Run("api key rate limit still enforced on own 0x exclusive pool", func(t *testing.T) {
		key := &APIKey{ID: 1, UserID: 10, TeamID: &teamID, GroupID: &ownFree.ID, Group: ownFree, TeamExclusiveGroupIDs: []int64{ownFree.ID}, RateLimit5h: 5}
		err := svc.CheckBillingEligibility(context.Background(), user, key, ownFree, nil, PlatformAnthropic)
		require.ErrorIs(t, err, ErrAPIKeyRateLimit5hExceeded)
	})

	t.Run("zero balance rejected on own paid exclusive pool", func(t *testing.T) {
		key := &APIKey{ID: 1, UserID: 10, TeamID: &teamID, GroupID: &ownPaid.ID, Group: ownPaid, TeamExclusiveGroupIDs: []int64{ownPaid.ID}}
		err := svc.CheckBillingEligibility(context.Background(), user, key, ownPaid, nil, PlatformOpenAI)
		require.ErrorIs(t, err, ErrInsufficientBalance)
	})

	t.Run("zero balance rejected on public pool", func(t *testing.T) {
		key := &APIKey{ID: 1, UserID: 10, TeamID: &teamID, GroupID: &publicGroup.ID, Group: publicGroup, TeamExclusiveGroupIDs: []int64{ownFree.ID}}
		err := svc.CheckBillingEligibility(context.Background(), user, key, publicGroup, nil, PlatformOpenAI)
		require.ErrorIs(t, err, ErrInsufficientBalance)
	})
}

func TestBuildUsageBillingCommandTeamExclusivePolicy2(t *testing.T) {
	teamID := int64(5)
	ownFree := &Group{ID: 14, Status: StatusActive, IsExclusive: true, RateMultiplier: 0}
	publicGroup := &Group{ID: 20, Status: StatusActive, IsExclusive: false, RateMultiplier: 1.0}
	user := &User{ID: 10}
	account := &Account{ID: 146, Type: AccountTypeAPIKey}
	updater := &stubAPIKeyQuotaUpdater{}

	t.Run("own 0x exclusive pool charges zero wallet and tracks reference total cost for quotas", func(t *testing.T) {
		key := &APIKey{
			ID:                    1,
			UserID:                10,
			TeamID:                &teamID,
			GroupID:               &ownFree.ID,
			Group:                 ownFree,
			TeamExclusiveGroupIDs: []int64{ownFree.ID},
			Quota:                 100,
			RateLimit5h:           50,
		}
		cmd := buildUsageBillingCommand("req-free-1", &UsageLog{Model: "gpt-5", InputTokens: 100, OutputTokens: 50}, &postUsageBillingParams{
			Cost:          &CostBreakdown{TotalCost: 1.25, ActualCost: 0},
			User:          user,
			APIKey:        key,
			Account:       account,
			APIKeyService: updater,
		})
		require.NotNil(t, cmd)
		require.Equal(t, 0.0, cmd.BalanceCost)
		require.Equal(t, 1.25, cmd.TotalCost)
		require.Equal(t, 1.25, cmd.TeamQuotaCost)
		require.Equal(t, 1.25, cmd.APIKeyQuotaCost)
		require.Equal(t, 1.25, cmd.APIKeyRateLimitCost)
	})

	t.Run("paid public pool keeps BalanceCost equal to ActualCost and zero TeamQuotaCost", func(t *testing.T) {
		key := &APIKey{
			ID:                    2,
			UserID:                10,
			TeamID:                &teamID,
			GroupID:               &publicGroup.ID,
			Group:                 publicGroup,
			TeamExclusiveGroupIDs: []int64{ownFree.ID},
			Quota:                 100,
			RateLimit5h:           50,
		}
		cmd := buildUsageBillingCommand("req-paid-1", &UsageLog{Model: "gpt-5", InputTokens: 100, OutputTokens: 50}, &postUsageBillingParams{
			Cost:          &CostBreakdown{TotalCost: 2.0, ActualCost: 2.0},
			User:          user,
			APIKey:        key,
			Account:       account,
			APIKeyService: updater,
		})
		require.NotNil(t, cmd)
		require.Equal(t, 2.0, cmd.BalanceCost)
		require.Equal(t, 2.0, cmd.TotalCost)
		require.Equal(t, 0.0, cmd.TeamQuotaCost)
		require.Equal(t, 2.0, cmd.APIKeyQuotaCost)
		require.Equal(t, 2.0, cmd.APIKeyRateLimitCost)
	})
}

type stubAPIKeyQuotaUpdater struct{}

func (*stubAPIKeyQuotaUpdater) UpdateQuotaUsed(context.Context, int64, float64) error     { return nil }
func (*stubAPIKeyQuotaUpdater) UpdateRateLimitUsage(context.Context, int64, float64) error { return nil }

func TestAdminServiceGroupRateMultiplierZeroAllowedNegativeRejected(t *testing.T) {
	repo := &groupRepoStubForAdmin{createID: 14}
	svc := &adminServiceImpl{groupRepo: repo}

	zero := 0.0
	neg := -0.1

	created, err := svc.CreateGroup(context.Background(), &CreateGroupInput{
		Name:           "team-free-pool",
		Platform:       PlatformOpenAI,
		RateMultiplier: zero,
		IsExclusive:    true,
	})
	require.NoError(t, err)
	require.NotNil(t, created)
	require.Equal(t, 0.0, created.RateMultiplier)
	repo.getByID = created

	_, err = svc.CreateGroup(context.Background(), &CreateGroupInput{
		Name:           "team-neg-pool",
		Platform:       PlatformOpenAI,
		RateMultiplier: neg,
		IsExclusive:    true,
	})
	require.EqualError(t, err, "rate_multiplier must be >= 0")

	paid := 0.05
	updated, err := svc.UpdateGroup(context.Background(), created.ID, &UpdateGroupInput{RateMultiplier: &paid})
	require.NoError(t, err)
	require.Equal(t, 0.05, updated.RateMultiplier)

	updated, err = svc.UpdateGroup(context.Background(), created.ID, &UpdateGroupInput{RateMultiplier: &zero})
	require.NoError(t, err)
	require.Equal(t, 0.0, updated.RateMultiplier)

	_, err = svc.UpdateGroup(context.Background(), created.ID, &UpdateGroupInput{RateMultiplier: &neg})
	require.EqualError(t, err, "rate_multiplier must be >= 0")
}
