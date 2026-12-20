---
name: agent-lockfile
description: "Review which Claude Code, Codex or Cursor skills, plugins and MCP servers changed since the last review. Use when the user asks what changed in their agent setup, whether an updated skill or MCP server is safe to accept, or wants a lockfile of agent extensions with versions and hashes."
---

# Agent Lockfile

This skill drives the `agent-lockfile` command-line tool. The tool is a separate, open-source program that the
user installs themselves; this plugin ships instructions only and runs nothing on its own. Every command
below goes through Claude Code's normal permission prompt.

## Before the first command

Check that the tool is present by asking it for its version (`agent-lockfile --version`). If the command is not
found, stop and tell the user: the tool is not installed, and its install instructions are at
https://github.com/thapliyalatul19/coding-agent-devtools/tree/main/tools/agent-lockfile#install . Do not install it for them and do not look for another copy.

## What to do

Run `agent-lockfile review --no-color`, preserving --global and the project.
With no lock, show the inventory before offering **Save reviewed list** and **Cancel**. Saving writes
agent-lock.json and local text snapshots; name both locations. Only after that choice run `lock`.
Cancel writes nothing. Preserve --no-snapshot if requested.

With a lock, show only changes from `diff --json`. Present each item separately with its name,
version/hash change and risk findings. Offer **Accept this item**, **Keep pending**, **Done**.
Accept runs `accept <exact-id>` for that returned ID only, preserving scope and --no-snapshot.
Never use --all or rebuild the lock to accept a single item. Re-read diff after each acceptance;
only pending changes remain. Keep pending and Done write nothing. The person need not type IDs.
Repeat the lockfile to commit and the private cache location from the result.

## More

Source, privacy notes, known limits and uninstall steps: https://github.com/thapliyalatul19/coding-agent-devtools/tree/main/tools/agent-lockfile
