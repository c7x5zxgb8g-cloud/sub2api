package repository

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"strings"
	"time"

	infraerrors "github.com/Wei-Shaw/sub2api/internal/pkg/errors"
	"github.com/Wei-Shaw/sub2api/internal/service"
	"github.com/google/uuid"
	"github.com/lib/pq"
	"github.com/shopspring/decimal"
)

type teamExclusivePoolRepository struct {
	db *sql.DB
}

// NewTeamExclusivePoolRepository creates a pure database/sql repository for team_exclusive_pools.
func NewTeamExclusivePoolRepository(db *sql.DB) service.TeamExclusivePoolRepository {
	return &teamExclusivePoolRepository{db: db}
}

func scanTeamExclusivePool(row interface{ Scan(dest ...any) error }) (*service.TeamExclusivePool, error) {
	var rec service.TeamExclusivePool
	var groupID, channelID, accountID sql.NullInt64
	if err := row.Scan(
		&rec.TeamID,
		&rec.Platform,
		&groupID,
		&channelID,
		&accountID,
		&rec.VM2APIOwnerID,
		&rec.VM2APIPoolID,
		&rec.VM2APIAPIKeyID,
		&rec.Status,
		&rec.LastError,
		&rec.CreatedAt,
		&rec.UpdatedAt,
	); err != nil {
		return nil, err
	}
	if groupID.Valid {
		v := groupID.Int64
		rec.ExclusiveGroupID = &v
	}
	if channelID.Valid {
		v := channelID.Int64
		rec.ChannelID = &v
	}
	if accountID.Valid {
		v := accountID.Int64
		rec.AccountID = &v
	}
	return &rec, nil
}

func (r *teamExclusivePoolRepository) ListByTeamID(ctx context.Context, teamID int64) ([]service.TeamExclusivePool, error) {
	if r == nil || r.db == nil || teamID <= 0 {
		return []service.TeamExclusivePool{}, nil
	}
	rows, err := r.db.QueryContext(ctx,
		`SELECT team_id, platform, exclusive_group_id, channel_id, account_id,
		        vm2api_owner_id, vm2api_pool_id, vm2api_api_key_id,
		        status, last_error, created_at, updated_at
		   FROM team_exclusive_pools
		  WHERE team_id = $1
		  ORDER BY CASE platform
		           WHEN 'anthropic' THEN 1
		           WHEN 'openai' THEN 2
		           WHEN 'gemini' THEN 3
		           ELSE 9
		           END, platform ASC`,
		teamID,
	)
	if err != nil {
		return nil, err
	}
	defer func() { _ = rows.Close() }()

	out := make([]service.TeamExclusivePool, 0)
	for rows.Next() {
		rec, err := scanTeamExclusivePool(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, *rec)
	}
	return out, rows.Err()
}

func (r *teamExclusivePoolRepository) GetByTeamIDAndPlatform(ctx context.Context, teamID int64, platform string) (*service.TeamExclusivePool, error) {
	if r == nil || r.db == nil || teamID <= 0 {
		return nil, service.ErrTeamExclusivePoolNotFound
	}
	row := r.db.QueryRowContext(ctx,
		`SELECT team_id, platform, exclusive_group_id, channel_id, account_id,
		        vm2api_owner_id, vm2api_pool_id, vm2api_api_key_id,
		        status, last_error, created_at, updated_at
		   FROM team_exclusive_pools
		  WHERE team_id = $1 AND platform = $2`,
		teamID, platform,
	)
	rec, err := scanTeamExclusivePool(row)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, service.ErrTeamExclusivePoolNotFound
	}
	if err != nil {
		return nil, err
	}
	return rec, nil
}

