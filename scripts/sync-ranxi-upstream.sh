#!/usr/bin/env bash
set -euo pipefail

# Sync upstream ranxi2001/sub2api:production into the fork mirror and our
# custom Option B branch while keeping production a clean fast-forward mirror.

UPSTREAM_REMOTE="${UPSTREAM_REMOTE:-ranxi}"
UPSTREAM_BRANCH="${UPSTREAM_BRANCH:-production}"
FORK_REMOTE="${FORK_REMOTE:-ranxi-fork}"
FEATURE_BRANCH="${FEATURE_BRANCH:-feat/ranxi-base-500-scale}"

DRY_RUN=0
SYNC_FORK_ONLY=0
USE_REBASE=0
NO_BUILD=0
DO_PUSH=0

usage() {
  cat <<EOF
Usage: $(basename "$0") [options]

Sync ${UPSTREAM_REMOTE}/${UPSTREAM_BRANCH} into ${FORK_REMOTE}/${UPSTREAM_BRANCH} (fast-forward only)
and integrate incoming commits into ${FEATURE_BRANCH}.

Options:
  --dry-run         Fetch upstream, preview incoming commits, merge-tree conflict check,
                    and run Option B compatibility audits without modifying files or pushing.
  --sync-fork-only  Fetch upstream and fast-forward ${FORK_REMOTE}/${UPSTREAM_BRANCH} only, then exit.
  --rebase          Rebase ${FEATURE_BRANCH} onto ${UPSTREAM_REMOTE}/${UPSTREAM_BRANCH} instead of merge --no-ff
                    (note: pushing after rebase uses --force-with-lease).
  --no-build        Skip post-merge go generate and go build verification.
  --push            Push ${FEATURE_BRANCH} to ${FORK_REMOTE} after a clean merge/rebase and build.
  -h, --help        Show this help message.

Environment overrides:
  UPSTREAM_REMOTE   (default: ranxi)
  UPSTREAM_BRANCH   (default: production)
  FORK_REMOTE       (default: ranxi-fork)
  FEATURE_BRANCH    (default: feat/ranxi-base-500-scale)
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --dry-run)
      DRY_RUN=1
      shift
      ;;
    --sync-fork-only)
      SYNC_FORK_ONLY=1
      shift
      ;;
    --rebase)
      USE_REBASE=1
      shift
      ;;
    --no-build)
      NO_BUILD=1
      shift
      ;;
    --push)
      DO_PUSH=1
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Error: unknown option: $1" >&2
      usage >&2
      exit 1
      ;;
  esac
done

REPO_ROOT="$(git rev-parse --show-toplevel)"
cd "$REPO_ROOT"

for remote in "$UPSTREAM_REMOTE" "$FORK_REMOTE"; do
  if ! git remote get-url "$remote" >/dev/null 2>&1; then
    echo "Error: git remote '$remote' is not configured." >&2
    exit 1
  fi
done

run_safety_audits() {
  local range="$1"
  echo ""
  echo "==> Running Option B compatibility audits on ${range}"

  local migration_collisions
  migration_collisions="$(git diff --name-only --diff-filter=A "$range" -- 'backend/migrations/' | grep -E '^backend/migrations/9[0-9]{2}_' || true)"
  if [[ -n "$migration_collisions" ]]; then
    echo "WARNING: Upstream added migrations in the 900-999 range (may collide with 900_-906_):"
    echo "$migration_collisions" | sed 's/^/  - /'
  fi

  local raw_cred_updates
  raw_cred_updates="$(git diff "$range" -- 'backend/internal/repository/' | grep -E '^\+.*credentials\s*=' || true)"
  if [[ -n "$raw_cred_updates" ]]; then
    echo "WARNING: Upstream added raw-SQL 'credentials =' updates in backend/internal/repository/."
    echo "         Audit for PR-6 envelope encryption (enc:v1:) CAS compatibility:"
    echo "$raw_cred_updates" | head -n 20 | sed 's/^/  /'
    local cred_lines
    cred_lines="$(printf '%s\n' "$raw_cred_updates" | wc -l | tr -d ' ')"
    if [[ "$cred_lines" -gt 20 ]]; then
      echo "  ... ($cred_lines total matching lines)"
    fi
  fi

  local gen_changes
  gen_changes="$(git diff --name-only "$range" -- 'backend/go.mod' 'backend/go.sum' 'backend/ent/schema/' | head -n 50 || true)"
  local wire_changes
  wire_changes="$(git diff --name-only "$range" | grep -E '(^|/)wire\.go$' || true)"
  if [[ -n "$gen_changes" || -n "$wire_changes" ]]; then
    echo "NOTE: Upstream modified dependency, ent schema, or wire definitions."
    echo "      Preserve ranxi's replace directives in backend/go.mod and re-run ent/wire generation:"
    if [[ -n "$gen_changes" ]]; then
      echo "$gen_changes" | sed 's/^/  - /'
    fi
    if [[ -n "$wire_changes" ]]; then
      echo "$wire_changes" | sed 's/^/  - /'
    fi
  fi
}

