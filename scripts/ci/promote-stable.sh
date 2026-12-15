#!/usr/bin/env bash
# Fast-forward the `stable` branch to a commit on `main`.
#
# Candidates are main's first-parent history only: the commits main itself moved
# through (merge, squash or rebase commits), never commits from inside a merged PR
# branch. Their committer date is when they landed on main.
#
# Without SHA: picks the newest such commit that is at least SOAK_DAYS old and whose
# CHECK_NAME check run succeeded. With SHA: promotes that commit now (a hotfix), as
# long as it is in main's first-parent history and its check run succeeded.
# Only ever fast-forwards (force=false): it never rewrites stable and never commits.
#
# Run it inside any clone of the repo: it fetches main itself.
#
# Env:
#   GH_TOKEN           token that can update refs (the GitHub App's, in CI)
#   GITHUB_REPOSITORY  owner/repo (default: midnightntwrk/midnight-expert)
#   SOAK_DAYS          default 4
#   SHA                optional commit to promote now
#   DRY_RUN            "true" reports the candidate and changes nothing
#   CHECK_NAME         default "validate" (the Validate Plugins job)
#   STABLE_BRANCH      default "stable"
#
# Exits 0 when stable was moved or is already up to date, 1 on any error,
# including any GitHub API failure.
set -euo pipefail

REPO="${GITHUB_REPOSITORY:-midnightntwrk/midnight-expert}"
SOAK_DAYS="${SOAK_DAYS:-4}"
CHECK_NAME="${CHECK_NAME:-validate}"
DRY_RUN="${DRY_RUN:-false}"
SHA="${SHA:-}"
STABLE_BRANCH="${STABLE_BRANCH:-stable}"
SUMMARY="${GITHUB_STEP_SUMMARY:-/dev/null}"
MAIN_REF="refs/promote-stable/main"

say() { printf '%s\n' "$*"; printf '%s\n' "$*" >> "$SUMMARY"; }
fail() { printf '::error::%s\n' "$*" >&2; printf '::error::%s\n' "$*" >> "$SUMMARY"; exit 1; }

# gh api that stops the script on any failure (outputs are captured before use, so
# a failure can't be mistaken for an empty result).
api() {
  local out
  out=$(gh api "$@" 2>&1) || fail "GitHub API call failed: gh api $1: $(printf '%s' "$out" | head -c 300)"
  printf '%s' "$out"
}

check_ok() { # $1 = sha; true if CHECK_NAME succeeded on it
  local c
  c=$(api "repos/$REPO/commits/$1/check-runs?check_name=$CHECK_NAME&per_page=100" \
    --jq '[.check_runs[] | select(.conclusion == "success")] | length') || exit 1
  [ "${c:-0}" -gt 0 ]
}

# main's first-parent history, newest first: "<sha> <committer epoch>" per line.
git fetch --quiet --no-tags "https://github.com/$REPO.git" "+refs/heads/main:$MAIN_REF" \
  || fail "could not fetch main from github.com/$REPO"
history=$(git log --first-parent --format='%H %ct' -n 500 "$MAIN_REF") || fail "could not read main's history"
[ -n "$history" ] || fail "main has no history"

if [ -n "$SHA" ]; then
  full=$(git rev-parse --verify --quiet "${SHA}^{commit}" 2>/dev/null || true)
  [[ "$full" =~ ^[0-9a-f]{40}$ ]] || fail "commit $SHA not found in main's history"
  grep -q "^$full " <<< "$history" || fail "$SHA is not a commit main moved through (first-parent history)"
  check_ok "$full" || fail "$CHECK_NAME has not succeeded on $SHA"
  candidate="$full"
  why="requested (hotfix, no soak)"
else
  cutoff=$(( $(date +%s) - SOAK_DAYS * 86400 ))
  candidate=""
  while read -r sha when; do
    [ "$when" -le "$cutoff" ] || continue
    if check_ok "$sha"; then candidate="$sha"; break; fi
  done <<< "$history"
  [ -n "$candidate" ] || { say "No main commit is ${SOAK_DAYS}+ days old with a passing $CHECK_NAME. Nothing to do."; exit 0; }
  why="newest main commit ${SOAK_DAYS}+ days old with a passing $CHECK_NAME"
fi

if ! stable_sha=$(gh api "repos/$REPO/git/ref/heads/$STABLE_BRANCH" --jq .object.sha 2>/dev/null); then stable_sha=""; fi
[[ "$stable_sha" =~ ^[0-9a-f]{40}$ ]] || fail "the $STABLE_BRANCH branch doesn't exist yet: create it at a main commit first"

say "## Promote $STABLE_BRANCH"
say ""
say "- candidate: \`${candidate:0:12}\` ($why)"
say "- $STABLE_BRANCH now: \`${stable_sha:0:12}\`"

rel=$(api "repos/$REPO/compare/$stable_sha...$candidate" --jq .status) || exit 1
case "$rel" in
  identical|behind) say "- $STABLE_BRANCH is already at or past the candidate. Nothing to do."; exit 0;;
  ahead) ;;
  *) fail "$STABLE_BRANCH has diverged from main ($rel): fix it by hand, this job only fast-forwards";;
esac

say ""
say "### Commits on main"
git log --first-parent --format='- `%h` %s' "$stable_sha..$candidate" 2>/dev/null | while read -r l; do say "$l"; done || true

say ""
say "### Plugin versions"
versions() { # $1 = ref; prints "name version" per plugin
  local market
  market=$(api "repos/$REPO/contents/.claude-plugin/marketplace.json?ref=$1" --jq .content | base64 -d) \
    || fail "could not read marketplace.json at $1"
  printf '%s' "$market" | jq -r '.plugins[].name' | while read -r p; do
    v=$(gh api "repos/$REPO/contents/plugins/$p/.claude-plugin/plugin.json?ref=$1" --jq .content 2>/dev/null |
      base64 -d 2>/dev/null | jq -r .version 2>/dev/null || true)
    echo "$p ${v:--}"
  done
}
old_versions=$(versions "$stable_sha") || exit 1
new_versions=$(versions "$candidate") || exit 1
[ -n "$new_versions" ] || fail "no plugins found in marketplace.json at $candidate"
changed=$(join -a2 -e - -o '0,1.2,2.2' <(sort <<< "$old_versions") <(sort <<< "$new_versions") |
  awk '$2 != $3 { printf "- %s: %s -> %s\n", $1, $2, $3 }')
if [ -n "$changed" ]; then printf '%s\n' "$changed" | while read -r l; do say "$l"; done; else say "- no version changes"; fi

if [ "$DRY_RUN" = "true" ]; then
  say ""
  say "Dry run: $STABLE_BRANCH not moved."
  exit 0
fi

api -X PATCH "repos/$REPO/git/refs/heads/$STABLE_BRANCH" -f sha="$candidate" -F force=false --jq .object.sha >/dev/null
say ""
say "$STABLE_BRANCH moved to \`${candidate:0:12}\`."