func (r *teamExclusivePoolRepository) Upsert(ctx context.Context, pool *service.TeamExclusivePool) (*service.TeamExclusivePool, error) {
	if r == nil || r.db == nil {
		return nil, service.ErrServiceUnavailable
	}
	var groupID, channelID, accountID sql.NullInt64
	if pool.ExclusiveGroupID != nil && *pool.ExclusiveGroupID > 0 {
		groupID = sql.NullInt64{Int64: *pool.ExclusiveGroupID, Valid: true}
	}
	if pool.ChannelID != nil && *pool.ChannelID > 0 {
		channelID = sql.NullInt64{Int64: *pool.ChannelID, Valid: true}
	}
	if pool.AccountID != nil && *pool.AccountID > 0 {
		accountID = sql.NullInt64{Int64: *pool.AccountID, Valid: true}
	}
	row := r.db.QueryRowContext(ctx,
		`INSERT INTO team_exclusive_pools (
		     team_id, platform, exclusive_group_id, channel_id, account_id,
		     vm2api_owner_id, vm2api_pool_id, vm2api_api_key_id,
		     status, last_error, created_at, updated_at
		 )
		 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, NOW(), NOW())
		 ON CONFLICT (team_id, platform) DO UPDATE SET
		     exclusive_group_id = EXCLUDED.exclusive_group_id,
		     channel_id = EXCLUDED.channel_id,
		     account_id = EXCLUDED.account_id,
		     vm2api_owner_id = EXCLUDED.vm2api_owner_id,
		     vm2api_pool_id = EXCLUDED.vm2api_pool_id,
		     vm2api_api_key_id = EXCLUDED.vm2api_api_key_id,
		     status = EXCLUDED.status,
		     last_error = EXCLUDED.last_error,
		     updated_at = NOW()
		 RETURNING team_id, platform, exclusive_group_id, channel_id, account_id,
		           vm2api_owner_id, vm2api_pool_id, vm2api_api_key_id,
		           status, last_error, created_at, updated_at`,
		pool.TeamID,
		pool.Platform,
		groupID,
		channelID,
		accountID,
		pool.VM2APIOwnerID,
		pool.VM2APIPoolID,
		pool.VM2APIAPIKeyID,
		pool.Status,
		pool.LastError,
	)
	return scanTeamExclusivePool(row)
}

func (r *teamExclusivePoolRepository) GetActiveGroupIDsForUser(ctx context.Context, userID int64) ([]int64, error) {
	if r == nil || r.db == nil || userID <= 0 {
		return nil, nil
	}
	rows, err := r.db.QueryContext(ctx,
		`SELECT p.exclusive_group_id
		   FROM team_exclusive_pools p
		   JOIN teams t ON t.id = p.team_id
		   JOIN team_members tm ON tm.team_id = p.team_id
		  WHERE tm.user_id = $1
		    AND tm.status = 'active'
		    AND tm.deleted_at IS NULL
		    AND t.status = 'active'
		    AND t.deleted_at IS NULL
		    AND p.exclusive_group_id IS NOT NULL`,
		userID,
	)
	if err != nil {
		return nil, err
	}
	defer func() { _ = rows.Close() }()

	var out []int64
	for rows.Next() {
		var gid int64
		if err := rows.Scan(&gid); err != nil {
			return nil, err
		}
		out = append(out, gid)
	}
	return out, rows.Err()
}

func (r *teamExclusivePoolRepository) GetAllTeamExclusiveGroupIDs(ctx context.Context) (map[int64]int64, error) {
	if r == nil || r.db == nil {
		return map[int64]int64{}, nil
	}
	rows, err := r.db.QueryContext(ctx,
		`SELECT exclusive_group_id, team_id
		   FROM team_exclusive_pools
		  WHERE exclusive_group_id IS NOT NULL`,
	)
	if err != nil {
		return nil, err
	}
	defer func() { _ = rows.Close() }()

	out := make(map[int64]int64)
	for rows.Next() {
		var gid, tid int64
		if err := rows.Scan(&gid, &tid); err != nil {
			return nil, err
		}
		out[gid] = tid
	}
	return out, rows.Err()
}

func (r *teamExclusivePoolRepository) GetTeamIDByGroupID(ctx context.Context, groupID int64) (int64, bool, error) {
	if r == nil || r.db == nil || groupID <= 0 {
		return 0, false, nil
	}
	var teamID int64
	err := r.db.QueryRowContext(ctx,
		`SELECT team_id
		   FROM team_exclusive_pools
		  WHERE exclusive_group_id = $1`,
		groupID,
	).Scan(&teamID)
	if errors.Is(err, sql.ErrNoRows) {
		return 0, false, nil
	}
	if err != nil {
		return 0, false, err
	}
	return teamID, true, nil
}

