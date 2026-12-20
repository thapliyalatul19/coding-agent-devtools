import {
  shortLabel
} from "./chunk-YLMLG57X.js";
import {
  enforceRetention
} from "./chunk-PVFNZYWP.js";
import {
  takeBaseline
} from "./chunk-GKDAEDM5.js";
import {
  assertLegacyIgnoreSafe
} from "./chunk-ZWS3H3M5.js";
import {
  Store
} from "./chunk-QAH254GK.js";
import {
  findProjectRoot,
  isDirectory,
  isTooBroad
} from "./chunk-GLARKLOL.js";

// src/hook.ts
import { resolve } from "node:path";
function parseHookInput(text) {
  const t = text.replace(/^\uFEFF/, "").trim();
  if (!t) return void 0;
  try {
    const v = JSON.parse(t);
    return v && typeof v === "object" && !Array.isArray(v) ? v : void 0;
  } catch {
    return void 0;
  }
}
function str(v) {
  return typeof v === "string" && v ? v : void 0;
}
function detectAgent(agent, input, env) {
  if (agent !== "auto") return agent;
  if (env.CLAUDE_PROJECT_DIR || str(input.prompt_id)) return "claude-code";
  return "codex";
}
var CHANGING_TOOLS = /^(Bash|Edit|Write|MultiEdit|NotebookEdit|PowerShell|apply_patch|shell|exec_command|unified_exec)$/;
function hookLabel(input, root) {
  if (input.hook_event_name === "UserPromptSubmit") return shortLabel(`prompt: ${str(input.prompt) ?? ""}`, 70);
  const tool = str(input.tool_name) ?? "tool";
  const ti = input.tool_input && typeof input.tool_input === "object" ? input.tool_input : {};
  const cmd = Array.isArray(ti.command) ? ti.command.map(String).join(" ") : str(ti.command) ?? str(ti.cmd);
  let what = cmd && cmd.startsWith("*** Begin Patch") ? "patch" : cmd ?? str(ti.file_path) ?? str(ti.notebook_path) ?? str(ti.path) ?? "";
  if (root) {
    const prefix = root.replace(/\\/g, "/").replace(/\/$/, "") + "/";
    const normalized = what.replace(/\\/g, "/");
    if (normalized.startsWith(prefix)) what = normalized.slice(prefix.length);
  }
  return shortLabel(`turn start (${what ? `${tool}: ${what}` : tool})`, 70);
}
function runHook(input, o) {
  if (/^(1|true|yes)$/i.test(o.env.AGENT_DIFF_REVIEW_DISABLE ?? "")) return { action: "skip", reason: "AGENT_DIFF_REVIEW_DISABLE is set" };
  if (!input) return { action: "skip", reason: "no hook input on stdin" };
  const event = str(input.hook_event_name) ?? (input.tool_name ? "PreToolUse" : "");
  if (event !== "UserPromptSubmit" && event !== "PreToolUse") return { action: "skip", reason: `event ${event || "(none)"} is not handled` };
  if (event === "PreToolUse" && !CHANGING_TOOLS.test(str(input.tool_name) ?? "")) return { action: "skip", reason: `tool ${str(input.tool_name) ?? "(none)"} does not change files` };
  const agent = detectAgent(o.agent, input, o.env);
  const start = agent === "claude-code" ? o.env.CLAUDE_PROJECT_DIR || str(input.cwd) : str(input.cwd);
  if (!start || !isDirectory(start)) return { action: "skip", reason: "no project folder in the hook input" };
  const root = findProjectRoot(resolve(start));
  if (isTooBroad(root)) return { action: "skip", reason: `${root} is a home or drive root; not saving a baseline of it`, project: root };
  const store = new Store(root, o.storeRoot);
  try {
    assertLegacyIgnoreSafe(root);
    const session = str(input.session_id);
    const turn = str(input.turn_id) ?? str(input.prompt_id);
    const label = hookLabel(input, root);
    const res = store.withLock(() => {
      if (event === "UserPromptSubmit" && turn && session && store.core.readTurns().some((t) => !t.restore && t.turn === turn && t.session === session)) {
        return { action: "unchanged", project: root };
      }
      if (event === "PreToolUse") {
        const idx = store.readIndex();
        const known = turn ? idx.some((b2) => b2.turn === turn && b2.session === session) : idx.some((b2) => b2.session === session);
        if (known) return { action: "unchanged", project: root };
      }
      const b = takeBaseline(root, store, { source: agent, kind: "prompt", label, session, turn, limits: o.limits });
      return { action: "baseline", id: b.id, project: root };
    }, 4e3);
    if (res.action === "baseline") enforceRetention(store.core, { keep: o.keep });
    return res;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    store.logError(msg);
    return { action: "skip", reason: msg, project: root };
  }
}

export {
  parseHookInput,
  detectAgent,
  CHANGING_TOOLS,
  hookLabel,
  runHook
};
