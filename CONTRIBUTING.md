# Contributing

We welcome your contributions to the Midnight network! By contributing, you'll play a vital role in shaping the future of a blockchain focused on data privacy.

## Developer Certificate of Origin

We accept contributions under the [Developer Certificate of Origin (DCO)](https://developercertificate.org/).
By signing off a commit, you certify that you wrote the change or otherwise have the right to submit it
under the project's license (Apache-2.0).

Sign off every commit by adding the `-s` flag:

```bash
git commit -s -m "your commit message"
```

This appends a `Signed-off-by` line, which must match the commit author:

```
Signed-off-by: Jane Doe <jane@example.com>
```

If you forget, amend your latest commit with `git commit --amend -s`, or sign off every commit on your
branch with `git rebase --signoff main` before requesting review.

## Getting Started

* **Review Existing Contributions and Issues:** Before submitting, please check if a similar issue or feature request already exists by searching our issue tracker.
* **Understand the Project:** Familiarize yourself with Midnight's architecture, technology, and coding standards. You can find relevant information in our litepaper.
* **Set up Your Development Environment:** Ensure you have the necessary tools and dependencies installed. See our developer [documentation](https://docs.midnight.network/) for detailed instructions.

## Submitting Issues

Use one of the [templates] to submit an issue to the Project Board. The Midnight team or a community member will address it if it's relevant.
Ensure the title is a clear summary of the requirement and provides enough context.

**Issue Types:**

* **Bug Report:** Provide detailed information about the issue, including steps to reproduce it, expected behavior, and actual behavior, screenshots, or any other relevant information.
* **Documentation Improvement:** Clearly describe the improvement requested for existing content and/or raise missing areas of documentation and provide details for what should be included.
* **Feature Request:** Clearly describe your feature, its benefits, and most importantly, the expected outcome. This helps us analyze the proposed solution and develop alternatives.
* **Enhancement:** (WIP)

## Code Contribution Process

* **Pull Requests:** Code contributions are submitted via Pull Requests.
* **Fork the Repository:** Create your own fork of the Midnight repository.
* **Create a Branch:** Make your changes in a separate branch,
  prefixed with a short name moniker (e.g. `jill-my-feature`).
* **Follow Coding Standards:** Adhere to the coding style guides specified in our documentation.
* **Write Tests:** Include unit tests and integration tests to cover your changes.
* **Commit Messages:** Write clear and concise commit messages.
* **Submit Pull Request:** Submit your pull request to the appropriate branch in the main repository.
* **Please do not `--force` pushes** - doing so means that reviewers will have to re-review all
  commits in the PR rather than commits since last review.
* **Code Review:** All pull requests undergo code review by project maintainers.
  Be prepared to address feedback from reviewers.

### Plugin versions

Claude Code only offers an update when a plugin's version changes, so every PR that changes files under
`plugins/<name>/` must bump `version` in `plugins/<name>/.claude-plugin/plugin.json` and add a `CHANGELOG.md`
entry. The **Version Bump** check enforces the version bump (not the CHANGELOG entry). It skips PRs opened by
bots, and maintainers can add the `skip-version-bump` label to skip it on any other PR that shouldn't bump.

### How releases work

Users install from the `stable` branch (`midnightntwrk/midnight-expert#stable`), not from `main`. The **Promote stable**
workflow runs daily and fast-forwards `stable` to the newest commit on `main` that is at least 4 days old and passed
**Validate Plugins**. The 4 days give people on `main` time to catch problems before everyone else gets them.

- Your change reaches users about 4 days after it merges, if you bumped the plugin's version.
- For an urgent fix, a maintainer runs **Promote stable** by hand with the commit's SHA. That skips the 4 days, but
  the commit must be on `main` and have passed Validate Plugins.
- Run it with **dry run** ticked to see which commit would go out and which plugin versions change, without moving
  anything.
- Nobody pushes to `stable` directly. The workflow only fast-forwards it, with a GitHub App token, and a ruleset
  blocks every other update.

## Requirements for Acceptable Contributions:

* **Coding Standards:** Code must adhere to the coding style guides defined in our documentation
* **Testing:** New functionality must include corresponding unit tests and integration tests.
* **Documentation:** Code changes should be accompanied by proposed relevant documentation updates.
* **License:** All contributions are licensed under the project's license (Apache-2.0).
  Where possible all files should have this license header:

```ts
// This file is part of <REPLACE WITH REPOSITORY NAME>.
// Copyright (C) Midnight Foundation
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// You may not use this file except in compliance with the License.
// You may obtain a copy of the License at
//
//	https://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.
```

Where this is not possible, a copy of the Apache 2.0 or the repository's top-level LICENSE file in the same directory is required

## Support and Communication:

Ask anything about Midnight! We're here to help. Connect with us on [Discord](https://discord.com/invite/midnightnetwork), [Telegram](https://t.me/Midnight_Network_Official), and [X](https://x.com/MidnightNtwrk) and Join the Community to stay updated and engage with other Midnight enthusiasts.

We appreciate your contributions!
