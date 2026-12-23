/**
 * Minimal MCP client over Streamable HTTP (JSON-RPC), plus a Crewmate/WorkBuddy
 * task adapter. No runtime dependencies; uses global fetch (Node >= 18).
 *
 * Security posture:
 * - Only https:// URLs, or http:// on loopback (localhost / 127.x / [::1]).
 * - URLs must not carry userinfo or an embedded token.
 * - Redirects are refused (a redirect could leak the Authorization header).
 * - Bearer tokens are resolved per call via getToken and never cached here.
 * - Tool calls on kind:"tool" servers are restricted to the server's allow list.
 */

const PROTOCOL_VERSION = '2025-06-18';
const REQUEST_TIMEOUT_MS = 60_000;
const PROBE_TIMEOUT_MS = 20_000;
const MAX_FRAME_BYTES = 512 * 1024;

/**
 * Curated read-only WorkBuddy/Crewmate MCP actions safe to expose to the local
 * intent model. Mixed tools (read+write) only admit the actions listed here,
 * and unrecognized arg fields are rejected rather than silently forwarded.
 */
export const CREW_READONLY_SPECS = [
  {
    name: 'workbuddy_agent_manage',
    description: '查询智能体: list（enabled 表示启用，可评估待命数量）、detail（按 agentId）',
    actions: { list: ['fields', 'limit', 'offset'], detail: ['agentId'] },
    required: { detail: ['agentId'] },
  },
  {
    name: 'workbuddy_project_manage',
    description: '查询项目: list、get（projectId）、agents（projectId）',
    actions: { list: ['keyword', 'limit', 'offset', 'compact'], get: ['projectId'], agents: ['projectId'] },
    required: { get: ['projectId'], agents: ['projectId'] },
  },
  {
    name: 'workbuddy_agent_team_manage',
    description: '查询智能团: list、get（agentTeamId）',
    actions: { list: [], get: ['agentTeamId'] },
    required: { get: ['agentTeamId'] },
  },
  {
    name: 'workbuddy_team_manage',
    description: '查询专家团: list、get（teamId）',
    actions: { list: [], get: ['teamId'] },
    required: { get: ['teamId'] },
  },
  {
    name: 'workbuddy_expert_manage',
    description: '查询专家库: list、get（expertId）、search（query）',
    actions: { list: ['domain', 'skill', 'limit', 'offset'], get: ['expertId'], search: ['query', 'limit', 'offset'] },
    required: { get: ['expertId'], search: ['query'] },
  },
  {
    name: 'workbuddy_planner_manage',
    description: '查询调度与节点在线状态: get、options（可带 nodeRef）',
    actions: { get: ['nodeRef'], options: ['nodeRef'] },
  },
  {
    name: 'workbuddy_access_manage',
    description: '查询本人可访问的节点、项目、智能体: mine',
    actions: { mine: [] },
  },
  {
    name: 'workbuddy_resource_manage',
    description: '查询 ONENAT 隧道/DSH 资源: list、dsh、resolve（mappingId）',
    actions: { list: [], dsh: [], resolve: ['mappingId'] },
    required: { resolve: ['mappingId'] },
  },
  {
    name: 'workbuddy_node_manage',
    description: '查询本人可用于新建的节点: available',
    actions: { available: [] },
  },
  {
    name: 'workbuddy_schedule_manage',
    description: '查询定时任务: list、get（scheduleId）',
    actions: { list: [], get: ['scheduleId'] },
    required: { get: ['scheduleId'] },
  },
  {
    name: 'workbuddy_group_manage',
    description: '查询协作群: list、get/sections/rounds（roomId）',
    actions: { list: [], get: ['roomId'], sections: ['roomId'], rounds: ['roomId'] },
    required: { get: ['roomId'], sections: ['roomId'], rounds: ['roomId'] },
  },
  {
    name: 'workbuddy_task_manage',
    description: '查询任务列表: list（可按 keyword/projectId/status 过滤）',
    actions: { list: ['keyword', 'projectId', 'status', 'limit', 'offset'] },
  },
  {
    name: 'workbuddy_task_status',
    description: '查询任务进度摘要: taskId 可选，detail 仅允许 summary',
    noAction: ['taskId', 'detail'],
  },
  {
    name: 'workbuddy_monitor_read',
    description: '监控台只读概览: overview',
    actions: { overview: [] },
  },
  {
    name: 'workbuddy_memory_recall',
    description: '检索平台记忆（只读）: query，可按 projectId/agentId/scopes/kinds/tags 过滤',
    noAction: ['query', 'projectId', 'agentId', 'scopes', 'kinds', 'tags', 'limit', 'includeContent'],
    requiredNoAction: ['query'],
  },
  {
    name: 'workbuddy_capabilities',
    description: '读取 Crewmate MCP 能力与身份（只读）',
    noAction: [],
  },
];