func (r *teamExclusivePoolRepository) GetGroupIDsByTeamID(ctx context.Context, teamID int64) ([]int64, error) {
	if r == nil || r.db == nil || teamID <= 0 {
		return nil, nil
	}
	rows, err := r.db.QueryContext(ctx,
		`SELECT exclusive_group_id
		   FROM team_exclusive_pools
		  WHERE team_id = $1
		    AND exclusive_group_id IS NOT NULL
		  ORDER BY exclusive_group_id ASC`,
		teamID,
	)
	if err != nil {
		return nil, err
	}
	defer func() { _ = rows.Close() }()

	var out []int64
	for rows.Next() {
		var gid int64
		if err := rows.Scan(&gid); err != nil {
			return nil, err
		}
		out = append(out, gid)
	}
	return out, rows.Err()
}

func (r *teamExclusivePoolRepository) IsActiveTeamMember(ctx context.Context, teamID, userID int64) (bool, error) {
	if r == nil || r.db == nil || teamID <= 0 || userID <= 0 {
		return false, nil
	}
	var exists bool
	err := r.db.QueryRowContext(ctx,
		`SELECT EXISTS(
		     SELECT 1
		       FROM team_members tm
		       JOIN teams t ON t.id = tm.team_id
		      WHERE tm.team_id = $1
		        AND tm.user_id = $2
		        AND tm.status = 'active'
		        AND tm.deleted_at IS NULL
		        AND t.status = 'active'
		        AND t.deleted_at IS NULL
		 )`,
		teamID, userID,
	).Scan(&exists)
	if err != nil {
		return false, err
	}
	return exists, nil
}

func isPGUniqueViolation(err error) bool {
	var pqErr *pq.Error
	if errors.As(err, &pqErr) && pqErr.Code == "23505" {
		return true
	}
	msg := strings.ToLower(err.Error())
	return strings.Contains(msg, "duplicate key") || strings.Contains(msg, "unique constraint")
}

func truncateNameMaxRunes(s string, max int) string {
	runes := []rune(s)
	if len(runes) <= max {
		return s
	}
	return string(runes[:max])
}

func composeNameWithSuffix(base, suffix string) string {
	maxBase := 100 - len([]rune(suffix))
	if maxBase < 1 {
		return truncateNameMaxRunes(suffix, 100)
	}
	return truncateNameMaxRunes(base, maxBase) + suffix
}

func fallbackTeamExclusiveName(name string, teamID int64) string {
	return composeNameWithSuffix(name, fmt.Sprintf(" (#%d)", teamID))
}

func teamExclusiveGroupName(baseName, platform string) string {
	label := service.TeamExclusivePoolPlatformLabel(platform)
	if label == "" {
		return truncateNameMaxRunes(baseName, 100)
	}
	return composeNameWithSuffix(baseName, " · "+label)
}

func fallbackTeamExclusiveGroupName(baseName string, teamID int64, platform string) string {
	label := service.TeamExclusivePoolPlatformLabel(platform)
	if label == "" {
		return fallbackTeamExclusiveName(baseName, teamID)
	}
	return composeNameWithSuffix(baseName, fmt.Sprintf(" (#%d) · %s", teamID, label))
}

