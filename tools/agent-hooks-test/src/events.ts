// What Claude Code and Codex document about each hook event (checked against
// code.claude.com/docs/en/hooks and the Codex hooks page, Dec 2026).

export type Agent = 'claude' | 'codex';

/** How an event's JSON output expresses a decision. */
export type DecisionStyle = 'pretool' | 'permission' | 'block' | 'none';

export interface EventInfo {
  name: string;
  /** What the matcher is tested against; undefined when the event has no matcher support. */
  matcherField?: string;
  /** Known matcher values, when the set is closed (used by lint). */
  values?: string[];
  /** Can exit code 2 (or a JSON decision) stop the action? */
  canBlock: boolean;
  decision: DecisionStyle;
  /** Default timeout in seconds for command hooks. */
  defaultTimeout: number;
  /** Is the handler's `if` field evaluated on this event? */
  ifField?: boolean;
  /** Exact-match characters are narrower (letters, digits, _ and | only). */
  narrowExact?: boolean;
}

const TOOL = 'tool_name';

export const CLAUDE_EVENTS: EventInfo[] = [
  { name: 'SessionStart', matcherField: 'source', values: ['startup', 'resume', 'clear', 'compact', 'fork'], canBlock: false, decision: 'none', defaultTimeout: 600 },
  { name: 'Setup', matcherField: 'trigger', values: ['init', 'maintenance'], canBlock: false, decision: 'none', defaultTimeout: 600 },
  { name: 'UserPromptSubmit', canBlock: true, decision: 'block', defaultTimeout: 30 },
  { name: 'UserPromptExpansion', matcherField: 'command_name', canBlock: true, decision: 'block', defaultTimeout: 600 },
  { name: 'PreSkillShellCommand', matcherField: TOOL, values: ['Bash', 'PowerShell'], canBlock: true, decision: 'pretool', defaultTimeout: 600, ifField: true },
  { name: 'PreToolUse', matcherField: TOOL, canBlock: true, decision: 'pretool', defaultTimeout: 600, ifField: true },
  { name: 'PermissionRequest', matcherField: TOOL, canBlock: false, decision: 'permission', defaultTimeout: 600, ifField: true },
  { name: 'PermissionDenied', matcherField: TOOL, canBlock: false, decision: 'none', defaultTimeout: 600, ifField: true },
  { name: 'PostToolUse', matcherField: TOOL, canBlock: false, decision: 'block', defaultTimeout: 600, ifField: true },
  { name: 'PostToolUseFailure', matcherField: TOOL, canBlock: false, decision: 'block', defaultTimeout: 600, ifField: true },
  { name: 'PostToolBatch', canBlock: true, decision: 'block', defaultTimeout: 600 },
  { name: 'Notification', matcherField: 'notification_type', values: ['permission_prompt', 'idle_prompt', 'auth_success', 'auth_storage_failure', 'elicitation_dialog', 'elicitation_url_dialog', 'elicitation_complete', 'elicitation_response', 'agent_needs_input', 'agent_completed', 'quota_auto_resume_fired', 'quota_auto_resume_stale', 'quota_auto_resume_disabled', 'plugin_notification'], canBlock: false, decision: 'none', defaultTimeout: 600 },
  { name: 'MessageDisplay', canBlock: false, decision: 'none', defaultTimeout: 10 },
  { name: 'SubagentStart', matcherField: 'agent_type', canBlock: false, decision: 'none', defaultTimeout: 600 },
  { name: 'SubagentStop', matcherField: 'agent_type', canBlock: true, decision: 'block', defaultTimeout: 600 },
  { name: 'TaskCreated', canBlock: true, decision: 'block', defaultTimeout: 600 },
  { name: 'TaskCompleted', canBlock: true, decision: 'block', defaultTimeout: 600 },
  { name: 'Stop', canBlock: true, decision: 'block', defaultTimeout: 600 },
  { name: 'StopFailure', matcherField: 'error', values: ['rate_limit', 'authentication_failed', 'oauth_org_not_allowed', 'account_on_hold', 'billing_error', 'invalid_request', 'model_not_found', 'server_error', 'max_output_tokens', 'cloud_credential_error', 'unknown'], canBlock: false, decision: 'none', defaultTimeout: 600, narrowExact: true },
  { name: 'Interrupt', matcherField: 'source', values: ['user', 'session', 'system'], canBlock: false, decision: 'none', defaultTimeout: 30 },
  { name: 'TeammateIdle', canBlock: true, decision: 'block', defaultTimeout: 600 },
  { name: 'InstructionsLoaded', matcherField: 'load_reason', values: ['session_start', 'nested_traversal', 'path_glob_match', 'include', 'compact'], canBlock: false, decision: 'none', defaultTimeout: 600 },
  { name: 'ConfigChange', matcherField: 'source', values: ['user_settings', 'project_settings', 'local_settings', 'policy_settings', 'skills'], canBlock: true, decision: 'block', defaultTimeout: 600 },
  { name: 'CwdChanged', canBlock: false, decision: 'none', defaultTimeout: 600 },
  { name: 'DirectoryAdded', matcherField: 'source', values: ['slash_command', 'register_repo_root'], canBlock: false, decision: 'none', defaultTimeout: 600 },
  { name: 'FileChanged', matcherField: 'file_path', canBlock: false, decision: 'none', defaultTimeout: 600, narrowExact: true },
  { name: 'WorktreeCreate', canBlock: true, decision: 'none', defaultTimeout: 600 },
  { name: 'WorktreeRemove', canBlock: true, decision: 'none', defaultTimeout: 600 },
  { name: 'PreCompact', matcherField: 'trigger', values: ['manual', 'auto'], canBlock: true, decision: 'block', defaultTimeout: 600 },
  { name: 'PostCompact', matcherField: 'trigger', values: ['manual', 'auto'], canBlock: false, decision: 'none', defaultTimeout: 600 },
  { name: 'PreModelSwitch', matcherField: 'to_model', canBlock: true, decision: 'pretool', defaultTimeout: 30 },
  { name: 'PostModelSwitch', matcherField: 'to_model', canBlock: false, decision: 'none', defaultTimeout: 30 },
  { name: 'Elicitation', matcherField: 'mcp_server_name', canBlock: true, decision: 'none', defaultTimeout: 600 },
  { name: 'ElicitationResult', matcherField: 'mcp_server_name', canBlock: true, decision: 'none', defaultTimeout: 600 },
  { name: 'SessionEnd', matcherField: 'reason', values: ['clear', 'resume', 'logout', 'prompt_input_exit', 'other'], canBlock: false, decision: 'none', defaultTimeout: 1.5 },
];

