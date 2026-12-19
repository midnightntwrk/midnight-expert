<p align="center">
  <img src="assets/banner.png" alt="midnight expert" width="100%" />
</p>

**midnight-expert** is a marketplace of [Claude Code plugins](https://docs.anthropic.com/en/docs/claude-code/plugins) for developers building on the [Midnight Network](https://midnight.network/). The plugins help you write and review Compact smart contracts, scaffold and wire up DApp frontends, mechanically verify claims about your code and the SDK, manage the local toolchain and devnet, and look up whichever error code just spoiled your afternoon — all from inside Claude Code, without leaving your editor or stitching together half a dozen browser tabs.

This project extends the Midnight Network with additional developer tooling.

**[Midnight Expert docs](https://docs.midnight.network/ai-integration/midnight-expert)**: what the plugins do and how to use them with the rest of the Midnight docs.

## At a glance

- **17** Plugins
- **104** Skills / Slash commands
- **17** Agents
- **~37,700** Lines of reference documentation
- **~21,800** Lines of example code

## Install

> [!IMPORTANT]
> **Platform support: macOS and Linux.** Midnight Expert is developed and tested on macOS and Linux only. Native Windows (PowerShell, CMD, Git Bash/MSYS2, Cygwin) is **untested and unsupported** — the plugins' hooks and shell scripts assume a POSIX environment and are known to misbehave there (for example, a bare `compact` resolving to the unrelated Windows `compact.exe`, and path/encoding handling breaking under Git Bash).
>
> **Windows users should run everything inside [WSL](https://learn.microsoft.com/windows/wsl/) (WSL2 recommended).** Install a Linux distribution, then install Node.js, the Compact toolchain, Claude Code, and Midnight Expert *inside* the WSL environment — not on the Windows host. Under WSL the plugins behave exactly as they do on native Linux.

### Automatic install for Claude Code

Run this in your terminal and follow the prompts:

```bash
curl -fsSL https://raw.githubusercontent.com/midnightntwrk/midnight-expert/stable/scripts/install.sh | bash
```

The installer checks for Claude Code and Node.js, registers the marketplace from the `stable` branch, and installs all 17 plugins for your user. If you already have the marketplace from the old `midnightntwrk.expert` address, it stops and tells you how to migrate.

### Install from within Claude Code

You can ask Claude itself to handle the install for you. From any session:

> Add the `midnightntwrk/midnight-expert#stable` plugin marketplace, install `midnight-expert@midnight-expert` for my user, and run `/midnight-expert:doctor`.

Or do it manually with the built-in plugin manager:

1. Run `/plugin` to open the plugin manager.
2. Choose **Add marketplace** and paste `midnightntwrk/midnight-expert#stable`.
3. Use **Browse plugins** to pick which plugins from the marketplace you want enabled.

### Install using the Claude CLI

If you prefer working from a terminal, register the marketplace and then install plugins individually:

```bash
claude plugin marketplace add midnightntwrk/midnight-expert#stable
```

Install the meta-plugin first and run its diagnostics to confirm your environment is ready:

```bash
claude plugin install --scope user midnight-expert@midnight-expert
```

```
/midnight-expert:doctor
```

> [!NOTE]
> Slash commands (like `/midnight-expert:doctor`) from a plugin installed mid-session only register after you **restart Claude Code**. Skills and agents activate right away, but the slash-command list is read at startup — if a command isn't found immediately after installing, restart and try again.

> [!IMPORTANT]
> Use `--scope user` to install the plugin **globally for your user** (available in every project), `--scope project` to install only for the current project, or `--scope local` for an unmanaged local install.

> [!TIP]
> The `stable` branch follows `main` **4 days after a change is merged**, once its checks pass. The delay gives the community time for public testing and feedback. If you'd rather live on the bleeding edge, use `midnightntwrk/midnight-expert` (the `main` branch) as your marketplace address instead of `midnightntwrk/midnight-expert#stable`.
>
> Claude Code doesn't update third-party marketplaces on its own by default. To pick up new versions, run these in order. The first refreshes the catalog, and the second updates one plugin, so run it once for each plugin you use:
>
> ```bash
> claude plugin marketplace update midnight-expert
> claude plugin update --scope user compact-core@midnight-expert
> ```
>
> Running the installer again does both for every plugin it installs. You can also turn on auto-update for the marketplace in `/plugin`.

### Migrating from midnightntwrk.expert

Earlier installs used `https://midnightntwrk.expert` as the marketplace address. That site is no longer updated, so those installs are stuck on old plugin versions. Claude Code can't change a marketplace's address in place, so remove it and add it again.

Removing the marketplace also uninstalls its plugins and deletes their saved settings, so note which plugins you use first (`claude plugin list`), then reinstall them from the new address:

```bash
claude plugin marketplace remove midnight-expert
claude plugin marketplace add midnightntwrk/midnight-expert#stable
claude plugin install --scope user midnight-expert@midnight-expert
```

Reinstall any other plugins you had the same way, then run `/midnight-expert:doctor` to check.

## Plugins

You can install any plugin from inside Claude Code with `/plugin`, or from the terminal with `claude plugin install --scope user <plugin>@midnight-expert`.

### Smart Contract Development

<table>
  <thead>
    <tr><th width="60"></th><th>Plugin</th><th>Description</th></tr>
  </thead>
  <tbody>
  <tr>
    <td><img src="plugins/compact-core/assets/mascot.png" /></td>
    <td><strong><a href="plugins/compact-core/">compact-core</a></strong></td>
    <td>Core knowledge for writing Compact — contract structure, data types, ledger declarations, circuits, witnesses, privacy/disclosure rules, tokens, circuit costs, debugging, and code review.<pre lang="bash">claude plugin install --scope user compact-core@midnight-expert</pre></td>
  </tr>
  <tr>
    <td><img src="plugins/compact-examples/assets/mascot.png" /></td>
    <td><strong><a href="plugins/compact-examples/">compact-examples</a></strong></td>
    <td>Compilable Compact examples — beginner contracts, reusable modules, token implementations, and full applications with witnesses and tests, all at <code>pragma language_version 0.28</code>.<pre lang="bash">claude plugin install --scope user compact-examples@midnight-expert</pre></td>
  </tr>
  <tr>
    <td><img src="plugins/compact-cli-dev/assets/mascot.png" /></td>
    <td><strong><a href="plugins/compact-cli-dev/">compact-cli-dev</a></strong></td>
    <td>Scaffold and develop Oclif CLIs for Compact contracts — wallet management, contract deployment, devnet control, plus an agent for ongoing CLI work.<pre lang="bash">claude plugin install --scope user compact-cli-dev@midnight-expert</pre></td>
  </tr>
  </tbody>
</table>
### DApp Development

<table>
  <thead>
    <tr><th width="60"></th><th>Plugin</th><th>Description</th></tr>
  </thead>
  <tbody>
  <tr>
    <td><img src="plugins/midnight-dapp-dev/assets/mascot.png" /></td>
    <td><strong><a href="plugins/midnight-dapp-dev/">midnight-dapp-dev</a></strong></td>
    <td>Scaffold and build Midnight DApp frontends — Vite + React 19 + shadcn + Tailwind v4 templates, wallet integration, provider architecture, and a development agent for ongoing UI work.<pre lang="bash">claude plugin install --scope user midnight-dapp-dev@midnight-expert</pre></td>
  </tr>
  </tbody>
</table>
### Testing & Code Quality

<table>
  <thead>
    <tr><th width="60"></th><th>Plugin</th><th>Description</th></tr>
  </thead>
  <tbody>
  <tr>
    <td><img src="plugins/midnight-cq/assets/mascot.png" /></td>
    <td><strong><a href="plugins/midnight-cq/">midnight-cq</a></strong></td>
    <td>Code quality tooling for Midnight projects — linting, formatting, type checking, contract/DApp/ledger/wallet testing, Git hooks, and CI workflows.<pre lang="bash">claude plugin install --scope user midnight-cq@midnight-expert</pre></td>
  </tr>
  <tr>
    <td><img src="plugins/midnight-verify/assets/mascot.png" /></td>
    <td><strong><a href="plugins/midnight-verify/">midnight-verify</a></strong></td>
    <td>Verification framework for Midnight claims — compile + execute Compact, type-check SDK code, run ZKIR through the WASM checker, cross-check witness implementations, and inspect compiler/ledger/wallet source. Multi-agent pipeline behind <code>/verify</code>.<pre lang="bash">claude plugin install --scope user midnight-verify@midnight-expert</pre></td>
  </tr>
  <tr>
    <td><img src="plugins/midnight-fact-check/assets/mascot.png" /></td>
    <td><strong><a href="plugins/midnight-fact-check/">midnight-fact-check</a></strong></td>
    <td>Fact-checking pipeline for Midnight content — extracts testable claims from markdown, code, PDFs, URLs or GitHub repos, classifies them by domain, verifies each via <code>midnight-verify</code>, and produces structured reports.<pre lang="bash">claude plugin install --scope user midnight-fact-check@midnight-expert</pre></td>
  </tr>
  </tbody>
</table>
### Toolchain & Infrastructure

<table>
  <thead>
    <tr><th width="60"></th><th>Plugin</th><th>Description</th></tr>
  </thead>
  <tbody>
  <tr>
    <td><img src="plugins/midnight-tooling/assets/mascot.png" /></td>
    <td><strong><a href="plugins/midnight-tooling/">midnight-tooling</a></strong></td>
    <td>Install, configure, and manage the Compact CLI, the local devnet (node, indexer, proof server), compiler version switching, diagnostics, and ecosystem release notes.<pre lang="bash">claude plugin install --scope user midnight-tooling@midnight-expert</pre></td>
  </tr>
  <tr>
    <td><img src="plugins/midnight-wallet/assets/mascot.png" /></td>
    <td><strong><a href="plugins/midnight-wallet/">midnight-wallet</a></strong></td>
    <td>Wallet SDK reference, test-wallet management patterns, and SDK regression checking for Midnight Network development.<pre lang="bash">claude plugin install --scope user midnight-wallet@midnight-expert</pre></td>
  </tr>
  <tr>
    <td><img src="plugins/midnight-status-codes/assets/mascot.png" /></td>
    <td><strong><a href="plugins/midnight-status-codes/">midnight-status-codes</a></strong></td>
    <td>Catalog and lookup for every Midnight error code, status code, and tagged error across the node, ledger, indexer, wallet, SDK, compiler, proof server, and DApp connector.<pre lang="bash">claude plugin install --scope user midnight-status-codes@midnight-expert</pre></td>
  </tr>
  </tbody>
</table>
### Knowledge & Education

<table>
  <thead>
    <tr><th width="60"></th><th>Plugin</th><th>Description</th></tr>
  </thead>
  <tbody>
  <tr>
    <td><img src="plugins/core-concepts/assets/mascot.png" /></td>
    <td><strong><a href="plugins/core-concepts/">core-concepts</a></strong></td>
    <td>Conceptual foundations for the Midnight Network — architecture, data models, privacy patterns, protocols (Kachina, Zswap), tokenomics, and zero-knowledge proofs.<pre lang="bash">claude plugin install --scope user core-concepts@midnight-expert</pre></td>
  </tr>
  </tbody>
</table>
### Network & Component References

<table>
  <thead>
    <tr><th width="60"></th><th>Plugin</th><th>Description</th></tr>
  </thead>
  <tbody>
  <tr>
    <td><img src="plugins/proof-server/assets/mascot.png" /></td>
    <td><strong><a href="plugins/proof-server/">proof-server</a></strong></td>
    <td>Deep reference for the Midnight proof server — internals, HTTP API, configuration, and operations.<pre lang="bash">claude plugin install --scope user proof-server@midnight-expert</pre></td>
  </tr>
  <tr>
    <td><img src="plugins/midnight-indexer/assets/mascot.png" /></td>
    <td><strong><a href="plugins/midnight-indexer/">midnight-indexer</a></strong></td>
    <td>Reference for the Midnight indexer — architecture, GraphQL API, and data model.<pre lang="bash">claude plugin install --scope user midnight-indexer@midnight-expert</pre></td>
  </tr>
  <tr>
    <td><img src="plugins/midnight-node/assets/mascot.png" /></td>
    <td><strong><a href="plugins/midnight-node/">midnight-node</a></strong></td>
    <td>Reference for the Midnight Substrate node — pallets, RPC, and governance.<pre lang="bash">claude plugin install --scope user midnight-node@midnight-expert</pre></td>
  </tr>
  <tr>
    <td></td>
    <td><strong><a href="plugins/midnight-cast/">midnight-cast</a></strong></td>
    <td>Live-network diagnosis through the read-only midnight-cast MCP server — network health and versions, error decoding, transactions, contracts, DUST, wallet readiness, and working code from Midnight's official examples.<pre lang="bash">claude plugin install --scope user midnight-cast@midnight-expert</pre></td>
  </tr>
  </tbody>
</table>
### Meta

<table>
  <thead>
    <tr><th width="60"></th><th>Plugin</th><th>Description</th></tr>
  </thead>
  <tbody>
  <tr>
    <td><img src="plugins/midnight-expert/assets/mascot.png" /></td>
    <td><strong><a href="plugins/midnight-expert/">midnight-expert</a></strong></td>
    <td>Ecosystem diagnostics — health-checks plugin installation, MCP server connectivity, external CLI tools, cross-plugin references, and NPM registry access in one report.<pre lang="bash">claude plugin install --scope user midnight-expert@midnight-expert</pre></td>
  </tr>
  <tr>
    <td><img src="plugins/midnight-plugin-utils/assets/mascot.png" /></td>
    <td><strong><a href="plugins/midnight-plugin-utils/">midnight-plugin-utils</a></strong></td>
    <td>Audits and resolves Claude plugin dependencies — validates installed plugins against <code>extends-plugin.json</code> declarations and resolves install paths with fuzzy matching.<pre lang="bash">claude plugin install --scope user midnight-plugin-utils@midnight-expert</pre></td>
  </tr>
  </tbody>
</table>
## Example Prompts

Most of the time you don't need to remember a slash command — once a plugin is installed, its skills activate based on what you're asking for. A few starting points:

- "Is my local Midnight proof server healthy, and is the indexer caught up to the node?"
- "Review `contracts/Report.compact` for potential privacy leaks before I push."
- "Why is my proof generation failing with status code `0x4b`?"
- "Scaffold a Vite + React DApp wired to my counter contract and connect it to the Lace wallet."
- "Fact-check this Midnight blog post against the current SDK and tell me what's drifted."
- "Set up `alice`, `bob`, and `charlie` as funded test wallets on the local devnet, with DUST registered for each."
- "Compile `MyToken.compact`, simulate a mint + transfer + burn, and show me the resulting ledger state."
- "Write a Compact contract for a sealed-bid voting system and walk me through the disclosure rules."
- "I'm getting `Implicit disclosure of witness value` — what does that mean and how do I fix it?"

Slash commands are also available when you want to invoke a specific workflow directly:

```
/midnight-verify:verify "Compact tuples are 0-indexed"
/midnight-tooling:devnet start
/midnight-status-codes:lookup 0x4b
/midnight-fact-check:check path/to/article.md
/midnight-expert:doctor
```

## License

Licensed under the [Apache License, Version 2.0](LICENSE).
Copyright (c) 2026 Midnight Foundation and contributors.
See [NOTICE](NOTICE) for attributions, including third-party code under the MIT License.

Originally created by Aaron Bassett.