func (r *teamExclusivePoolRepository) SyncTeamExclusiveNames(ctx context.Context, teamID int64, newName string) error {
	if r == nil || r.db == nil || teamID <= 0 {
		return nil
	}
	baseName := truncateNameMaxRunes(strings.TrimSpace(newName), 100)
	if baseName == "" {
		return nil
	}
	pools, err := r.ListByTeamID(ctx, teamID)
	if err != nil {
		return err
	}
	if len(pools) == 0 {
		return nil
	}

	channelFallback := fallbackTeamExclusiveName(baseName, teamID)
	updatedChannels := make(map[int64]struct{})

	for _, pool := range pools {
		if pool.ChannelID != nil && *pool.ChannelID > 0 {
			chID := *pool.ChannelID
			if _, done := updatedChannels[chID]; !done {
				if _, err := r.db.ExecContext(ctx,
					`UPDATE channels SET name = $1, updated_at = NOW() WHERE id = $2`,
					baseName, chID,
				); err != nil {
					if isPGUniqueViolation(err) {
						if _, err2 := r.db.ExecContext(ctx,
							`UPDATE channels SET name = $1, updated_at = NOW() WHERE id = $2`,
							channelFallback, chID,
						); err2 != nil {
							return err2
						}
					} else {
						return err
					}
				}
				updatedChannels[chID] = struct{}{}
			}
		}

		if pool.ExclusiveGroupID != nil && *pool.ExclusiveGroupID > 0 {
			groupName := teamExclusiveGroupName(baseName, pool.Platform)
			groupFallback := fallbackTeamExclusiveGroupName(baseName, teamID, pool.Platform)
			if _, err := r.db.ExecContext(ctx,
				`UPDATE groups SET name = $1, updated_at = NOW() WHERE id = $2 AND deleted_at IS NULL`,
				groupName, *pool.ExclusiveGroupID,
			); err != nil {
				if isPGUniqueViolation(err) {
					if _, err2 := r.db.ExecContext(ctx,
						`UPDATE groups SET name = $1, updated_at = NOW() WHERE id = $2 AND deleted_at IS NULL`,
						groupFallback, *pool.ExclusiveGroupID,
					); err2 != nil {
						return err2
					}
				} else {
					return err
				}
			}
		}
	}
	return nil
}

func (r *teamExclusivePoolRepository) GetTeamCRAGQuota(ctx context.Context, teamID int64) (*service.TeamCRAGQuota, error) {
	if r == nil || r.db == nil || teamID <= 0 {
		return nil, infraerrors.NotFound("TEAM_NOT_FOUND", "team not found")
	}
	var q service.TeamCRAGQuota
	err := r.db.QueryRowContext(ctx,
		`SELECT id, allow_crag, max_crag_slots, updated_at
		   FROM teams
		  WHERE id = $1 AND deleted_at IS NULL`,
		teamID,
	).Scan(&q.TeamID, &q.AllowCRAG, &q.MaxCRAGSlots, &q.UpdatedAt)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, infraerrors.NotFound("TEAM_NOT_FOUND", "team not found")
	}
	if err != nil {
		return nil, err
	}
	return &q, nil
}

func (r *teamExclusivePoolRepository) UpdateTeamCRAGQuota(ctx context.Context, teamID int64, allowCRAG bool, maxCRAGSlots int) (*service.TeamCRAGQuota, error) {
	if r == nil || r.db == nil {
		return nil, service.ErrServiceUnavailable
	}
	var q service.TeamCRAGQuota
	err := r.db.QueryRowContext(ctx,
		`UPDATE teams
		    SET allow_crag = $2,
		        max_crag_slots = $3,
		        updated_at = NOW()
		  WHERE id = $1 AND deleted_at IS NULL
		  RETURNING id, allow_crag, max_crag_slots, updated_at`,
		teamID, allowCRAG, maxCRAGSlots,
	).Scan(&q.TeamID, &q.AllowCRAG, &q.MaxCRAGSlots, &q.UpdatedAt)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, infraerrors.NotFound("TEAM_NOT_FOUND", "team not found")
	}
	if err != nil {
		return nil, err
	}
	return &q, nil
}

