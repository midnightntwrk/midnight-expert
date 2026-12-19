#!/usr/bin/env bash
set -euo pipefail

# Midnight Expert installer
# https://github.com/midnightntwrk/midnight-expert
#
# Usage:
#   curl -fsSL https://raw.githubusercontent.com/midnightntwrk/midnight-expert/stable/scripts/install.sh | bash
#
# Registers the midnight-expert marketplace from the `stable` branch and installs
# every plugin for your user. Set MIDNIGHT_EXPERT_REF=main to follow `main` instead.
# It only runs `claude plugin` commands: it reads your marketplace list, and it never
# removes a marketplace or changes anything else.

REPO="midnightntwrk/midnight-expert"
REF="${MIDNIGHT_EXPERT_REF:-stable}"
MARKETPLACE="midnight-expert"
SOURCE="${REPO}#${REF}"
GITHUB_URL="https://github.com/${REPO}"

GREEN='\033[0;32m'
DIM='\033[2m'
BOLD='\033[1m'
RESET='\033[0m'
RED='\033[0;31m'
YELLOW='\033[0;33m'

info()  { printf "${GREEN}>>>${RESET} %s\n" "$1"; }
warn()  { printf "${YELLOW}>>>${RESET} %s\n" "$1"; }
error() { printf "${RED}>>>${RESET} %s\n" "$1"; }
dim()   { printf "${DIM}    %s${RESET}\n" "$1"; }

# ---------------------------------------------------------------------------
# Pre-flight checks
# ---------------------------------------------------------------------------

info "Midnight Expert installer"
dim "$GITHUB_URL ($REF)"
echo ""

if ! command -v claude &>/dev/null; then
  error "Claude Code is not installed."
  dim "Install it from: https://docs.anthropic.com/en/docs/claude-code"
  exit 1
fi

if ! command -v node &>/dev/null; then
  error "Node.js is not installed."
  dim "Install it from: https://nodejs.org"
  exit 1
fi

info "Prerequisites OK (claude, node)"
echo ""

# ---------------------------------------------------------------------------
# Marketplace
# ---------------------------------------------------------------------------

# Where the existing midnight-expert marketplace points: "none", "repo:<owner/repo>#<ref>"
# or "other:<url or path>". If the list command fails (an older Claude Code without
# --json, for example), carry on as "none": `marketplace add` then reports any clash.
list_json=$(claude plugin marketplace list --json 2>/dev/null) || list_json=""
existing=$(printf '%s' "$list_json" | node -e '
  let s = ""; process.stdin.on("data", (d) => (s += d)).on("end", () => {
    let list = []; try { list = JSON.parse(s); } catch {}
    const m = (Array.isArray(list) ? list : []).find((x) => x.name === process.argv[1]);
    if (!m) return console.log("none");
    if (m.repo) return console.log(`repo:${m.repo}#${m.ref || ""}`);
    console.log(`other:${m.url || m.path || m.source || "unknown"}`);
  });' "$MARKETPLACE" 2>/dev/null) || existing=""
[ -n "$existing" ] || existing="none"

case "$existing" in
  none)
    info "Adding marketplace..."
    dim "claude plugin marketplace add $SOURCE"
    if ! claude plugin marketplace add "$SOURCE"; then
      error "Could not add the marketplace."
      dim "If a '$MARKETPLACE' marketplace is already registered, check where from with: claude plugin marketplace list"
      exit 1
    fi
    ;;
  "repo:${REPO}#"*)
    current_ref="${existing##*#}"
    info "Marketplace already added from ${REPO} (${current_ref:-default branch})"
    if [ "${current_ref:-main}" != "$REF" ]; then
      dim "It follows ${current_ref:-main}, not ${REF}. That's fine; keep it, or switch later by"
      dim "removing and re-adding it (removing uninstalls its plugins and their settings)."
    fi
    info "Refreshing the marketplace catalog..."
    if ! claude plugin marketplace update "$MARKETPLACE" >/dev/null 2>&1; then
      warn "Could not refresh the catalog, so updates may be missed. Try: claude plugin marketplace update $MARKETPLACE"
    fi
    ;;
  *midnightntwrk.expert*)
    error "The '$MARKETPLACE' marketplace is registered from https://midnightntwrk.expert, which no longer gets updates."
    dim "To move to $SOURCE:"
    dim "  1. Note which plugins you use: claude plugin list"
    dim "  2. claude plugin marketplace remove $MARKETPLACE"
    dim "     (this uninstalls its plugins and deletes their saved settings)"
    dim "  3. Run this installer again."
    exit 1
    ;;
  *)
    error "A '$MARKETPLACE' marketplace is already registered from somewhere else: ${existing#*:}"
    dim "This installer won't replace it. To use $SOURCE, remove it first with"
    dim "claude plugin marketplace remove $MARKETPLACE (this uninstalls its plugins and their settings)."
    exit 1
    ;;