export class McpError extends Error {
  constructor(message, { code = 'MCP_FAILED', definite = false, cause } = {}) {
    super(message, { cause });
    this.name = 'McpError';
    this.code = code;
    this.definite = definite;
  }
}

function assertServerUrl(raw) {
  let url;
  try {
    url = new URL(String(raw || ''));
  } catch {
    throw new McpError('MCP 地址无效', { code: 'BAD_URL', definite: true });
  }
  if (url.username || url.password || /token|apikey|api_key|key=/i.test(url.search)) {
    throw new McpError('MCP 地址不能包含凭据', { code: 'BAD_URL', definite: true });
  }
  const host = url.hostname.replace(/\.$/, '').toLowerCase();
  const loopback = host === 'localhost' || host === '[::1]' || /^127\.\d+\.\d+\.\d+$/.test(host) || host === '::1';
  if (url.protocol === 'https:' || (url.protocol === 'http:' && loopback)) return url;
  throw new McpError('MCP 地址仅允许 https 或本机 http', { code: 'BAD_URL', definite: true });
}

function requestIdGen() {
  let n = 0;
  return () => ++n;
}

/** Parse one HTTP response that may be application/json or an SSE stream. */
async function readRpcResponse(response, id, signal) {
  const contentType = String(response.headers.get('content-type') || '');
  if (contentType.includes('text/event-stream')) {
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    try {
      while (true) {
        if (signal?.aborted) throw new McpError('已取消', { code: 'CANCELLED' });
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let index;
        while ((index = buffer.indexOf('\n')) >= 0) {
          const line = buffer.slice(0, index).trim();
          buffer = buffer.slice(index + 1);
          if (!line.startsWith('data:')) continue;
          const payload = line.slice(5).trim();
          if (!payload || payload === '[DONE]') continue;
          let msg;
          try { msg = JSON.parse(payload); } catch { continue; }
          if (msg && ('result' in msg || 'error' in msg) && (id === undefined || msg.id === id || msg.id == null)) {
            try { await reader.cancel(); } catch { /* stream already ending */ }
            return msg;
          }
        }
      }
    } finally {
      try { reader.releaseLock(); } catch { /* released via cancel */ }
    }
    throw new McpError('MCP 响应流提前结束', { code: 'PROTOCOL', definite: false });
  }
  const text = await response.text();
  if (text.length > MAX_FRAME_BYTES) {
    throw new McpError('MCP 响应过大', { code: 'PROTOCOL', definite: false });
  }
  let msg;
  try { msg = JSON.parse(text); } catch {
    throw new McpError('MCP 响应不是 JSON', { code: 'PROTOCOL', definite: false });
  }
  return msg;
}