func (r *teamExclusivePoolRepository) ListTeamsWithExclusivePools(ctx context.Context) ([]service.AdminTeamExclusivePoolOverview, error) {
	if r == nil || r.db == nil {
		return []service.AdminTeamExclusivePoolOverview{}, nil
	}
	rows, err := r.db.QueryContext(ctx,
		`SELECT t.id, t.name, t.status, t.allow_crag, t.max_crag_slots, t.balance, t.frozen_balance, t.created_at, t.updated_at,
		        COALESCE((SELECT u.email
		                    FROM team_members tm
		                    JOIN users u ON u.id = tm.user_id
		                   WHERE tm.team_id = t.id
		                     AND tm.role = 'owner'
		                     AND tm.deleted_at IS NULL
		                   ORDER BY tm.id ASC
		                   LIMIT 1), '') AS owner_email
		   FROM teams t
		  WHERE t.deleted_at IS NULL
		  ORDER BY t.id DESC`,
	)
	if err != nil {
		return nil, err
	}
	defer func() { _ = rows.Close() }()

	items := make([]service.AdminTeamExclusivePoolOverview, 0)
	idxByTeam := make(map[int64]int)
	for rows.Next() {
		var item service.AdminTeamExclusivePoolOverview
		if err := rows.Scan(
			&item.TeamID,
			&item.TeamName,
			&item.TeamStatus,
			&item.AllowCRAG,
			&item.MaxCRAGSlots,
			&item.Balance,
			&item.FrozenBalance,
			&item.CreatedAt,
			&item.UpdatedAt,
			&item.OwnerEmail,
		); err != nil {
			return nil, err
		}
		item.Pools = []service.TeamExclusivePool{}
		idxByTeam[item.TeamID] = len(items)
		items = append(items, item)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	if len(items) == 0 {
		return items, nil
	}

	pRows, err := r.db.QueryContext(ctx,
		`SELECT team_id, platform, exclusive_group_id, channel_id, account_id,
		        vm2api_owner_id, vm2api_pool_id, vm2api_api_key_id,
		        status, last_error, created_at, updated_at
		   FROM team_exclusive_pools
		  ORDER BY team_id ASC,
		           CASE platform
		           WHEN 'anthropic' THEN 1
		           WHEN 'openai' THEN 2
		           WHEN 'gemini' THEN 3
		           ELSE 9
		           END, platform ASC`,
	)
	if err != nil {
		return nil, err
	}
	defer func() { _ = pRows.Close() }()

	for pRows.Next() {
		rec, err := scanTeamExclusivePool(pRows)
		if err != nil {
			return nil, err
		}
		idx, ok := idxByTeam[rec.TeamID]
		if !ok {
			continue
		}
		if items[idx].ChannelID == nil && rec.ChannelID != nil && *rec.ChannelID > 0 {
			v := *rec.ChannelID
			items[idx].ChannelID = &v
		}
		items[idx].Pools = append(items[idx].Pools, *rec)
	}
	if err := pRows.Err(); err != nil {
		return nil, err
	}
	return items, nil
}

func (r *teamExclusivePoolRepository) AdjustTeamBalance(ctx context.Context, teamID, actorUserID int64, operation string, amount float64, note string) (*service.AdminTeamBalanceAdjustResult, error) {
	if r == nil || r.db == nil {
		return nil, service.ErrServiceUnavailable
	}
	tx, err := r.db.BeginTx(ctx, nil)
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback() }()

	var status, balanceRaw string
	var ownerUserID int64
	var updatedAt time.Time
	err = tx.QueryRowContext(ctx,
		`SELECT status, balance::text, owner_user_id, updated_at
		   FROM teams
		  WHERE id = $1 AND deleted_at IS NULL
		  FOR UPDATE`,
		teamID,
	).Scan(&status, &balanceRaw, &ownerUserID, &updatedAt)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, infraerrors.NotFound("TEAM_NOT_FOUND", "team not found")
	}
	if err != nil {
		return nil, err
	}
	if status == "dissolved" {
		return nil, infraerrors.BadRequest("TEAM_DISSOLVED", "已解散的团队不支持调整余额")
	}

	beforeDec, err := decimal.NewFromString(strings.TrimSpace(balanceRaw))
	if err != nil {
		return nil, fmt.Errorf("parse team balance %q: %w", balanceRaw, err)
	}
	beforeDec = beforeDec.Round(8)
	amtDec := decimal.NewFromFloat(amount).Round(8)

	var deltaDec, afterDec decimal.Decimal
	switch operation {
	case "add":
		deltaDec = amtDec
		afterDec = beforeDec.Add(amtDec)
	case "subtract":
		deltaDec = amtDec.Neg()
		afterDec = beforeDec.Sub(amtDec)
	case "set":
		afterDec = amtDec
		deltaDec = afterDec.Sub(beforeDec)
	default:
		return nil, infraerrors.BadRequest("INVALID_OPERATION", "operation must be add, subtract, or set")
	}
	if afterDec.IsNegative() {
		return nil, infraerrors.BadRequest("TEAM_INSUFFICIENT_BALANCE", "扣减后团队余额不能小于 0")
	}

	beforeF, _ := beforeDec.Float64()
	afterF, _ := afterDec.Float64()
	deltaF, _ := deltaDec.Float64()
	if deltaDec.IsZero() {
		if err := tx.Commit(); err != nil {
			return nil, err
		}
		return &service.AdminTeamBalanceAdjustResult{
			TeamID:        teamID,
			Operation:     operation,
			Delta:         0,
			BalanceBefore: beforeF,
			BalanceAfter:  afterF,
			Note:          note,
			Adjusted:      false,
			UpdatedAt:     updatedAt,
		}, nil
	}

	resolvedActorID := actorUserID
	if resolvedActorID <= 0 {
		var adminID int64
		err := tx.QueryRowContext(ctx,
			`SELECT id FROM users WHERE role = 'admin' AND deleted_at IS NULL ORDER BY id ASC LIMIT 1`,
		).Scan(&adminID)
		if err == nil && adminID > 0 {
			resolvedActorID = adminID
		} else {
			resolvedActorID = ownerUserID
		}
	}

	if err := tx.QueryRowContext(ctx,
		`UPDATE teams
		    SET balance = $2,
		        updated_at = NOW()
		  WHERE id = $1
		  RETURNING updated_at`,
		teamID, afterDec.StringFixed(8),
	).Scan(&updatedAt); err != nil {
		return nil, err
	}

	refID := "admin_adj_" + uuid.NewString()
	var ledgerID int64
	if err := tx.QueryRowContext(ctx,
		`INSERT INTO team_wallet_ledger (
			team_id, actor_user_id, action, amount, team_balance_after, user_balance_after, ref_id, note
		) VALUES ($1, $2, $3, $4, $5, NULL, $6, $7)
		RETURNING id`,
		teamID, resolvedActorID, service.TeamWalletActionAdminAdjust,
		deltaDec.StringFixed(8), afterDec.StringFixed(8), refID, note,
	).Scan(&ledgerID); err != nil {
		return nil, err
	}

	if err := tx.Commit(); err != nil {
		return nil, err
	}
	return &service.AdminTeamBalanceAdjustResult{
		TeamID:        teamID,
		Operation:     operation,
		Delta:         deltaF,
		BalanceBefore: beforeF,
		BalanceAfter:  afterF,
		LedgerID:      &ledgerID,
		RefID:         refID,
		Note:          note,
		Adjusted:      true,
		UpdatedAt:     updatedAt,
	}, nil
}