esac
echo ""

# ---------------------------------------------------------------------------
# Install plugins
# ---------------------------------------------------------------------------

PLUGINS=(
  midnight-expert
  compact-core
  compact-examples
  core-concepts
  midnight-plugin-utils
  midnight-tooling
  midnight-verify
  midnight-cq
  midnight-wallet
  midnight-fact-check
  compact-cli-dev
  midnight-dapp-dev
  midnight-status-codes
  proof-server
  midnight-indexer
  midnight-node
  midnight-cast
)

# Plugins already installed for the user from this marketplace. `plugin install` leaves
# those alone, so they go through `plugin update` instead.
installed=$(claude plugin list --json 2>/dev/null | node -e '
  let s = ""; process.stdin.on("data", (d) => (s += d)).on("end", () => {
    let list = []; try { list = JSON.parse(s); } catch {}
    for (const p of Array.isArray(list) ? list : [])
      if (p.scope === "user" && String(p.id).endsWith("@" + process.argv[1])) console.log(p.id.split("@")[0]);
  });' "$MARKETPLACE" 2>/dev/null) || installed=""

info "Installing or updating ${#PLUGINS[@]} plugins for your user..."
echo ""

failed=0
for plugin in "${PLUGINS[@]}"; do
  if grep -qx "$plugin" <<< "$installed"; then
    printf "  Updating ${BOLD}%s${RESET}... " "$plugin"
    if out=$(claude plugin update --scope user --json "${plugin}@${MARKETPLACE}" 2>&1); then
      result=$(printf '%s' "$out" | node -e '
        let s = ""; process.stdin.on("data", (d) => (s += d)).on("end", () => {
          let r = {}; try { r = JSON.parse(s.trim().split("\n").pop()); } catch {}
          if (r.updateOutcome === "up_to_date") console.log(`up to date (${r.newVersion})`);
          else if (r.oldVersion && r.newVersion && r.oldVersion !== r.newVersion) console.log(`updated ${r.oldVersion} -> ${r.newVersion}`);
          else console.log("done");
        });' 2>/dev/null) || result="done"
      printf "${GREEN}%s${RESET}\n" "$result"
    else
      printf "${YELLOW}failed${RESET}\n"
      dim "$(printf '%s' "$out" | tail -1)"
      failed=$((failed + 1))
    fi
  else
    printf "  Installing ${BOLD}%s${RESET}... " "$plugin"
    if out=$(claude plugin install --scope user "${plugin}@${MARKETPLACE}" 2>&1); then
      printf "${GREEN}installed${RESET}\n"
    else
      printf "${YELLOW}failed${RESET}\n"
      dim "$(printf '%s' "$out" | tail -1)"
      failed=$((failed + 1))
    fi
  fi
done
echo ""

# ---------------------------------------------------------------------------
# Done
# ---------------------------------------------------------------------------

if [ "$failed" -gt 0 ]; then
  warn "$failed plugin(s) didn't install or update. Run this installer again, or install them one by one with:"
  dim "claude plugin install --scope user <plugin>@${MARKETPLACE}"
else
  info "Installation complete!"
fi
echo ""

printf "  ${BOLD}1.${RESET} Restart Claude Code (or run ${GREEN}/reload-plugins${RESET} in a running session)\n"
printf "  ${BOLD}2.${RESET} Run ${GREEN}/midnight-expert:doctor${RESET} to check your setup\n"
printf "  ${BOLD}3.${RESET} To pick up new versions later, run this installer again, or run\n"
printf "     ${GREEN}claude plugin marketplace update ${MARKETPLACE}${RESET} and then, for each plugin,\n"
printf "     ${GREEN}claude plugin update --scope user <plugin>@${MARKETPLACE}${RESET}\n"
printf "\n"
dim "Marketplace: $SOURCE"
dim "GitHub: $GITHUB_URL"
printf "\n"