echo "==> Fetching ${UPSTREAM_REMOTE}/${UPSTREAM_BRANCH}..."
git fetch "$UPSTREAM_REMOTE" "$UPSTREAM_BRANCH"

UPSTREAM_REF="refs/remotes/${UPSTREAM_REMOTE}/${UPSTREAM_BRANCH}"
UPSTREAM_SHA="$(git rev-parse --short "$UPSTREAM_REF")"

if [[ "$SYNC_FORK_ONLY" -eq 1 ]]; then
  if [[ "$DRY_RUN" -eq 1 ]]; then
    echo "[dry-run] Would fast-forward ${FORK_REMOTE}/${UPSTREAM_BRANCH} to ${UPSTREAM_SHA} (${UPSTREAM_REF})."
    exit 0
  fi
  echo "==> Fast-forwarding ${FORK_REMOTE}/${UPSTREAM_BRANCH} to ${UPSTREAM_SHA}..."
  git push "$FORK_REMOTE" "${UPSTREAM_REF}:refs/heads/${UPSTREAM_BRANCH}"
  echo "Done. ${FORK_REMOTE}/${UPSTREAM_BRANCH} is now at ${UPSTREAM_SHA}."
  exit 0
fi

CURRENT_BRANCH="$(git rev-parse --abbrev-ref HEAD)"
if [[ "$DRY_RUN" -eq 0 ]]; then
  case "$CURRENT_BRANCH" in
    production|main|feat/antigravity-500-scale)
      echo "Error: refusing to merge/rebase while on protected branch '${CURRENT_BRANCH}'." >&2
      echo "       Switch to '${FEATURE_BRANCH}' first." >&2
      exit 1
      ;;
  esac
  if [[ "$CURRENT_BRANCH" != "$FEATURE_BRANCH" ]]; then
    echo "Error: current branch is '${CURRENT_BRANCH}', expected '${FEATURE_BRANCH}'." >&2
    exit 1
  fi
  if [[ -n "$(git status --porcelain)" ]]; then
    echo "Error: working tree is not clean. Commit or stash changes first." >&2
    exit 1
  fi
fi

INCOMING_COUNT="$(git rev-list --count "HEAD..${UPSTREAM_REMOTE}/${UPSTREAM_BRANCH}")"
echo "==> Incoming commits from ${UPSTREAM_REMOTE}/${UPSTREAM_BRANCH} (${UPSTREAM_SHA}): ${INCOMING_COUNT}"

if [[ "$INCOMING_COUNT" -gt 0 ]]; then
  git log --oneline "HEAD..${UPSTREAM_REMOTE}/${UPSTREAM_BRANCH}"
  run_safety_audits "HEAD..${UPSTREAM_REMOTE}/${UPSTREAM_BRANCH}"
fi

if [[ "$DRY_RUN" -eq 1 ]]; then
  if [[ "$INCOMING_COUNT" -eq 0 ]]; then
    echo "Already up to date with ${UPSTREAM_REMOTE}/${UPSTREAM_BRANCH}."
    exit 0
  fi
  echo ""
  echo "==> Previewing merge conflicts with git merge-tree..."
  if merge_tree_out="$(git merge-tree --write-tree HEAD "${UPSTREAM_REMOTE}/${UPSTREAM_BRANCH}" 2>&1)"; then
    echo "Merge preview: CLEAN (no conflicts detected)."
  else
    echo "Merge preview: CONFLICTS DETECTED:"
    echo "$merge_tree_out"
    exit 1
  fi
  exit 0
