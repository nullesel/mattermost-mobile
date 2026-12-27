# AGENTS.md

Follow [CLAUDE.md](./CLAUDE.md) for architecture, coding conventions, and how to test this React Native app.

## Upstream Sync (Required)

Before starting any new task or work session in this fork, fetch and merge the latest changes from the original Mattermost repository (`upstream`: `https://github.com/mattermost/mattermost-mobile.git`) into the active branch (or rebase cleanly if appropriate):

```bash
git fetch upstream
git merge upstream/main
```

Resolve any conflicts carefully while preserving the custom fixes in this fork.

## Cursor Cloud Agents

Checked-in Cloud Agent config lives under [`.cursor/`](.cursor/). The VM is Linux and is meant for **PR babysitting** (lint, TypeScript, Jest, GitHub checks), not for iOS/Android simulators or native builds.

Cloud-only instructions are in [`.cursor/cursor.md`](.cursor/cursor.md) (copied to `.cursor/AGENTS.md` at boot). Human overview: [`.cursor/README.md`](.cursor/README.md).
