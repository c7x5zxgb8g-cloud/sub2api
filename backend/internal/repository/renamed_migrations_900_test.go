//go:build unit

package repository

import (
	"testing"

	"github.com/Wei-Shaw/sub2api/migrations"
	"github.com/stretchr/testify/require"
)

func TestRenamedMigrations900To906Checksums(t *testing.T) {
	expected := []struct {
		newName string
		oldName string
	}{
		{"900_proxy_pool_isolation_and_asn.sql", "253_proxy_pool_isolation_and_asn.sql"},
		{"901_account_fsm_and_health.sql", "254_account_fsm_and_health.sql"},
		{"902_idx_accounts_platform_lifecycle_notx.sql", "255_idx_accounts_platform_lifecycle_notx.sql"},
		{"903_account_quota_and_cooldowns.sql", "256_account_quota_and_cooldowns.sql"},
		{"904_accounts_oauth_expires_at.sql", "257_accounts_oauth_expires_at.sql"},
		{"905_idx_accounts_oauth_refresh_notx.sql", "258_idx_accounts_oauth_refresh_notx.sql"},
		{"906_credential_envelope_encryption.sql", "259_credential_envelope_encryption.sql"},
	}

	for _, tc := range expected {
		t.Run(tc.newName, func(t *testing.T) {
			entry, ok := renamedMigrations[tc.newName]
			require.True(t, ok, "missing renamedMigrations entry for %s", tc.newName)
			require.Equal(t, tc.oldName, entry.previousName)
			require.True(t, entry.equivalent)

			content, checksum, err := readMigrationSQL(migrations.FS, tc.newName)
			require.NoError(t, err)
			require.NotEmpty(t, content)
			require.Equal(t, entry.checksum, checksum)
		})
	}
}
