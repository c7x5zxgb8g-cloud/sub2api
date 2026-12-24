//go:build unit

package middleware

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/Wei-Shaw/sub2api/internal/config"
	infraerrors "github.com/Wei-Shaw/sub2api/internal/pkg/errors"
	"github.com/Wei-Shaw/sub2api/internal/service"
	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/require"
)

func TestMultiGroupTeamSelfOwnedFreeRoutingAndPublicBlock(t *testing.T) {
	gin.SetMode(gin.TestMode)
	teamID := int64(5)
	cfg := &config.Config{RunMode: config.RunModeStandard}
	groups := map[int64]*service.Group{
		14: {ID: 14, Status: service.StatusActive, Platform: service.PlatformOpenAI, IsExclusive: true, RateMultiplier: 0, ModelAllowlist: service.GroupModelAllowlist{Enabled: true, Models: []string{"gpt-5"}}},
		15: {ID: 15, Status: service.StatusActive, Platform: service.PlatformOpenAI, IsExclusive: true, RateMultiplier: 0.05, ModelAllowlist: service.GroupModelAllowlist{Enabled: true, Models: []string{"gpt-paid"}}},
		20: {ID: 20, Status: service.StatusActive, Platform: service.PlatformOpenAI, IsExclusive: false, RateMultiplier: 1.0, ModelAllowlist: service.GroupModelAllowlist{Enabled: true, Models: []string{"gemini-2.5-pro"}}},
	}
	primary := int64(14)
	key := &service.APIKey{
		ID:                    9,
		UserID:                8,
		TeamID:                &teamID,
		Status:                service.StatusActive,
		GroupID:               &primary,
		GroupIDs:              []int64{14, 15, 20},
		Group:                 groups[14],
		TeamExclusiveGroupIDs: []int64{14, 15},
		User: &service.User{
			ID:            8,
			Status:        service.StatusActive,
			Balance:       0,
			AllowedGroups: []int64{14, 15, 20},
		},
	}
	svc := service.NewAPIKeyService(nil, nil, creditFallbackGroups{groups: groups}, nil, nil, nil, cfg)
	probe := &balanceGroupRouter{available: true}
	svc.SetGroupRouter(probe)

	r := gin.New()
	r.POST("/v1/responses", func(c *gin.Context) {
		selected, err := selectAPIKeyRequestGroup(c, svc, nil, cfg, key, false)
		if err != nil {
			if infraerrors.Reason(err) == "INSUFFICIENT_BALANCE" {
				return
			}
			t.Fatalf("unexpected error: %v", err)
		}
		require.NotNil(t, selected)
		c.JSON(http.StatusOK, gin.H{"group_id": *selected.GroupID})
	})

	t.Run("zero balance selects own 0x exclusive pool", func(t *testing.T) {
		w := httptest.NewRecorder()
		req := httptest.NewRequest("POST", "/v1/responses", strings.NewReader(`{"model":"gpt-5","input":"hi"}`))
		req.Header.Set("Content-Type", "application/json")
		r.ServeHTTP(w, req)
		require.Equal(t, http.StatusOK, w.Code)
		require.Contains(t, w.Body.String(), `"group_id":14`)
	})

	t.Run("zero balance rejects public-only model with 403 insufficient balance", func(t *testing.T) {
		w := httptest.NewRecorder()
		req := httptest.NewRequest("POST", "/v1/responses", strings.NewReader(`{"model":"gemini-2.5-pro","input":"hi"}`))
		req.Header.Set("Content-Type", "application/json")
		r.ServeHTTP(w, req)
		require.Equal(t, http.StatusForbidden, w.Code)
		require.Contains(t, w.Body.String(), `"INSUFFICIENT_BALANCE"`)
	})

	t.Run("zero balance rejects own paid (>0x) exclusive pool with 403 insufficient balance", func(t *testing.T) {
		w := httptest.NewRecorder()
		req := httptest.NewRequest("POST", "/v1/responses", strings.NewReader(`{"model":"gpt-paid","input":"hi"}`))
		req.Header.Set("Content-Type", "application/json")
		r.ServeHTTP(w, req)
		require.Equal(t, http.StatusForbidden, w.Code)
		require.Contains(t, w.Body.String(), `"INSUFFICIENT_BALANCE"`)
	})
}
