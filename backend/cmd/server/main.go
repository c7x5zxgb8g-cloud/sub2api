package main

//go:generate go run -mod=mod github.com/google/wire/cmd/wire

import (
	"context"
	"database/sql"
	_ "embed"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"log"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	"github.com/Wei-Shaw/sub2api/ent"
	_ "github.com/Wei-Shaw/sub2api/ent/runtime"
	"github.com/Wei-Shaw/sub2api/internal/bepusdt"
	"github.com/Wei-Shaw/sub2api/internal/config"
	"github.com/Wei-Shaw/sub2api/internal/handler"
	"github.com/Wei-Shaw/sub2api/internal/mihomo"
	"github.com/Wei-Shaw/sub2api/internal/pkg/logger"
	"github.com/Wei-Shaw/sub2api/internal/pkg/sysutil"
	"github.com/Wei-Shaw/sub2api/internal/repository"
	"github.com/Wei-Shaw/sub2api/internal/server"
	"github.com/Wei-Shaw/sub2api/internal/server/middleware"
	"github.com/Wei-Shaw/sub2api/internal/setup"
	"github.com/Wei-Shaw/sub2api/internal/web"

	"github.com/gin-gonic/gin"
)

//go:embed VERSION
var embeddedVersion string

// Build-time variables (can be set by ldflags)
var (
	Version   = ""
	Commit    = "unknown"
	Date      = "unknown"
	BuildType = "source" // "source" for manual builds, "release" for CI builds (set by ldflags)
)

func init() {
	// 如果 Version 已通过 ldflags 注入（例如 -X main.Version=...），则不要覆盖。
	if strings.TrimSpace(Version) != "" {
		return
	}

	// 默认从 embedded VERSION 文件读取版本号（编译期打包进二进制）。
	Version = strings.TrimSpace(embeddedVersion)
	if Version == "" {
		Version = "0.0.0-dev"
	}
}

// initLogger configures the default slog handler based on gin.Mode().
// In non-release mode, Debug level logs are enabled.
func main() {
	logger.InitBootstrap()
	defer logger.Sync()

	// Parse command line flags
	setupMode := flag.Bool("setup", false, "Run setup wizard in CLI mode")
	showVersion := flag.Bool("version", false, "Show version information")
	showLBCapabilities := flag.Bool("lb-capabilities", false, "Show supported traffic maintenance protocol without starting services")
	migrateMihomo := flag.String("migrate-mihomo", "", "Stage legacy Mihomo into the specified Sub2API data directory (root deployment only)")
	checkMihomo := flag.String("check-managed-mihomo", "", "Check managed Mihomo in the specified data directory")
	migrateOnly := flag.Bool("migrate-only", false, "Apply database migrations and exit")
	checkMigrations := flag.Bool("check-migrations", false, "Validate database migrations without writing and exit")
	backfillCredEncryption := flag.Bool("backfill-credential-encryption", false, "Encrypt legacy plaintext account credentials and proxy passwords in place (idempotent)")
	backfillBatchSize := flag.Int("backfill-batch-size", 500, "Batch size for -backfill-credential-encryption")
	flag.Parse()
	if *showLBCapabilities {
		_ = json.NewEncoder(os.Stdout).Encode(map[string]any{"maintenance_protocol": 1, "version": Version, "commit": Commit})
		return
	}
	if err := validateMigrationFlags(*migrateOnly, *checkMigrations, *setupMode, *showVersion, *migrateMihomo, *checkMihomo, flag.Args()); err != nil {
		log.Print(err)
		os.Exit(2)
	}
	if *migrateOnly || *checkMigrations {
		runMigrationCommand(*checkMigrations)
		return
	}
	if *checkMihomo != "" {
		ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
		defer cancel()
		if err := mihomo.CheckManaged(ctx, *checkMihomo); err != nil {
			log.Fatal(err)
		}
		return
	}
	if *migrateMihomo != "" {
		if os.Geteuid() != 0 {
			log.Fatal("Mihomo migration requires root")
		}
		ctx, cancel := context.WithTimeout(context.Background(), time.Minute)
		defer cancel()
		if err := mihomo.PrepareLegacy(ctx, *migrateMihomo, "/etc/mihomo-codex/config.yaml", "/var/lib/mihomo-codex/providers/airport.yaml", "/usr/local/bin/mihomo"); err != nil {
			log.Fatalf("Mihomo migration failed: %v", err)
		}
		log.Print("Mihomo migration staged; original configuration retained")
		return
	}

	if *showVersion {
		log.Printf("Sub2API %s (commit: %s, built: %s)\n", Version, Commit, Date)
		return
	}

	// A validate follower must never enter auto-setup (which applies migrations).
	migrationCfg, err := config.LoadForMigrations()
	if err != nil {
		log.Fatal(err)
	}

	// CLI setup mode
	if *setupMode {
		if migrationCfg.Database.MigrationMode == config.DatabaseMigrationModeValidate {
			log.Print("-setup cannot run with database.migration_mode=validate; run -migrate-only or select apply explicitly")
			os.Exit(2)
		}
		if err := setup.RunCLI(); err != nil {
			log.Fatalf("Setup failed: %v", err)
		}
		return
	}

	// Idempotent Phase-2 credential envelope encryption backfill CLI mode
	if *backfillCredEncryption {
		if err := runCredentialEncryptionBackfillCLI(*backfillBatchSize); err != nil {
			log.Fatalf("Credential encryption backfill failed: %v", err)
		}
		return
	}

	// Check if setup is needed
	if migrationCfg.Database.MigrationMode != config.DatabaseMigrationModeValidate && setup.NeedsSetup() {
		// Check if auto-setup is enabled (for Docker deployment)
		if setup.AutoSetupEnabled() {
			log.Println("Auto setup mode enabled...")
			if err := setup.AutoSetupFromEnv(); err != nil {
				log.Fatalf("Auto setup failed: %v", err)
			}
			// Continue to main server after auto-setup
		} else {
			log.Println("First run detected, starting setup wizard...")
			runSetupServer()
			return
		}
	}

	// Normal server mode
	runMainServer()
}

