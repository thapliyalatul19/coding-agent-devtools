import {
  DEFAULT_STORE_BYTES,
  enforceRetention
} from "./chunk-PVFNZYWP.js";
import {
  takeSnapshot
} from "./chunk-4QJIF4C7.js";
import {
  findProjectRoot,
  isDirectory,
  isTooBroad
} from "./chunk-GLARKLOL.js";
import {
  Store,
  projectKey,
  sha256
} from "./chunk-EYEKMRHZ.js";
import "./chunk-SC5RDWJ3.js";

// ../codex-undo/src/hook.ts
import { resolve, sep } from "node:path";

// ../codex-undo/src/redact.ts
var SECRET_NAME = "[A-Za-z_][A-Za-z0-9_]*(?:KEY|TOKEN|SECRET|PASS(?:WORD)?|PWD|AUTH|CREDENTIALS?|COOKIE)[A-Za-z0-9_]*";
function redact(s) {
  return s.replace(new RegExp(`\\b(${SECRET_NAME})(\\s*[=:]\\s*)("[^"]*"|'[^']*'|\\S+)`, "gi"), "$1$2[redacted]").replace(/(--?(?:password|passwd|pass|token|secret|api[-_]?key|auth|key)(?:=|\s+))("[^"]*"|'[^']*'|\S+)/gi, "$1[redacted]").replace(/\b(Bearer|Basic|token)\s+[A-Za-z0-9._~+/=-]{8,}/gi, "$1 [redacted]").replace(/(:\/\/[^/\s:@]+:)[^/\s@]+@/g, "$1[redacted]@").replace(/(?=[A-Za-z0-9_+=-]*\d)(?=[A-Za-z0-9_+=-]*[A-Za-z])[A-Za-z0-9_+=-]{32,}/g, "[redacted]");
}
function shortLabel(s, max = 80) {
  const one = redact(String(s ?? "")).replace(/\s+/g, " ").trim();
  return one.length > max ? one.slice(0, max - 1) + "\u2026" : one;
}

// ../codex-undo/src/hook.ts
function str(v) {
  return typeof v === "string" && v ? v : void 0;
}
function detectAgent(agent, input, env) {
  if (agent !== "auto") return agent;
  const transcript = str(input.transcript_path)?.replace(/\\/g, "/");
  if (env.CLAUDE_PROJECT_DIR || str(input.prompt_id) || transcript?.includes("/.claude/projects/")) return "claude-code";
  if (str(input.turn_id) || ["apply_patch", "exec_command", "shell_command"].includes(String(input.tool_name))) return "codex";
  return "unknown";
}
function patchFiles(patch) {
  const out = [];
  for (const m of patch.matchAll(/^\*\*\* (?:Add|Update|Delete) File: (.+)$/gm)) out.push(m[1].trim());
  for (const m of patch.matchAll(/^\*\*\* Move to: (.+)$/gm)) out.push(m[1].trim());
  return out;
}
function hookLabel(input, root) {
  if (input.hook_event_name === "UserPromptSubmit") return shortLabel(`prompt: ${str(input.prompt) ?? ""}`, 70);
  const tool = str(input.tool_name) ?? "tool";
  const ti = input.tool_input && typeof input.tool_input === "object" ? input.tool_input : {};
  let what = "";
  const cmd = Array.isArray(ti.command) ? ti.command.map(String).join(" ") : str(ti.command) ?? str(ti.cmd);
  if (cmd && (tool === "apply_patch" || cmd.startsWith("*** Begin Patch"))) {
    const files = patchFiles(cmd);
    what = files.length ? files.join(", ") : "patch";
  } else if (cmd) what = cmd;
  else what = str(ti.file_path) ?? str(ti.notebook_path) ?? str(ti.path) ?? "";
  if (root) what = what.split(root + sep).join("");
  return shortLabel(what ? `${tool}: ${what}` : tool, 70);
}
function runHook(input, o) {
  if (/^(1|true|yes)$/i.test(o.env.CODEX_UNDO_DISABLE ?? "")) return { action: "skip", reason: "CODEX_UNDO_DISABLE is set" };
  if (!input) return { action: "skip", reason: "no hook input on stdin" };
  const event = str(input.hook_event_name) ?? (input.tool_name ? "PreToolUse" : "");
  if (event !== "UserPromptSubmit" && event !== "PreToolUse") return { action: "skip", reason: `event ${event || "(none)"} is not handled` };
  const agent = detectAgent(o.agent, input, o.env);
  const start = agent === "claude-code" ? o.env.CLAUDE_PROJECT_DIR || str(input.cwd) : str(input.cwd);
  if (!start || !isDirectory(start)) return { action: "skip", reason: "no project folder in the hook input" };
  const root = findProjectRoot(resolve(start));
  if (isTooBroad(root)) return { action: "skip", reason: `${root} is a home or drive root; not snapshotting it`, project: root };
  const store = new Store(root, o.storeRoot);
  try {
    const turnKey = str(input.turn_id) ?? str(input.prompt_id);
    const session = str(input.session_id);
    const label = hookLabel(input, root);
    const isTurn = event === "UserPromptSubmit";
    const res = store.withLock(() => {
      const snap = takeSnapshot(root, store, {
        source: agent,
        kind: isTurn ? "turn" : "tool",
        label,
        session,
        turn: turnKey,
        limits: o.limits
      });
      store.recordHookObservation({ time: (/* @__PURE__ */ new Date()).toISOString(), source: agent });
      if (!snap.created && !isTurn) store.addNote({ time: (/* @__PURE__ */ new Date()).toISOString(), snap: snap.id, label });
      let turnMarked = false;
      const turns = store.readTurns();
      const known = turnKey ? turns.some((t) => t.turn === turnKey && t.session === session) : false;
      if (isTurn ? !known || !turnKey : turnKey !== void 0 && !known) {
        store.addTurn({ time: (/* @__PURE__ */ new Date()).toISOString(), source: agent, session, turn: turnKey, label: isTurn ? label : `turn start (${label})`, snap: snap.id });
        turnMarked = true;
      }
      return { snap, turnMarked };
    }, 4e3);
    const retention = res.snap.created ? enforceRetention(store, { keep: o.keep, maxBytes: o.maxStoreBytes ?? DEFAULT_STORE_BYTES }) : void 0;
    if (retention && !retention.withinBudget) store.logError("Store budget exceeded by protected newest/redo data; adjust retention or project limits.");
    return {
      action: res.snap.created ? "snapshot" : "unchanged",
      id: res.snap.id,
      turnMarked: res.turnMarked,
      project: root,
      ...retention && !retention.withinBudget ? { reason: "store budget exceeded by protected newest/redo data" } : {}
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    store.logError(msg);
    return { action: "skip", reason: msg, project: root };
  }
}
export {
  Store,
  enforceRetention,
  projectKey,
  runHook,
  sha256,
  takeSnapshot
};
