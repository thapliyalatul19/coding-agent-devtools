---
description: Review inventory once, then decide on each changed extension.
argument-hint: "[--global]"
allowed-tools: Bash(node "${CLAUDE_PLUGIN_ROOT}/dist/cli.js" *), AskUserQuestion
---
Run `node "${CLAUDE_PLUGIN_ROOT}/dist/cli.js" review --no-color`, preserving --global and the project.
With no lock, show the inventory before offering **Save reviewed list** and **Cancel**. Saving writes
agent-lock.json and local text snapshots; name both locations. Only after that choice run `lock`.
Cancel writes nothing. Preserve --no-snapshot if requested.

With a lock, show only changes from `diff --json`. Present each item separately with its name,
version/hash change and risk findings. Offer **Accept this item**, **Keep pending**, **Done**.
Accept runs `accept <exact-id>` for that returned ID only, preserving scope and --no-snapshot.
Never use --all or rebuild the lock to accept a single item. Re-read diff after each acceptance;
only pending changes remain. Keep pending and Done write nothing. The person need not type IDs.
Repeat the lockfile to commit and the private cache location from the result.