fi

echo "==> Fast-forwarding ${FORK_REMOTE}/${UPSTREAM_BRANCH} to ${UPSTREAM_SHA}..."
git push "$FORK_REMOTE" "${UPSTREAM_REF}:refs/heads/${UPSTREAM_BRANCH}"

if git show-ref --verify --quiet "refs/heads/${UPSTREAM_BRANCH}" && [[ "$CURRENT_BRANCH" != "$UPSTREAM_BRANCH" ]]; then
  if git merge-base --is-ancestor "refs/heads/${UPSTREAM_BRANCH}" "$UPSTREAM_REF"; then
    git branch -f "$UPSTREAM_BRANCH" "$UPSTREAM_REF"
    echo "==> Fast-forwarded local branch '${UPSTREAM_BRANCH}' to ${UPSTREAM_SHA}."
  else
    echo "NOTE: Local branch '${UPSTREAM_BRANCH}' has diverged from ${UPSTREAM_REMOTE}/${UPSTREAM_BRANCH}; leaving it untouched."
  fi
fi

if [[ "$INCOMING_COUNT" -eq 0 ]]; then
  echo "Already up to date with ${UPSTREAM_REMOTE}/${UPSTREAM_BRANCH}."
  exit 0
fi

if [[ "$USE_REBASE" -eq 1 ]]; then
  echo "==> Rebasing ${FEATURE_BRANCH} onto ${UPSTREAM_REMOTE}/${UPSTREAM_BRANCH}..."
  if ! git rebase "${UPSTREAM_REMOTE}/${UPSTREAM_BRANCH}"; then
    cat >&2 <<EOF

Rebase stopped due to conflicts. Resolve them, then run:
  (cd backend && go generate ./ent && go generate ./cmd/server && CGO_ENABLED=0 go build -o /dev/null ./cmd/server)
  git rebase --continue
Or abort with:
  git rebase --abort
EOF
    exit 1
  fi
else
  echo "==> Merging ${UPSTREAM_REMOTE}/${UPSTREAM_BRANCH} into ${FEATURE_BRANCH}..."
  if ! git merge --no-ff "${UPSTREAM_REMOTE}/${UPSTREAM_BRANCH}" -m "chore(sync): merge ${UPSTREAM_REMOTE}/${UPSTREAM_BRANCH} (${UPSTREAM_SHA})"; then
    cat >&2 <<EOF

Merge stopped due to conflicts. Resolve them, then run:
  (cd backend && go generate ./ent && go generate ./cmd/server && CGO_ENABLED=0 go build -o /dev/null ./cmd/server)
  git add -A && git commit
Or abort with:
  git merge --abort
EOF
    exit 1
  fi
fi

if [[ "$NO_BUILD" -eq 0 ]]; then
  echo "==> Running codegen and build verification..."
  (
    cd backend
    go generate ./ent
    go generate ./cmd/server
    CGO_ENABLED=0 go build -o /dev/null ./cmd/server
  )
fi

if [[ -n "$(git status --porcelain)" ]]; then
  echo ""
  echo "NOTE: Code generation updated files in the working tree. Review and commit them before pushing:"
  git status -s
  if [[ "$DO_PUSH" -eq 1 ]]; then
    echo "Skipping --push because working tree is dirty."
  fi
  exit 0
fi

if [[ "$DO_PUSH" -eq 1 ]]; then
  echo "==> Pushing ${FEATURE_BRANCH} to ${FORK_REMOTE}..."
  if [[ "$USE_REBASE" -eq 1 ]]; then
    git push --force-with-lease "$FORK_REMOTE" "$FEATURE_BRANCH"
  else
    git push "$FORK_REMOTE" "$FEATURE_BRANCH"
  fi
else
  echo ""
  echo "Sync complete. Suggested next steps:"
  echo "  (cd backend && go test -tags=unit ./cmd/server/... ./internal/repository/... ./internal/service/...)"
  if [[ "$USE_REBASE" -eq 1 ]]; then
    echo "  git push --force-with-lease ${FORK_REMOTE} ${FEATURE_BRANCH}"
  else
    echo "  git push ${FORK_REMOTE} ${FEATURE_BRANCH}"
  fi
fi