export const CODEX_EVENTS: EventInfo[] = [
  { name: 'SessionStart', matcherField: 'source', values: ['startup', 'resume', 'clear', 'compact', 'fork'], canBlock: false, decision: 'none', defaultTimeout: 600 },
  { name: 'SubagentStart', matcherField: 'agent_type', canBlock: false, decision: 'none', defaultTimeout: 600 },
  { name: 'PreToolUse', matcherField: TOOL, canBlock: true, decision: 'pretool', defaultTimeout: 600 },
  { name: 'PermissionRequest', matcherField: TOOL, canBlock: false, decision: 'permission', defaultTimeout: 600 },
  { name: 'PostToolUse', matcherField: TOOL, canBlock: true, decision: 'block', defaultTimeout: 600 },
  { name: 'PreModelRequest', canBlock: false, decision: 'none', defaultTimeout: 600 },
  { name: 'PostModelRequest', canBlock: false, decision: 'none', defaultTimeout: 600 },
  { name: 'PreCompact', matcherField: 'trigger', values: ['manual', 'auto'], canBlock: false, decision: 'none', defaultTimeout: 600 },
  { name: 'PostCompact', matcherField: 'trigger', values: ['manual', 'auto'], canBlock: false, decision: 'none', defaultTimeout: 600 },
  { name: 'UserPromptSubmit', canBlock: true, decision: 'block', defaultTimeout: 600 },
  { name: 'SubagentStop', matcherField: 'agent_type', canBlock: true, decision: 'block', defaultTimeout: 600 },
  { name: 'Stop', canBlock: true, decision: 'block', defaultTimeout: 600 },
  { name: 'Interrupt', canBlock: false, decision: 'none', defaultTimeout: 1 },
  { name: 'SessionEnd', matcherField: 'reason', values: ['other'], canBlock: false, decision: 'none', defaultTimeout: 1 },
];