func runMigrationCommand(validateOnly bool) {
	cfg, err := config.LoadForMigrations()
	if err != nil {
		log.Fatalf("Failed to load config: %v", err)
	}
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Minute)
	defer cancel()
	if err := repository.RunConfiguredMigrations(ctx, cfg, validateOnly); err != nil {
		if validateOnly {
			log.Fatalf("Migration validation failed: %v", err)
		}
		log.Fatalf("Database migration failed: %v", err)
	}
	if validateOnly {
		log.Println("Database migrations are current")
		return
	}
	log.Println("Database migrations applied successfully")
}

func runSetupServer() {
	r := gin.New()
	r.Use(middleware.Recovery())
	r.Use(middleware.CORS(config.CORSConfig{}))
	r.Use(middleware.SecurityHeaders(config.CSPConfig{Enabled: true, Policy: config.DefaultCSPPolicy}, nil))

	// Register setup routes
	setup.RegisterRoutes(r)

	// Serve embedded frontend if available
	if web.HasEmbeddedFrontend() {
		r.Use(web.ServeEmbeddedFrontend())
	}

	// Get server address from config.yaml or environment variables (SERVER_HOST, SERVER_PORT)
	// This allows users to run setup on a different address if needed
	addr := config.GetServerAddress()
	log.Printf("Setup wizard available at http://%s", addr)
	log.Println("Complete the setup wizard to configure Sub2API")

	protocols := new(http.Protocols)
	protocols.SetHTTP1(true)
	protocols.SetUnencryptedHTTP2(true)

	server := &http.Server{
		Addr:              addr,
		Handler:           server.SetupHandler(r),
		ReadHeaderTimeout: 30 * time.Second,
		IdleTimeout:       120 * time.Second,
		Protocols:         protocols,
	}

	termination, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()
	if err := serveUntilStop(termination, server.ListenAndServe, sysutil.RestartRequests()); err != nil {
		log.Fatalf("Failed to start setup server: %v", err)
	}
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	if err := server.Shutdown(ctx); err != nil {
		log.Printf("Setup server shutdown: %v", err)
	}
}