/** Extract a plain JSON business payload from an MCP tools/call result. */
export function extractToolPayload(result) {
  if (!result || typeof result !== 'object') {
    throw new McpError('工具返回为空', { code: 'PROTOCOL' });
  }
  const textBlock = Array.isArray(result.content)
    ? result.content.find((b) => b?.type === 'text')?.text
    : undefined;
  // Structured business payload wins: WorkBuddy marks business failures with
  // isError=true but keeps the full payload (code/targets/…) in structuredContent.data.
  let data = result.structuredContent?.data;
  if (data && typeof data === 'object' && data.fullData === 'content[0].text') {
    data = undefined; // folded envelope: the real payload is the text block
  }
  if (data !== undefined && data !== null && typeof data === 'object') {
    if (data.ok === false) {
      const err = new McpError(String(data.error || data.message || '工具执行失败').slice(0, 500), {
        code: String(data.code || 'TOOL_FAILED'), definite: true,
      });
      err.biz = data;
      throw err;
    }
    return data;
  }
  if (result.isError) {
    const message = String(textBlock || '工具执行失败').slice(0, 500);
    throw new McpError(message, { code: 'TOOL_FAILED', definite: true });
  }
  if (typeof textBlock === 'string' && textBlock.trim()) {
    try {
      const parsed = JSON.parse(textBlock);
      if (parsed && typeof parsed === 'object') {
        if (parsed.ok === false) {
          const err = new McpError(String(parsed.error || parsed.message || '工具执行失败').slice(0, 500), {
            code: String(parsed.code || 'TOOL_FAILED'), definite: true,
          });
          err.biz = parsed;
          throw err;
        }
        return parsed;
      }
    } catch (err) {
      if (err instanceof McpError) throw err;
      return { text: textBlock };
    }
    return { text: textBlock };
  }
  return {};
}