func (r *teamExclusivePoolRepository) ListProxyOwners(ctx context.Context) ([]service.TeamExclusiveProxyOwner, error) {
	if r == nil || r.db == nil {
		return []service.TeamExclusiveProxyOwner{}, nil
	}
	rows, err := r.db.QueryContext(ctx,
		`SELECT proxy_id, team_id, vm2api_owner_id, created_at, updated_at
		   FROM team_exclusive_proxy_owners
		  ORDER BY created_at ASC, proxy_id ASC`,
	)
	if err != nil {
		return nil, err
	}
	defer func() { _ = rows.Close() }()

	items := make([]service.TeamExclusiveProxyOwner, 0)
	for rows.Next() {
		var item service.TeamExclusiveProxyOwner
		if err := rows.Scan(&item.ProxyID, &item.TeamID, &item.VM2APIOwnerID, &item.CreatedAt, &item.UpdatedAt); err != nil {
			return nil, err
		}
		items = append(items, item)
	}
	return items, rows.Err()
}

func (r *teamExclusivePoolRepository) ClaimProxyOwner(ctx context.Context, teamID int64, proxyID, vm2apiOwnerID string, force bool) (*service.TeamExclusiveProxyOwner, error) {
	if r == nil || r.db == nil {
		return nil, service.ErrServiceUnavailable
	}
	var exists bool
	if err := r.db.QueryRowContext(ctx,
		`SELECT EXISTS(SELECT 1 FROM teams WHERE id = $1 AND deleted_at IS NULL)`,
		teamID,
	).Scan(&exists); err != nil {
		return nil, err
	}
	if !exists {
		return nil, infraerrors.NotFound("TEAM_NOT_FOUND", "team not found")
	}

	var rec service.TeamExclusiveProxyOwner
	if force {
		err := r.db.QueryRowContext(ctx,
			`INSERT INTO team_exclusive_proxy_owners (proxy_id, team_id, vm2api_owner_id, created_at, updated_at)
			 VALUES ($1, $2, $3, NOW(), NOW())
			 ON CONFLICT (proxy_id) DO UPDATE SET
			     team_id = EXCLUDED.team_id,
			     vm2api_owner_id = CASE
			         WHEN EXCLUDED.vm2api_owner_id <> '' THEN EXCLUDED.vm2api_owner_id
			         ELSE team_exclusive_proxy_owners.vm2api_owner_id
			     END,
			     updated_at = NOW()
			 RETURNING proxy_id, team_id, vm2api_owner_id, created_at, updated_at`,
			proxyID, teamID, vm2apiOwnerID,
		).Scan(&rec.ProxyID, &rec.TeamID, &rec.VM2APIOwnerID, &rec.CreatedAt, &rec.UpdatedAt)
		if err != nil {
			return nil, err
		}
		return &rec, nil
	}

	err := r.db.QueryRowContext(ctx,
		`INSERT INTO team_exclusive_proxy_owners (proxy_id, team_id, vm2api_owner_id, created_at, updated_at)
		 VALUES ($1, $2, $3, NOW(), NOW())
		 ON CONFLICT (proxy_id) DO NOTHING
		 RETURNING proxy_id, team_id, vm2api_owner_id, created_at, updated_at`,
		proxyID, teamID, vm2apiOwnerID,
	).Scan(&rec.ProxyID, &rec.TeamID, &rec.VM2APIOwnerID, &rec.CreatedAt, &rec.UpdatedAt)
	if err == nil {
		return &rec, nil
	}
	if !errors.Is(err, sql.ErrNoRows) {
		return nil, err
	}

	if err := r.db.QueryRowContext(ctx,
		`SELECT proxy_id, team_id, vm2api_owner_id, created_at, updated_at
		   FROM team_exclusive_proxy_owners
		  WHERE proxy_id = $1`,
		proxyID,
	).Scan(&rec.ProxyID, &rec.TeamID, &rec.VM2APIOwnerID, &rec.CreatedAt, &rec.UpdatedAt); err != nil {
		return nil, err
	}
	if rec.TeamID != teamID {
		return nil, service.ErrTeamProxyAlreadyOwned
	}
	if vm2apiOwnerID != "" && rec.VM2APIOwnerID == "" {
		if err := r.db.QueryRowContext(ctx,
			`UPDATE team_exclusive_proxy_owners
			    SET vm2api_owner_id = $2, updated_at = NOW()
			  WHERE proxy_id = $1 AND team_id = $3
			  RETURNING proxy_id, team_id, vm2api_owner_id, created_at, updated_at`,
			proxyID, vm2apiOwnerID, teamID,
		).Scan(&rec.ProxyID, &rec.TeamID, &rec.VM2APIOwnerID, &rec.CreatedAt, &rec.UpdatedAt); err != nil {
			return nil, err
		}
	}
	return &rec, nil
}

