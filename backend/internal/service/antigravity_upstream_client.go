package service

import (
	"context"
	"net/http"
	"strings"
	"time"

	"github.com/Wei-Shaw/sub2api/internal/config"
	"github.com/Wei-Shaw/sub2api/internal/pkg/antigravity"
	"github.com/Wei-Shaw/sub2api/internal/pkg/tlsfingerprint"
)

// isStrictProxyRequiredForConfig reports whether outbound requests for the given
// platform and account type must enforce strict proxy egress.
// Strict proxy mode is opt-in via gateway.strict_proxy_platforms (default empty)
// so existing ranxi deployments keep standard egress semantics unless explicitly enabled.
func isStrictProxyRequiredForConfig(cfg *config.Config, platform, accountType string) bool {
	if !IsStrictProxyAccount(platform, accountType) {
		return false
	}
	if cfg == nil || len(cfg.Gateway.StrictProxyPlatforms) == 0 {
		return false
	}
	return cfg.IsStrictProxyPlatform(platform)
}

// resolveStrictEgressTLSProfile delegates TLS fingerprint resolution directly to
// tlsFPProfileService without forcing a default profile when disabled.
func resolveStrictEgressTLSProfile(tlsFPProfileService *TLSFingerprintProfileService, account *Account) *tlsfingerprint.Profile {
	if tlsFPProfileService == nil || account == nil {
		return nil
	}
	return tlsFPProfileService.ResolveTLSProfile(account)
}

// prepareStrictEgressRequest attaches egress caller observability metadata and
// WithStrictProxyRequired (when required by platform/config) to req's context.
func prepareStrictEgressRequest(req *http.Request, cfg *config.Config, platform, accountType, caller string) *http.Request {
	if req == nil {
		return nil
	}
	if platform == "" {
		platform = PlatformAntigravity
	}
	ctx := WithEgressCaller(req.Context(), platform, caller)
	if isStrictProxyRequiredForConfig(cfg, platform, accountType) {
		ctx = WithStrictProxyRequired(ctx)
	}
	return req.WithContext(ctx)
}

// newAntigravityUpstreamClient constructs an *antigravity.Client backed by
// HTTPUpstream.DoWithTLS so all Antigravity control-plane calls share the
// account-scoped proxy pool, uTLS fingerprint profile, and strict proxy gate.
func newAntigravityUpstreamClient(
	httpUpstream HTTPUpstream,
	tlsFPProfileService *TLSFingerprintProfileService,
	cfg *config.Config,
	account *Account,
	proxyURL string,
	caller string,
) (*antigravity.Client, error) {
	if httpUpstream == nil {
		return nil, antigravity.ErrClientNotConfigured
	}

	platform := PlatformAntigravity
	accountType := AccountTypeOAuth
	var accountID int64
	var concurrency int
	if account != nil {
		if account.Platform != "" {
			platform = account.Platform
		}
		if account.Type != "" {
			accountType = account.Type
		}
		accountID = account.ID
		concurrency = account.Concurrency
	}

	profile := resolveStrictEgressTLSProfile(tlsFPProfileService, account)
	doer := antigravity.RequestDoerFunc(func(req *http.Request) (*http.Response, error) {
		req = prepareStrictEgressRequest(req, cfg, platform, accountType, caller)
		return httpUpstream.DoWithTLS(req, proxyURL, accountID, concurrency, profile)
	})
	return antigravity.NewClientWithDoer(doer), nil
}

// resolveStrictProxyURL resolves a proxy ID fail-closed: when proxyID != nil,
// any lookup failure, missing proxy, inactive status, expiration, quarantine,
// or empty URL returns ErrProxyRequiredOrUnavailable instead of falling back to direct.
func resolveStrictProxyURL(ctx context.Context, proxyRepo ProxyRepository, proxyID *int64, now time.Time) (string, error) {
	if proxyID == nil {
		return "", nil
	}
	if proxyRepo == nil {
		return "", ErrProxyRequiredOrUnavailable
	}
	proxy, err := proxyRepo.GetByID(ctx, *proxyID)
	if err != nil || proxy == nil || !proxy.IsActive() || proxy.IsExpired(now) || proxy.IsQuarantined(now) {
		return "", ErrProxyRequiredOrUnavailable
	}
	proxyURL := strings.TrimSpace(proxy.URL())
	if proxyURL == "" {
		return "", ErrProxyRequiredOrUnavailable
	}
	return proxyURL, nil
}