export class Registry {
  /**
   * @param options {{servers: Array, getToken: (serverId: string) => Promise<string>,
   *   signal?: AbortSignal, fetchImpl?: typeof fetch}}
   */
  constructor({ servers = [], getToken = async () => '', signal, fetchImpl } = {}) {
    this.#servers = new Map();
    for (const s of servers) {
      this.#servers.set(String(s.id), {
        ...s,
        id: String(s.id),
        url: assertServerUrl(s.url),
        kind: s.kind === 'tool' ? 'tool' : 'crew',
        allow: Array.isArray(s.allow) ? s.allow.map(String) : [],
      });
    }
    this.#getToken = getToken;
    this.#externalSignal = signal;
    this.#fetch = fetchImpl || fetch;
    this.#nextId = requestIdGen();
    /** @type {Map<string, {session: string|undefined, ready: Promise}>} */
    this.#sessions = new Map();
    this.#closed = false;
  }

  #servers; #getToken; #externalSignal; #fetch; #nextId; #sessions; #closed;

  server(id) {
    const s = this.#servers.get(String(id));
    if (!s) throw new McpError(`未配置 MCP: ${id}`, { code: 'NOT_FOUND', definite: true });
    return s;
  }

  list() { return [...this.#servers.values()]; }

  close() {
    this.#closed = true;
    this.#sessions.clear();
  }

  #lifetime(signal) {
    const signals = [];
    if (this.#externalSignal) signals.push(this.#externalSignal);
    if (signal) signals.push(signal);
    return signals.length ? AbortSignal.any(signals) : undefined;
  }

  async #headers(server, extra = {}) {
    const headers = {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
      ...extra,
    };
    const token = await this.#getToken(server.id);
    if (token) headers.Authorization = `Bearer ${token}`;
    return headers;
  }

  async #post(server, body, { timeoutMs, signal } = {}) {
    const lifetime = this.#lifetime(signal);
    const timeout = AbortSignal.timeout(timeoutMs ?? REQUEST_TIMEOUT_MS);
    const abort = lifetime ? AbortSignal.any([lifetime, timeout]) : timeout;
    const session = this.#sessions.get(server.id)?.session;
    const headers = await this.#headers(server, {
      ...(session ? { 'Mcp-Session-Id': session } : {}),
      ...(body.method !== 'initialize' ? { 'MCP-Protocol-Version': PROTOCOL_VERSION } : {}),
    });
    let response;
    try {
      response = await this.#fetch(server.url, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
        signal: abort,
        redirect: 'manual',
      });
    } catch (err) {
      if (abort.aborted && timeout.aborted && !lifetime?.aborted) {
        throw new McpError('MCP 请求超时', { code: 'TIMEOUT' });
      }
      if (lifetime?.aborted) throw new McpError('已取消', { code: 'CANCELLED' });
      throw new McpError(`无法连接 MCP: ${err?.message || '网络错误'}`, { code: 'NETWORK' });
    }
    if (response.status >= 300 && response.status < 400) {
      throw new McpError('MCP 返回了重定向（已拒绝）', { code: 'REDIRECT_REFUSED', definite: false });
    }
    if (response.status === 401 || response.status === 403) {
      throw new McpError(`MCP 鉴权失败（HTTP ${response.status}）`, { code: 'AUTH', definite: true });
    }
    if (!response.ok && response.status !== 202) {
      throw new McpError(`MCP HTTP ${response.status}`, { code: 'HTTP', definite: false });
    }
    return response;
  }

  #sessionFor(server) {
    let entry = this.#sessions.get(server.id);
    if (!entry) {
      entry = { session: undefined };
      entry.ready = (async () => {
        const nextId = this.#nextId();
        const response = await this.#post(server, {
          jsonrpc: '2.0', id: nextId, method: 'initialize',
          params: {
            protocolVersion: PROTOCOL_VERSION,
            capabilities: {},
            clientInfo: { name: 'dsh-crewmate-feishu', version: '0.1.0' },
          },
        }, { timeoutMs: PROBE_TIMEOUT_MS });
        const fresh = response.headers.get('mcp-session-id');
        if (fresh) entry.session = fresh;
        const msg = await readRpcResponse(response, nextId, this.#lifetime());
        if (msg.error) throw this.#rpcError(msg.error);
        void this.#notify(server, 'notifications/initialized', {}).catch(() => {});
        return msg.result ?? {};
      })();
      this.#sessions.set(server.id, entry);
    }
    return entry;
  }

  async #notify(server, method, params) {
    try {
      await this.#post(server, { jsonrpc: '2.0', method, params }, { timeoutMs: 10_000 });
    } catch { /* notifications are best-effort */ }
  }

  #rpcError(error) {
    const code = Number(error?.code);
    const definite = code === -32700 || code === -32600 || code === -32601 || code === -32602;
    return new McpError(String(error?.message || 'MCP 协议错误').slice(0, 500), {
      code: definite ? 'INVALID_REQUEST' : 'PROTOCOL', definite,
    });
  }

  async #rpc(server, method, params, { timeoutMs, signal } = {}) {
    if (this.#closed) throw new McpError('MCP 注册表已关闭', { code: 'CLOSED' });
    const entry = this.#sessionFor(server);
    await entry.ready;
    if (entry.session) this.#sessions.set(server.id, entry);
    const nextId = this.#nextId();
    const response = await this.#post(server, { jsonrpc: '2.0', id: nextId, method, params }, { timeoutMs, signal });
    const msg = await readRpcResponse(response, nextId, this.#lifetime(signal));
    if (msg.error) throw this.#rpcError(msg.error);
    return msg.result ?? {};
  }

  /** Probe a server without mounting: handshake + tools/list (all pages). */
  async probe(id, signal) {
    const started = Date.now();
    const server = this.server(id);
    try {
      const entry = this.#sessionFor(server);
      const info = await entry.ready;
      const tools = await this.#listAllTools(server, signal);
      const capabilities = info?.capabilities ? Object.keys(info.capabilities) : [];
      return {
        name: String(info?.serverInfo?.name || server.label || server.id),
        version: String(info?.serverInfo?.version || ''),
        tools: tools.map((t) => t.name),
        readOnly: tools.length > 0 && tools.every((t) => t?.annotations?.readOnlyHint === true),
        capabilities,
        latencyMs: Date.now() - started,
      };
    } catch (err) {
      this.#sessions.delete(server.id);
      throw err;
    }
  }

  async #listAllTools(server, signal) {
    const tools = [];
    let cursor;
    for (let page = 0; page < 20; page++) {
      const result = await this.#rpc(server, 'tools/list', cursor ? { cursor } : {}, { signal, timeoutMs: PROBE_TIMEOUT_MS });
      const batch = Array.isArray(result?.tools) ? result.tools : [];
      tools.push(...batch);
      cursor = result?.nextCursor;
      if (!cursor) break;
    }
    return tools;
  }

  /** Full tool list (caller applies allow filtering per policy). */
  async tools(id, signal) {
    const server = this.server(id);
    return this.#listAllTools(server, signal);
  }

  /** Call a whitelisted tool on a kind:"tool" server. */
  async call(id, name, args, signal) {
    const server = this.server(id);
    if (server.kind !== 'tool') {
      throw new McpError('该连接不是工具类型', { code: 'INVALID_PARAM', definite: true });
    }
    if (!server.allow.includes(String(name))) {
      throw new McpError(`工具不在允许列表: ${name}`, { code: 'FORBIDDEN_TOOL', definite: true });
    }
    const result = await this.#rpc(server, 'tools/call', { name: String(name), arguments: args ?? {} }, { signal });
    return extractToolPayload(result);
  }

  /** Crewmate (WorkBuddy) task operations on a kind:"crew" server. */
  async crew(id, action, args = {}, signal) {
    const server = this.server(id);
    if (server.kind !== 'crew') {
      throw new McpError('该连接不是 Crewmate 类型', { code: 'INVALID_PARAM', definite: true });
    }
    const call = async (tool, toolArgs) => {
      const result = await this.#rpc(server, 'tools/call', { name: tool, arguments: toolArgs }, { signal });
      return extractToolPayload(result);
    };
    switch (action) {
      case 'list': {
        const toolArgs = { action: 'list' };
        if (args.keyword) toolArgs.keyword = String(args.keyword);
        if (args.status) toolArgs.status = String(args.status);
        if (args.projectId) toolArgs.projectId = String(args.projectId);
        if (args.limit != null) toolArgs.limit = String(Math.max(1, Math.min(500, Number(args.limit) || 20)));
        if (args.offset != null) toolArgs.offset = String(Math.max(0, Math.floor(Number(args.offset) || 0)));
        return call('workbuddy_task_manage', toolArgs);
      }
      case 'projects':
        return call('workbuddy_project_manage', { action: 'list' });
      case 'status':
        return call('workbuddy_task_status', { taskId: String(args.taskId), detail: 'summary' });
      case 'full':
        return call('workbuddy_task_status', { taskId: String(args.taskId), detail: 'full' });
      case 'chat':
        return call('workbuddy_task_chat', {
          taskId: String(args.taskId),
          ...(args.subtaskId ? { subtaskId: String(args.subtaskId) } : {}),
          maxMessages: '20',
          maxTextChars: '2000',
        });
      case 'answer':
        return call('workbuddy_task_ask_answer', {
          taskId: String(args.taskId),
          answers: args.answers,
          ...(args.agentId ? { agentId: String(args.agentId) } : {}),
        });
      case 'create': {
        const toolArgs = { action: 'create', message: String(args.message || '') };
        if (args.title) toolArgs.title = String(args.title);
        if (args.projectId) toolArgs.projectId = String(args.projectId);
        return call('workbuddy_task_manage', toolArgs);
      }
      case 'send':
        return call('workbuddy_task_manage', { action: 'send', taskId: String(args.taskId), message: String(args.message || '') });
      case 'interrupt': {
        const toolArgs = { action: 'interrupt', taskId: String(args.taskId) };
        if (args.message) toolArgs.message = String(args.message);
        return call('workbuddy_task_manage', toolArgs);
      }
      case 'cancel':
        return call('workbuddy_task_manage', { action: 'cancel', taskId: String(args.taskId) });
      case 'delete':
        return call('workbuddy_task_manage', { action: 'delete', taskId: String(args.taskId) });
      default:
        throw new McpError(`未知动作: ${action}`, { code: 'INVALID_PARAM', definite: true });
    }
  }

  /**
   * Execute one curated read-only WorkBuddy/Crewmate MCP tool action for the
   * local intent model. Only spec-listed actions and argument keys are forwarded;
   * any write action or unexpected field is rejected before reaching the server.
   */
  async crewRead(id, toolName, rawArgs, signal) {
    const server = this.server(id);
    if (server.kind !== 'crew') {
      throw new McpError('该连接不是 Crewmate 类型', { code: 'INVALID_PARAM', definite: true });
    }
    const name = String(toolName ?? '');
    const spec = CREW_READONLY_SPECS.find((item) => item.name === name);
    if (!spec) {
      throw new McpError(`只读 MCP 工具不在允许列表: ${name}`, { code: 'FORBIDDEN_TOOL', definite: true });
    }
    const source = rawArgs && typeof rawArgs === 'object' && !Array.isArray(rawArgs) ? rawArgs : {};
    const toolArgs = {};
    if (Array.isArray(spec.noAction)) {
      const allowed = new Set(spec.noAction);
      for (const key of Object.keys(source)) {
        if (!allowed.has(key) || source[key] === undefined) continue;
        toolArgs[key] = source[key];
      }
      for (const key of spec.requiredNoAction ?? []) {
        if (toolArgs[key] === undefined || String(toolArgs[key]).trim() === '') {
          throw new McpError(`只读 MCP 工具缺少参数: ${key}`, { code: 'INVALID_PARAM', definite: true });
        }
      }
    } else {
      const action = String(source.action ?? '').trim();
      if (!Object.prototype.hasOwnProperty.call(spec.actions, action)) {
        throw new McpError(`只读 MCP 操作不允许: ${name}/${action || '(空)'}`, { code: 'FORBIDDEN_TOOL', definite: true });
      }
      const allowed = new Set(['action', ...spec.actions[action]]);
      for (const key of Object.keys(source)) {
        if (!allowed.has(key)) {
          throw new McpError(`只读 MCP 参数不允许: ${name}/${key}`, { code: 'FORBIDDEN_TOOL', definite: true });
        }
      }
      for (const key of spec.required?.[action] ?? []) {
        if (source[key] === undefined || String(source[key]).trim() === '') {
          throw new McpError(`只读 MCP 操作 ${name}/${action} 缺少参数: ${key}`, { code: 'INVALID_PARAM', definite: true });
        }
      }
      toolArgs.action = action;
      for (const key of allowed) {
        if (key === 'action' || source[key] === undefined) continue;
        let value = source[key];
        // WorkBuddy's list.fields is a comma-separated string. Models commonly
        // emit a JSON array from the natural-language field list; normalize it.
        if (key === 'fields' && Array.isArray(value)) value = value.map(String).join(',');
        if (['limit', 'offset'].includes(key) && typeof value === 'number') value = String(Math.trunc(value));
        toolArgs[key] = value;
      }
    }
    if (name === 'workbuddy_task_status' && toolArgs.detail !== undefined && toolArgs.detail !== 'summary') {
      throw new McpError('只读查询仅允许 task_status detail=summary', { code: 'INVALID_PARAM', definite: true });
    }
    const result = await this.#rpc(server, 'tools/call', { name, arguments: toolArgs }, { signal });
    return extractToolPayload(result);
  }
}

/** Shared low-level RPC for tests that need raw access. */
export const _internal = { assertServerUrl, readRpcResponse };