/** Where CLAUDE_TOOLS comes from; a test keeps this line honest. */
export const CLAUDE_TOOLS_SOURCE = 'Claude Code tools reference (code.claude.com/docs, Dec 2026), checked on Claude Code 2.1.295 against the session tool list and 14 days of real tool calls';

/**
 * Tool names that no longer exist. Measured on Claude Code 2.1.295: matchers naming them never fired in live hook
 * runs, and 0 of 105,000 real tool calls in 14 days used them.
 */
export const DEAD_CLAUDE_TOOLS: Record<string, { why: string; fix: string }> = {
  MultiEdit: { why: 'MultiEdit was removed; several edits to one file are now several Edit calls', fix: 'remove "MultiEdit" (Edit already covers it)' },
  NotebookRead: { why: 'NotebookRead was removed; Read reads notebooks', fix: 'remove "NotebookRead"; to act on notebook reads, match "Read" (its input has file_path)' },
};

/** Old names that still match a current tool (live: a "Task" matcher fires for Agent calls). */
export const OLD_CLAUDE_TOOL_NAMES: Record<string, string> = { Task: 'Agent' };

/** Built-in Claude Code tool names (tools reference, Dec 2026). */
export const CLAUDE_TOOLS = [
  'Agent', 'Artifact', 'AskUserQuestion', 'Bash', 'CodeHost', 'CronCreate', 'CronDelete', 'CronList', 'Edit',
  'EndConversation', 'EnterPlanMode', 'EnterWorktree', 'ExitPlanMode', 'ExitWorktree', 'Glob', 'Grep', 'ListAgents',
  'ListMcpResourcesTool', 'ListPlugins', 'ListSkills', 'LSP', 'McpEvents', 'Monitor', 'NotebookEdit', 'PowerShell',
  'propose_skills', 'PushNotification', 'Read', 'ReadMcpResourceTool', 'RemoteTrigger', 'REPL', 'ReportFindings',
  'ScheduleWakeup', 'SearchPlugins', 'SearchSkills', 'SendMessage', 'SendUserFile', 'ShareOnboardingGuide', 'Skill',
  'SubagentHandback', 'SuggestPluginInstall', 'SuggestSkills', 'TaskCreate', 'TaskGet', 'TaskList', 'TaskStop',
  'TaskUpdate', 'TodoWrite', 'ToolSearch', 'WaitForMcpServers', 'WebFetch', 'WebSearch', 'Workflow', 'Write',
];

/** Tool names Codex reports to hooks (`Edit` and `Write` work as matcher aliases for apply_patch). */
export const CODEX_TOOLS = ['Bash', 'apply_patch'];

/** Tools that change files. A PreToolUse guard on these usually wants a shell guard too. */
export const FILE_WRITE_TOOLS = ['Edit', 'Write', 'NotebookEdit'];
export const SHELL_TOOLS = ['Bash', 'PowerShell'];

export function eventsFor(agent: Agent): EventInfo[] {
  return agent === 'codex' ? CODEX_EVENTS : CLAUDE_EVENTS;
}

export function eventInfo(agent: Agent, name: string): EventInfo | undefined {
  return eventsFor(agent).find(e => e.name === name);
}

export function toolsFor(agent: Agent): string[] {
  return agent === 'codex' ? CODEX_TOOLS : CLAUDE_TOOLS;
}

export function levenshtein(a: string, b: string): number {
  const dp = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[b.length];
}

/** Closest name in a list: exact case-insensitive first, then edit distance <= 2. */
export function closest(name: string, list: string[]): { name: string; caseOnly: boolean } | undefined {
  const ci = list.find(x => x.toLowerCase() === name.toLowerCase());
  if (ci) return { name: ci, caseOnly: true };
  let best: string | undefined;
  let bestD = 3;
  for (const x of list) {
    const d = levenshtein(name.toLowerCase(), x.toLowerCase());
    if (d < bestD) { bestD = d; best = x; }
  }
  return best && bestD <= Math.min(2, Math.floor(name.length / 3)) ? { name: best, caseOnly: false } : undefined;
}
