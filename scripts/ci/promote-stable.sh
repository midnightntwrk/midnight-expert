#!/usr/bin/env bash
# Fast-forward the `stable` branch to a commit on `main`.
#
# Without SHA: picks the newest commit on main that is at least SOAK_DAYS old (by
# committer date) and whose CHECK_NAME check run succeeded. With SHA: promotes that
# commit now (a hotfix), as long as it is on main and its check run succeeded.
# Only ever fast-forwards (force=false): it never rewrites stable and never commits.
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
# Exits 0 when stable was moved or is already up to date, 1 on any error.
set -euo pipefail

REPO="${GITHUB_REPOSITORY:-midnightntwrk/midnight-expert}"
SOAK_DAYS="${SOAK_DAYS:-4}"
CHECK_NAME="${CHECK_NAME:-validate}"
DRY_RUN="${DRY_RUN:-false}"
SHA="${SHA:-}"
STABLE_BRANCH="${STABLE_BRANCH:-stable}"
SUMMARY="${GITHUB_STEP_SUMMARY:-/dev/null}"

say() { printf '%s\n' "$*"; printf '%s\n' "$*" >> "$SUMMARY"; }
fail() { say "::error::$*"; exit 1; }

check_ok() { # $1 = sha; true if CHECK_NAME succeeded on it
  local c
  c=$(gh api "repos/$REPO/commits/$1/check-runs?check_name=$CHECK_NAME&per_page=100" \
    --jq '[.check_runs[] | select(.conclusion == "success")] | length')
  [ "${c:-0}" -gt 0 ]
}

main_sha=$(gh api "repos/$REPO/commits/main" --jq .sha)

if [ -n "$SHA" ]; then
  full=$(gh api "repos/$REPO/commits/$SHA" --jq .sha 2>/dev/null) && [[ "$full" =~ ^[0-9a-f]{40}$ ]] || fail "commit $SHA not found on $REPO"
  SHA="$full"
  status=$(gh api "repos/$REPO/compare/$SHA...$main_sha" --jq .status)
  case "$status" in ahead|identical) ;; *) fail "$SHA is not on main (compare: $status)";; esac
  check_ok "$SHA" || fail "$CHECK_NAME has not succeeded on $SHA"
  candidate="$SHA"
  why="requested (hotfix, no soak)"
else
  cutoff=$(( $(date +%s) - SOAK_DAYS * 86400 ))
  candidate=""
  while read -r sha when; do
    [ "$when" -le "$cutoff" ] || continue
    if check_ok "$sha"; then candidate="$sha"; break; fi
  done < <(gh api "repos/$REPO/commits?sha=main&per_page=100" \
    --jq '.[] | "\(.sha) \(.commit.committer.date | fromdateiso8601)"')
  [ -n "$candidate" ] || { say "No commit on main is ${SOAK_DAYS}+ days old with a passing $CHECK_NAME. Nothing to do."; exit 0; }
  why="newest main commit ${SOAK_DAYS}+ days old with a passing $CHECK_NAME"
fi

if ! stable_sha=$(gh api "repos/$REPO/git/ref/heads/$STABLE_BRANCH" --jq .object.sha 2>/dev/null); then stable_sha=""; fi
[[ "$stable_sha" =~ ^[0-9a-f]{40}$ ]] || fail "the $STABLE_BRANCH branch doesn't exist yet: create it at a main commit first"

say "## Promote stable"
say ""
say "- candidate: \`${candidate:0:12}\` ($why)"
say "- $STABLE_BRANCH now: \`${stable_sha:0:12}\`"

rel=$(gh api "repos/$REPO/compare/$stable_sha...$candidate" --jq .status)
case "$rel" in
  identical|behind) say "- stable is already at or past the candidate. Nothing to do."; exit 0;;
  ahead) ;;
  *) fail "stable has diverged from main ($rel): fix it by hand, this job only fast-forwards";;
esac

say ""
say "### Commits"
gh api "repos/$REPO/compare/$stable_sha...$candidate" \
  --jq '.commits[] | "- `\(.sha[0:8])` \(.commit.message | split("\n")[0])"' | while read -r l; do say "$l"; done

say ""
say "### Plugin versions"
versions() { # $1 = ref; prints "name version" per plugin
  gh api "repos/$REPO/contents/.claude-plugin/marketplace.json?ref=$1" --jq .content | base64 -d |
    jq -r '.plugins[].name' | while read -r p; do
      v=$(gh api "repos/$REPO/contents/plugins/$p/.claude-plugin/plugin.json?ref=$1" --jq .content 2>/dev/null |
        base64 -d 2>/dev/null | jq -r .version 2>/dev/null || echo "-")
      echo "$p ${v:--}"
    done
}
changed=$(join -a2 -e - -o '0,1.2,2.2' <(versions "$stable_sha" | sort) <(versions "$candidate" | sort) |
  awk '$2 != $3 { printf "- %s: %s -> %s\n", $1, $2, $3 }')
if [ -n "$changed" ]; then printf '%s\n' "$changed" | while read -r l; do say "$l"; done; else say "- no version changes"; fi

if [ "$DRY_RUN" = "true" ]; then
  say ""
  say "Dry run: $STABLE_BRANCH not moved."
  exit 0
fi

gh api -X PATCH "repos/$REPO/git/refs/heads/$STABLE_BRANCH" -f sha="$candidate" -F force=false --jq .object.sha >/dev/null
say ""
say "$STABLE_BRANCH moved to \`${candidate:0:12}\`."