// The setup wizard and admin updater ask the supervisor to restart us.
// Use the same shutdown path as SIGTERM so defers and billing cleanup run.
func serveUntilStop(termination context.Context, serve func() error, restart <-chan struct{}) error {
	stopped := make(chan error, 1)
	go func() { stopped <- serve() }()
	select {
	case <-termination.Done():
	case <-restart:
	case err := <-stopped:
		if !errors.Is(err, http.ErrServerClosed) {
			return err
		}
	}
	return nil
}

func runMainServer() {
	bepusdt.SetDataDir(setup.GetDataDir())
	defer bepusdt.Stop()
	cfg, err := config.LoadForBootstrap()
	if err != nil {
		log.Fatalf("Failed to load config: %v", err)
	}
	if err := logger.Init(logger.OptionsFromRuntimeConfig(cfg.Log, cfg.Runtime)); err != nil {
		log.Fatalf("Failed to initialize logger: %v", err)
	}
	if cfg.RunMode == config.RunModeSimple {
		log.Println("⚠️  WARNING: Running in SIMPLE mode - billing and quota checks are DISABLED")
	}

	buildInfo := handler.BuildInfo{
		Version:   Version,
		BuildType: BuildType,
	}

	app, err := initializeApplication(buildInfo)
	if err != nil {
		log.Fatalf("Failed to initialize application: %v", err)
	}
	// A second signal during shutdown should not interrupt billing cleanup.
	termination, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()
	defer app.Cleanup()
	if err := bepusdt.Resume(); err != nil {
		log.Printf("Built-in BEpusdt unavailable: %v", err)
	}
	if app.PluginManager != nil {
		if err := app.PluginManager.Start(context.Background()); err != nil {
			log.Printf("Plugin manager started in degraded state: %v", err)
		}
	}
	if app.PromptAudit != nil {
		if err := app.PromptAudit.Start(context.Background()); err != nil {
			// Startup continues so unrelated APIs stay up. Fail-closed (unavailable)
			// applies only when a persisted blocking policy was observed; without
			// blocking intent, Prompt Audit stays ModeOff so the gateway remains
			// usable and administrators can still disable the feature (#4560).
			log.Printf("Prompt Audit started in degraded state: %v", err)
		}
	}
	if app.AntigravityQuotaSync != nil {
		app.AntigravityQuotaSync.Start(context.Background())
		go func() {
			enrollCtx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
			defer cancel()
			if _, err := app.AntigravityQuotaSync.EnrollAllAccounts(enrollCtx); err != nil {
				log.Printf("Antigravity quota sync initial enrollment warning: %v", err)
			}
		}()
	}
	if app.GPTDegradation != nil {
		app.GPTDegradation.Start(context.Background())
	}
	if app.PoolMetricsCollector != nil {
		app.PoolMetricsCollector.Start(context.Background())
	}

	if app.MetricsServer != nil && app.MetricsServer.Server != nil {
		go func() {
			if err := app.MetricsServer.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
				log.Printf("Internal metrics server error on %s: %v", app.MetricsServer.Addr(), err)
			}
		}()
		log.Printf("Internal metrics server started on %s", app.MetricsServer.Addr())
	}

	trafficCtx, stopTrafficControl := context.WithCancel(context.Background())
	defer stopTrafficControl()
	app.Lifecycle.WatchTrafficControl(trafficCtx, setup.GetDataDir())

	log.Printf("Server started on %s", app.Server.Addr)
	if err := serveUntilStop(termination, app.Server.ListenAndServe, sysutil.RestartRequests()); err != nil {
		log.Fatalf("Failed to start server: %v", err)
	}

	log.Println("Shutting down server...")

	app.Lifecycle.BeginDrain()
	if delay := time.Duration(cfg.Server.ShutdownDrainDelay) * time.Second; delay > 0 {
		time.Sleep(delay)
	}
	ctx, cancel := context.WithTimeout(context.Background(), cfg.Server.ShutdownTimeout())
	defer cancel()

	if err := app.Server.Shutdown(ctx); err != nil {
		log.Printf("Server forced to shutdown: %v", err)
	}
	if app.MetricsServer != nil && app.MetricsServer.Server != nil {
		if err := app.MetricsServer.Shutdown(ctx); err != nil {
			log.Printf("Internal metrics server forced to shutdown: %v", err)
		}
	}

	if err := app.Lifecycle.Wait(ctx); err != nil {
		log.Printf("Active request drain deadline reached: %v", err)
	}
	if err := app.Server.Close(); err != nil {
		log.Printf("Closing server connections: %v", err)
	}
	log.Println("Server exited")
	mihomo.CloseAll()
}

