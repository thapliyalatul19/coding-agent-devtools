// src/install.ts
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
var NPX = `node "${fileURLToPath(new URL("./cli.js", import.meta.url))}"`;
var CLAUDE_MATCHER = "Bash|Edit|Write|MultiEdit|NotebookEdit|PowerShell";
var CODEX_MATCHER = "^(Bash|apply_patch)$";
function defaultCommand(agent) {
  return `${NPX} hook --agent ${agent}`;
}
function codexHome(env = process.env) {
  return env.CODEX_HOME ? resolve(env.CODEX_HOME) : join(homedir(), ".codex");
}
function ourHooks(agent, command = defaultCommand(agent)) {
  const h = () => [{ type: "command", command, timeout: 30 }];
  return {
    hooks: {
      UserPromptSubmit: [{ hooks: h() }],
      PreToolUse: [{ matcher: agent === "codex" ? CODEX_MATCHER : CLAUDE_MATCHER, hooks: h() }]
    }
  };
}
function ownedCommand(command) {
  if (typeof command !== "string") return false;
  if (/^npx(?:\.cmd)?(?:\s+-y)?\s+agent-diff-review(?:@[\w.+-]+)?\s+hook(?:\s|$)/.test(command)) return true;
  const m = /^node(?:\.exe)?\s+(?:"([^"]+)"|'([^']+)'|(\S+))\s+hook(?:\s|$)/.exec(command);
  if (!m) return false;
  const path = (m[1] || m[2] || m[3]).replace(/\\/g, "/");
  return /\/(?:agent-diff-review|thapliyalatul19\.agent-diff-review-[^/]+)\/dist\/cli\.js$/.test(path) || path === fileURLToPath(new URL("./cli.js", import.meta.url)).replace(/\\/g, "/");
}
function isOurGroup(g) {
  return Array.isArray(g?.hooks) && g.hooks.some((h) => ownedCommand(h?.command));
}
function mergeHooks(existing, ours) {
  const merged = JSON.parse(JSON.stringify(existing ?? {}));
  merged.hooks = merged.hooks && typeof merged.hooks === "object" && !Array.isArray(merged.hooks) ? merged.hooks : {};
  const added = [];
  for (const [event, groups] of Object.entries(ours.hooks ?? {})) {
    const cur = Array.isArray(merged.hooks[event]) ? merged.hooks[event] : [];
    if (cur.some(isOurGroup)) {
      const replacement = groups[0]?.hooks?.[0]?.command;
      if (replacement) {
        for (const g of cur) for (const h of g.hooks ?? []) if (ownedCommand(h.command) && h.command !== replacement) {
          h.command = replacement;
          if (!added.includes(event)) added.push(event);
        }
      }
      merged.hooks[event] = cur;
      continue;
    }
    merged.hooks[event] = [...cur, ...groups];
    added.push(event);
  }
  return { merged, added };
}
function removeOurHooks(existing) {
  const merged = JSON.parse(JSON.stringify(existing ?? {}));
  let removed = 0;
  for (const [event, groups] of Object.entries(merged.hooks ?? {})) {
    if (!Array.isArray(groups)) continue;
    const keep = groups.flatMap((g) => {
      if (!isOurGroup(g)) return [g];
      const hooks = (g.hooks ?? []).filter((h) => !ownedCommand(h.command));
      removed++;
      return hooks.length ? [{ ...g, hooks }] : [];
    });
    if (keep.length) merged.hooks[event] = keep;
    else delete merged.hooks[event];
  }
  if (merged.hooks && Object.keys(merged.hooks).length === 0) delete merged.hooks;
  return { merged, removed };
}
function codexNotes(home) {
  const p = join(home, "config.toml");
  let text = "";
  try {
    text = readFileSync(p, "utf8");
  } catch {
    return [];
  }
  const out = [];
  const features = /^\s*\[features\]\s*$([\s\S]*?)(?=^\s*\[|$(?![\s\S]))/m.exec(text);
  if (features && /^\s*(codex_)?hooks\s*=\s*false/m.test(features[1])) out.push("config.toml turns hooks off ([features] hooks = false). Remove that line or the hooks will not run.");
  return out;
}
function installHooks(o) {
  const existed = existsSync(o.path);
  let existing = {};
  if (existed) {
    const text = readFileSync(o.path, "utf8");
    try {
      existing = text.trim() ? JSON.parse(text) : {};
    } catch {
      throw new Error(`${o.path} is not valid JSON; fix it by hand first (nothing was changed)`);
    }
    if (!existing || typeof existing !== "object" || Array.isArray(existing)) throw new Error(`${o.path} does not hold a JSON object; nothing was changed`);
  }
  const r = o.remove ? { ...removeOurHooks(existing), added: [] } : { ...mergeHooks(existing, ourHooks(o.agent, o.command)), removed: 0 };
  const changed = o.remove ? r.removed > 0 : r.added.length > 0;
  const res = {
    agent: o.agent,
    path: o.path,
    existed,
    wrote: false,
    added: r.added,
    removed: r.removed,
    already: !o.remove && !changed,
    config: r.merged,
    notes: o.notes ?? []
  };
  if (o.write && changed) {
    mkdirSync(dirname(o.path), { recursive: true });
    if (existed) {
      const stamp = (o.now ?? /* @__PURE__ */ new Date()).toISOString().replace(/[-:]/g, "").replace(/\..*$/, "").replace("T", "-");
      res.backup = `${o.path}.bak-${stamp}`;
      copyFileSync(o.path, res.backup);
    }
    writeFileSync(o.path, JSON.stringify(r.merged, null, 2) + "\n");
    res.wrote = true;
  }
  return res;
}

export {
  NPX,
  CLAUDE_MATCHER,
  CODEX_MATCHER,
  defaultCommand,
  codexHome,
  ourHooks,
  isOurGroup,
  mergeHooks,
  removeOurHooks,
  codexNotes,
  installHooks
};