func (r *teamExclusivePoolRepository) ReleaseProxyOwner(ctx context.Context, teamID int64, proxyID string) error {
	if r == nil || r.db == nil {
		return service.ErrServiceUnavailable
	}
	var existingTeamID int64
	err := r.db.QueryRowContext(ctx,
		`SELECT team_id FROM team_exclusive_proxy_owners WHERE proxy_id = $1`,
		proxyID,
	).Scan(&existingTeamID)
	if errors.Is(err, sql.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	if existingTeamID != teamID {
		return service.ErrTeamProxyAlreadyOwned
	}
	_, err = r.db.ExecContext(ctx,
		`DELETE FROM team_exclusive_proxy_owners WHERE proxy_id = $1 AND team_id = $2`,
		proxyID, teamID,
	)
	return err
}

func (r *teamExclusivePoolRepository) ListPendingSlots(ctx context.Context, teamID int64) ([]service.TeamPendingSlot, error) {
	if r == nil || r.db == nil {
		return []service.TeamPendingSlot{}, nil
	}
	var (
		rows *sql.Rows
		err  error
	)
	if teamID > 0 {
		rows, err = r.db.QueryContext(ctx,
			`SELECT id, team_id, platform, name, vm2api_owner_id, created_at, updated_at
			   FROM team_pending_slots
			  WHERE team_id = $1
			  ORDER BY created_at ASC, id ASC`,
			teamID,
		)
	} else {
		rows, err = r.db.QueryContext(ctx,
			`SELECT id, team_id, platform, name, vm2api_owner_id, created_at, updated_at
			   FROM team_pending_slots
			  ORDER BY created_at ASC, id ASC`,
		)
	}
	if err != nil {
		return nil, err
	}
	defer func() { _ = rows.Close() }()

	items := make([]service.TeamPendingSlot, 0)
	for rows.Next() {
		var item service.TeamPendingSlot
		if err := rows.Scan(
			&item.ID,
			&item.TeamID,
			&item.Platform,
			&item.Name,
			&item.VM2APIOwnerID,
			&item.CreatedAt,
			&item.UpdatedAt,
		); err != nil {
			return nil, err
		}
		items = append(items, item)
	}
	return items, rows.Err()
}

func (r *teamExclusivePoolRepository) CreatePendingSlot(ctx context.Context, slot *service.TeamPendingSlot) (*service.TeamPendingSlot, error) {
	if r == nil || r.db == nil {
		return nil, service.ErrServiceUnavailable
	}
	var exists bool
	if err := r.db.QueryRowContext(ctx,
		`SELECT EXISTS(SELECT 1 FROM teams WHERE id = $1 AND deleted_at IS NULL)`,
		slot.TeamID,
	).Scan(&exists); err != nil {
		return nil, err
	}
	if !exists {
		return nil, infraerrors.NotFound("TEAM_NOT_FOUND", "team not found")
	}

	var rec service.TeamPendingSlot
	err := r.db.QueryRowContext(ctx,
		`INSERT INTO team_pending_slots (id, team_id, platform, name, vm2api_owner_id, created_at, updated_at)
		 VALUES ($1, $2, $3, $4, $5, NOW(), NOW())
		 RETURNING id, team_id, platform, name, vm2api_owner_id, created_at, updated_at`,
		slot.ID, slot.TeamID, slot.Platform, slot.Name, slot.VM2APIOwnerID,
	).Scan(&rec.ID, &rec.TeamID, &rec.Platform, &rec.Name, &rec.VM2APIOwnerID, &rec.CreatedAt, &rec.UpdatedAt)
	if err != nil {
		return nil, err
	}
	return &rec, nil
}

func (r *teamExclusivePoolRepository) DeletePendingSlot(ctx context.Context, teamID int64, slotID string) error {
	if r == nil || r.db == nil {
		return service.ErrServiceUnavailable
	}
	var existingTeamID int64
	err := r.db.QueryRowContext(ctx,
		`SELECT team_id FROM team_pending_slots WHERE id = $1`,
		slotID,
	).Scan(&existingTeamID)
	if errors.Is(err, sql.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	if existingTeamID != teamID {
		return service.ErrTeamPendingSlotOwnership
	}
	_, err = r.db.ExecContext(ctx,
		`DELETE FROM team_pending_slots WHERE id = $1 AND team_id = $2`,
		slotID, teamID,
	)
	return err
}