// CredentialBackfillResult summarizes the counts processed and encrypted by
// runCredentialEncryptionBackfill.
type CredentialBackfillResult struct {
	AccountsProcessed int
	AccountsUpdated   int
	ProxiesProcessed  int
	ProxiesUpdated    int
}

type accountCredentialBackfiller interface {
	BackfillEncryptedCredentials(ctx context.Context, batchSize int) (processed int, updated int, err error)
}

type proxyPasswordBackfiller interface {
	BackfillEncryptedPasswords(ctx context.Context, batchSize int) (processed int, updated int, err error)
}

func runCredentialEncryptionBackfillCLI(batchSize int) error {
	cfg, err := config.Load()
	if err != nil {
		return fmt.Errorf("load config: %w", err)
	}
	if err := logger.Init(logger.OptionsFromConfig(cfg.Log)); err != nil {
		return fmt.Errorf("init logger: %w", err)
	}
	entClient, db, err := repository.InitEnt(cfg)
	if err != nil {
		return fmt.Errorf("init database: %w", err)
	}
	defer func() {
		if closeErr := entClient.Close(); closeErr != nil {
			log.Printf("Warning: failed to close ent client after backfill: %v", closeErr)
		}
	}()

	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	_, err = runCredentialEncryptionBackfill(ctx, cfg, db, entClient, batchSize)
	return err
}

func runCredentialEncryptionBackfill(
	ctx context.Context,
	cfg *config.Config,
	db *sql.DB,
	entClient *ent.Client,
	batchSize int,
) (CredentialBackfillResult, error) {
	var res CredentialBackfillResult
	if cfg == nil || !cfg.Security.CredentialEncryption.Enabled {
		return res, errors.New("credential encryption is disabled: set security.credential_encryption.enabled=true before running backfill")
	}
	if batchSize <= 0 {
		batchSize = 500
	}
	if ctx == nil {
		ctx = context.Background()
	}

	enc, err := repository.ProvideCredentialEnvelopeEncryptor(cfg)
	if err != nil {
		return res, fmt.Errorf("init credential envelope encryptor: %w", err)
	}
	if enc == nil {
		return res, errors.New("credential envelope encryptor is nil despite credential encryption being enabled")
	}
	defer func() {
		if closeErr := enc.Close(); closeErr != nil {
			log.Printf("Warning: failed to close credential envelope encryptor: %v", closeErr)
		}
	}()

	accountRepo, ok := repository.ProvideAccountRepository(entClient, db, nil, enc).(accountCredentialBackfiller)
	if !ok {
		return res, errors.New("account repository does not support credential encryption backfill")
	}
	proxyRepo, ok := repository.ProvideProxyRepository(entClient, db, enc).(proxyPasswordBackfiller)
	if !ok {
		return res, errors.New("proxy repository does not support password encryption backfill")
	}

	res.AccountsProcessed, res.AccountsUpdated, err = accountRepo.BackfillEncryptedCredentials(ctx, batchSize)
	if err != nil {
		return res, fmt.Errorf("backfill account credentials (processed=%d updated=%d): %w", res.AccountsProcessed, res.AccountsUpdated, err)
	}
	log.Printf("[Backfill] accounts credentials: processed=%d updated=%d", res.AccountsProcessed, res.AccountsUpdated)

	res.ProxiesProcessed, res.ProxiesUpdated, err = proxyRepo.BackfillEncryptedPasswords(ctx, batchSize)
	if err != nil {
		return res, fmt.Errorf("backfill proxy passwords (processed=%d updated=%d): %w", res.ProxiesProcessed, res.ProxiesUpdated, err)
	}
	log.Printf("[Backfill] proxies passwords: processed=%d updated=%d", res.ProxiesProcessed, res.ProxiesUpdated)

	return res, nil
}
