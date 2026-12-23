import Schema from '@deepseek-ai/schemastery';
import { z } from 'zod';
import { Registry, McpError } from './lib/mcp.js';
import { Feishu, authorized, stripBotMention, FeishuError, verifyApp } from './lib/feishu.js';
import { decide } from './lib/intent.js';
import { openJsonTables, defaultStorageDir } from './lib/store.js';
import {
  parseCommand, conversationKey, planDispatch,
  formatStatus, formatTaskList, formatAck, formatHelp, statusLabel, isTerminal,
} from './lib/flow.js';

// Wait for the credential store before reading persisted settings; otherwise a
// startup race can fall back to the stale profile config and later overwrite it.
export const inject = ['credentials'];

export const Config = Schema.object({
  settings: Schema.object({
    servers: Schema.array(Schema.object({
      id: Schema.string().required(),
      label: Schema.string().default(''),
      url: Schema.string().required(),
      enabled: Schema.boolean().default(true),
      kind: Schema.string().default('crew'),
      description: Schema.string().default(''),
      allow: Schema.array(Schema.string()).default([]),
    })).default([]),
    primary: Schema.string().default(''),
    provider: Schema.string().default(''),
    model: Schema.string().default(''),
    pollSeconds: Schema.number().default(20),
    notify: Schema.string().default('changes'),
    retentionDays: Schema.number().default(14),
    feishu: Schema.object({
      enabled: Schema.boolean().default(false),
      appId: Schema.string().default(''),
      domain: Schema.string().default('feishu'),
      users: Schema.array(Schema.string()).default([]),
      groups: Schema.array(Schema.string()).default([]),
      requireMention: Schema.boolean().default(true),
      projectId: Schema.string().default(''),
    }).default({}),
  }).default({}),
});

const SETTINGS_RECORD_KEY = 'dsh-crewmate-feishu/settings';

/** Credential refs must be POSIX shell identifiers; server ids may contain hyphens. */
function serverTokenRef(serverId) {
  const normalized = String(serverId ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  return `CREWMATE_TOKEN_${normalized.toUpperCase()}`;
}

// ---- durable state schemas (opened through ctx.storageDomain, memory fallback) ----
const schemas = {
  conversations: z.object({
    taskId: z.string().optional(),
    taskServerId: z.string().optional(),
    taskTitle: z.string().optional(),
    generation: z.number().default(1),
    lastRoute: z.any().optional(),
    recent: z.array(z.object({ role: z.string(), text: z.string(), at: z.number() })).default([]),
    updatedAt: z.number().default(0),
  }).passthrough(),
  messages: z.object({
    state: z.string().default('processing'),
    action: z.string().default(''),
    taskId: z.string().optional(),
    outcome: z.string().optional(),
    at: z.number().default(0),
  }).passthrough(),
  tasks: z.object({
    serverId: z.string(),
    taskId: z.string(),
    title: z.string().default(''),
    status: z.string().default('running'),
    running: z.boolean().default(false),
    updatedAt: z.number().default(0),
    lastReply: z.string().default(''),
    summary: z.string().default(''),
    conversationKey: z.string().default(''),
    source: z.string().default('feishu'),
    projectId: z.string().optional(),
  }).passthrough(),
  pending: z.object({
    action: z.string().default('create'),
    serverId: z.string(),
    conversationKey: z.string().default(''),
    title: z.string().default(''),
    at: z.number().default(0),
    state: z.string().default('open'),
    taskId: z.string().optional(),
    lastRoute: z.any().optional(),
  }).passthrough(),
  audit: z.object({
    at: z.number().default(0),
    action: z.string().default(''),
    source: z.string().default(''),
    taskId: z.string().optional(),
    status: z.string().default('ok'),
    detail: z.string().default(''),
  }).passthrough(),
  accessRequests: z.object({
    kind: z.string().default('dm'),
    id: z.string(),
    at: z.number().default(0),
  }).passthrough(),
};

const AUDIT_LIMIT = 300;
const STALE_PROCESSING_MS = 10 * 60_000;
const QUEUE_LIMIT = 20;

/** In-memory table implementation mirroring the storageDomain KvTable shape. */
function memoryTable() {
  const map = new Map();
  return {
    get(key) { return map.get(key); },
    entries() { return map.entries(); },
    keys() { return map.keys(); },
    get size() { return map.size; },
    async put(key, value) { map.set(key, value); },
    async delete(key) { return map.delete(key); },
    async deleteMany(keys) { let n = 0; for (const k of keys) if (map.delete(k)) n++; return n; },
    async update(key, fn) {
      const cur = map.get(key);
      if (cur === undefined) throw new Error('missing-key');
      const next = fn(cur);
      map.set(key, next);
      return next;
    },
  };
}

function normalizeSettings(raw) {
  const s = raw && typeof raw === 'object' ? raw : {};
  const servers = Array.isArray(s.servers) ? s.servers : [];
  const provider = String(s.provider ?? '').trim();
  const model = String(s.model ?? '').trim();
  // Either a complete explicit route or empty (follow the DSH default selection).
  const llmChoice = provider && model ? { provider, model } : { provider: '', model: '' };
  return {
    servers: servers.map((srv) => ({
      id: String(srv?.id ?? '').trim().toLowerCase().replace(/[^a-z0-9-]/g, '-'),
      label: String(srv?.label ?? ''),
      url: String(srv?.url ?? '').trim(),
      enabled: srv?.enabled !== false,
      kind: srv?.kind === 'tool' ? 'tool' : 'crew',
      description: String(srv?.description ?? ''),
      allow: Array.isArray(srv?.allow) ? srv.allow.map((t) => String(t).trim()).filter(Boolean) : [],
    })).filter((srv) => srv.id && srv.url),
    primary: String(s.primary ?? ''),
    provider: llmChoice.provider,
    model: llmChoice.model,
    pollSeconds: Number.isFinite(Number(s.pollSeconds)) && Number(s.pollSeconds) >= 5
      ? Number(s.pollSeconds) : 20,
    notify: ['changes', 'final', 'silent'].includes(s.notify) ? s.notify : 'changes',
    retentionDays: Number.isFinite(Number(s.retentionDays)) && Number(s.retentionDays) >= 1
      ? Number(s.retentionDays) : 14,
    feishu: (() => {
      const f = s.feishu && typeof s.feishu === 'object' ? s.feishu : {};
      return {
        enabled: f.enabled === true,
        appId: String(f.appId ?? '').trim(),
        domain: f.domain === 'lark' ? 'lark' : 'feishu',
        users: Array.isArray(f.users) ? f.users.map(String).filter(Boolean) : [],
        groups: Array.isArray(f.groups) ? f.groups.map(String).filter(Boolean) : [],
        requireMention: f.requireMention !== false,
        projectId: String(f.projectId ?? ''),
      };
    })(),
  };
}

export async function apply(ctx, config) {
  const credentials = ctx.get('credentials');
  const editor = ctx.get('configEditor');
  const entry = ctx.fiber?.entry;

  // ---- settings: prefer the durable credential record (runtime updates do not restart the plugin) ----
  let persisted = undefined;
  let settingsSource = 'config';
  if (credentials) {
    try {
      const rec = await credentials.readRecord(SETTINGS_RECORD_KEY);
      persisted = rec?.payload?.settings;
      if (persisted) settingsSource = 'record';
    } catch { /* fall through to config defaults */ }
  }
  if (!persisted) persisted = config?.settings;
  let settings = normalizeSettings(persisted);
  const settingsRef = { current: settings };

  const cleanups = [];
  let feishu = null;
  const cleanup = async () => {
    for (const dispose of cleanups.splice(0)) {
      try { await dispose?.(); } catch { /* best-effort */ }
    }
  };
  ctx.effect(() => cleanup);
  // Stop the Feishu long connection first on plugin unload/reload so stale sockets
  // cannot keep receiving events after the plugin has been replaced.
  cleanups.push(async () => {
    const current = feishu;
    feishu = null;
    if (current) {
      await current.stop().catch(() => {});
      try { await audit({ action: 'feishu.stop', source: 'host' }); } catch { /* best-effort */ }
    }
  });

  // ---- durable state: storageDomain (routed backend) → own JSON file → memory ----
  let domain;
  let tables;
  let statePersistence = 'memory';
  const tableNames = ['conversations', 'messages', 'tasks', 'pending', 'audit', 'accessRequests'];
  const storageDomain = ctx.get('storageDomain');
  if (storageDomain) {
    try {
      domain = await storageDomain.open({
        name: 'crewmate-feishu',
        version: 1,
        tables: Object.fromEntries(Object.entries(schemas).map(([name, schema]) => [name, { valueSchema: schema }])),
      });
      tables = Object.fromEntries(tableNames.map((name) => [name, domain.table(name)]));
      statePersistence = 'domain';
      cleanups.push(() => domain.close());
    } catch {
      domain = undefined;
    }
  }
  if (!tables) {
    try {
      const fileStore = await openJsonTables({
        dir: defaultStorageDir(process.env),
        name: 'crewmate-feishu',
        version: 1,
        tables: schemas,
        onInvalidRecord: (table, key) => { void audit({ action: 'storage.invalid-record', status: 'warn', detail: `${table}/${key}` }); },
      });
      tables = fileStore.tables;
      statePersistence = 'file';
      cleanups.push(() => fileStore.close());
    } catch { /* fall through to memory */ }
  }
  if (!tables) {
    const factory = memoryTable;
      tables = {
        conversations: factory(), messages: factory(), tasks: factory(),
        pending: factory(), audit: factory(), accessRequests: factory(),
      };
  }
  if (statePersistence === 'memory') {
    await audit({ action: 'storage.fallback', status: 'warn', detail: 'storageDomain 不可用，状态仅在内存中保留' });
  }

  async function audit({ action, source = '', taskId, status = 'ok', detail = '' }) {
    try {
      const at = Date.now();
      await tables.audit.put(`${at}-${Math.random().toString(36).slice(2, 8)}`, {
        at, action, source, ...(taskId ? { taskId } : {}), status, detail: String(detail).slice(0, 300),
      });
      if (tables.audit.size > AUDIT_LIMIT) {
        const keys = [...tables.audit.keys()].sort().slice(0, tables.audit.size - AUDIT_LIMIT);
        await tables.audit.deleteMany(keys);
      }
    } catch { /* audit must never break the flow */ }
  }

  // ---- MCP registry ----
  let registry;
  function buildRegistry(current) {
    try { registry?.close?.(); } catch { /* first build: nothing to close */ }
    const abort = new AbortController();
    cleanups.push(() => abort.abort());
    return new Registry({
      servers: current.servers,
      signal: abort.signal,
      getToken: async (serverId) => {
        try {
          const hit = await credentials?.resolve?.(serverTokenRef(serverId));
          return hit?.value ?? '';
        } catch { return ''; }
      },
    });
  }
  registry = buildRegistry(settingsRef.current);

  function primaryServer() {
    const id = settingsRef.current.primary || settingsRef.current.servers.find((s) => s.kind === 'crew' && s.enabled)?.id;
    return id ? registry.server(id) : undefined;
  }

  // ---- feishu adapter ----
  const queues = new Map();
  function enqueue(key, task) {
    const prev = queues.get(key) ?? Promise.resolve();
    const chain = prev.then(task, task);
    queues.set(key, chain);
    chain.finally(() => { if (queues.get(key) === chain) queues.delete(key); });
    return chain;
  }

  async function startFeishu() {
    if (feishu) await feishu.stop().catch(() => {});
    const f = settingsRef.current.feishu;
    feishu = new Feishu({
      settings: f,
      getSecret: async () => {
        try { return (await credentials?.resolve?.('CREWMATE_FEISHU_APP_SECRET'))?.value ?? ''; } catch { return ''; }
      },
      onEvent: onFeishuEvent,
      onDiagnostic: (entry) => {
        void audit({ action: entry.action, source: 'feishu', status: 'failed', detail: String(entry.detail ?? '').slice(0, 180) });
      },
    });
    if (!f.enabled) {
      await feishu.start();
      return;
    }
    try {
      await feishu.start();
      const st = feishu.status();
      await audit({ action: 'feishu.start', source: 'host', status: st.connected ? 'ok' : 'pending', detail: st.message });
    } catch (err) {
      await audit({ action: 'feishu.start', status: 'failed', detail: String(err?.message ?? err) });
    }
  }

  async function onFeishuEvent(event, { signal } = {}) {
    try {
      const f = settingsRef.current.feishu;
      const allowed = authorized(f, event);
      await audit({
        action: 'feishu.inbound', source: 'feishu', status: allowed ? 'ok' : 'denied',
        detail: `${event?.conversation?.kind || '?'}:${event?.conversation?.id || '?'}`,
      });
      if (!allowed) {
        const kind = event?.conversation?.kind;
        const id = kind === 'dm' ? event?.actor?.id : event?.conversation?.id;
        // Record access requests so the administrator can approve them in the settings page
        // with one click. Only DMs and group messages that mention the bot qualify, which
        // keeps unrelated group chatter out of the queue. Message content is not stored.
        if (f.enabled && id && (kind === 'dm' || (kind === 'group' && event?.mentionedAccount))) {
          await tables.accessRequests.put(`${kind}:${id}`, { kind, id, at: Date.now() });
        }
        return { accepted: true, ignored: 'unauthorized' };
      }
      const requestKey = event?.conversation?.kind === 'group'
        ? `group:${event?.conversation?.id}`
        : `dm:${event?.actor?.id}`;
      if (tables.accessRequests.get(requestKey)) {
        await tables.accessRequests.delete(requestKey).catch(() => {});
      }
      if (tables.messages.get(event.messageId)) return { accepted: true, ignored: 'duplicate' };
      await tables.messages.put(event.messageId, { state: 'processing', action: 'message', at: Date.now() });
      const key = conversationKey(event);
      const text = stripBotMention(event);
      const cmd = parseCommand(text);
      if (cmd.kind === 'none' && feishu) {
        // Immediate receipt so the user knows the bot received the message while the model routes it.
        try {
          await feishu.reply(event, '收到，正在处理…');
          await audit({ action: 'feishu.ack', source: 'feishu', status: 'ok', detail: event.messageId });
        } catch (err) {
          await audit({ action: 'feishu.ack', source: 'feishu', status: 'failed', detail: `${event.messageId}: ${String(err?.message ?? err).slice(0, 160)}` });
        }
      }
      await enqueue(key, () => handleConversation(key, event, signal));
      return { accepted: true };
    } catch (err) {
      await audit({ action: 'feishu.event', status: 'failed', detail: String(err?.message ?? err) });
      return { accepted: true };
    }
  }

  // ---- conversation handling ----
  async function handleConversation(key, event, signal) {
    const text = stripBotMention(event);
    const cmd = parseCommand(text);
    const server = primaryServer();
    let binding = tables.conversations.get(key);
    let boundTask = binding?.taskId ? tables.tasks.get(binding.taskId) : undefined;
    // A settings edit can remove/rename the MCP connection while the Feishu
    // conversation remains bound to a task. dsh-im keeps channel routing tied
    // to a live runtime; apply the same rule here and repair stale task routes
    // against the currently selected enabled Crewmate server.
    if (boundTask && server) {
      let taskServerAvailable = false;
      try { taskServerAvailable = Boolean(registry.server(boundTask.serverId)); } catch { /* stale server id */ }
      if (!taskServerAvailable) {
        boundTask = { ...boundTask, serverId: server.id };
        binding = { ...binding, taskServerId: server.id, updatedAt: Date.now() };
        await tables.tasks.put(boundTask.taskId, boundTask);
        await tables.conversations.put(key, binding);
        await audit({
          action: 'task.route.rebound', source: 'feishu', status: 'ok', taskId: boundTask.taskId,
          detail: `stale MCP connection replaced with ${server.id}`,
        });
      }
    }
    let assistantContext;
    try {
      switch (cmd.kind) {
        case 'help':
          await reply(event, formatHelp());
          break;
        case 'new': {
          if (binding) {
            await tables.conversations.put(key, {
              ...binding, taskId: undefined, taskServerId: undefined, taskTitle: undefined,
              generation: (binding.generation ?? 1) + 1, lastRoute: event.reply, updatedAt: Date.now(),
            });
          }
          await reply(event, '已解绑当前任务。发送执行描述将创建新任务。');
          await audit({ action: 'feishu.new', source: 'feishu' });
          break;
        }
        case 'tasks': {
          const mine = [...tables.tasks.entries()]
            .map(([, t]) => t)
            .filter((t) => !t.conversationKey || t.conversationKey === key)
            .sort((a, b) => b.updatedAt - a.updatedAt);
          await reply(event, formatTaskList(mine));
          break;
        }
        case 'status': {
          if (!boundTask) { await reply(event, formatStatus(null)); break; }
          const payload = await refreshTask(boundTask, signal);
          await reply(event, formatStatus(payload ?? boundTask));
          break;
        }
        case 'stop': {
          if (!boundTask) { await reply(event, '当前没有绑定任务。'); break; }
          try {
            await registry.crew(boundTask.serverId, 'cancel', { taskId: boundTask.taskId }, signal);
          } catch (err) { /* cancel may already be terminal */ }
          await tables.tasks.put(boundTask.taskId, { ...boundTask, status: 'cancelled', running: false, updatedAt: Date.now() });
          await clearBinding(key);
          await reply(event, formatAck('cancel'));
          await audit({ action: 'task.cancel', source: 'feishu', taskId: boundTask.taskId });
          break;
        }
        case 'run': {
          if (!cmd.rest) { await reply(event, '用法：/run <任务内容>'); break; }
          await dispatchCreate({ event, key, server, message: cmd.rest, title: undefined, signal });
          break;
        }
        case 'send': {
          if (!cmd.rest) { await reply(event, '用法：/send <消息内容>'); break; }
          if (!boundTask) { await reply(event, '当前没有绑定任务；用 /run <内容> 创建，或直接发送执行描述。'); break; }
          await dispatchSend({ event, key, task: boundTask, message: cmd.rest, signal });
          break;
        }
        default: {
          // Natural-language routing through the local model.
          const decision = await routeByIntent({ event, key, boundTask, text, signal, server });
          if (decision.kind === 'answer') {
            await reply(event, decision.text);
            assistantContext = decision.text;
          } else if (decision.kind === 'status') {
            if (!boundTask) {
              assistantContext = formatStatus(null);
              await reply(event, assistantContext);
            }
            else {
              const payload = await refreshTask(boundTask, signal);
              assistantContext = formatStatus(payload ?? boundTask);
              await reply(event, assistantContext);
            }
          } else if (decision.kind === 'dispatch') {
            const plan = planDispatch({ hasBinding: Boolean(boundTask), message: decision.message, title: decision.title });
            if (plan.op === 'create') await dispatchCreate({ event, key, server, message: plan.message, title: plan.title, signal });
            else if (plan.op === 'send') await dispatchSend({ event, key, task: boundTask, message: plan.message, signal });
          }
        }
      }
      // persist recent chat + last route for notifications & model context
      const conv = tables.conversations.get(key) ?? { generation: 1, recent: [], updatedAt: 0 };
      const additions = [{ role: 'user', text: String(text).slice(0, 300), at: Date.now() }];
      if (assistantContext) additions.push({ role: 'assistant', text: String(assistantContext).slice(0, 500), at: Date.now() });
      const recent = [...(conv.recent ?? []), ...additions].slice(-10);
      await tables.conversations.put(key, { ...conv, lastRoute: event.reply, recent, updatedAt: Date.now() });
      await tables.messages.put(event.messageId, {
        ...(tables.messages.get(event.messageId) ?? { at: Date.now() }),
        state: 'done', action: cmd.kind === 'none' ? 'intent' : cmd.kind,
        ...(boundTask?.taskId ? { taskId: boundTask.taskId } : {}),
        outcome: 'handled',
      });
    } catch (err) {
      await audit({ action: 'conversation.handle', source: 'feishu', status: 'failed', detail: String(err?.message ?? err) });
      const message = err instanceof McpError || err instanceof FeishuError
        ? err.message : `处理失败：${String(err?.message ?? err).slice(0, 200)}`;
      try {
        await tables.messages.put(event.messageId, {
          ...(tables.messages.get(event.messageId) ?? { at: Date.now() }),
          state: 'done', outcome: 'failed',
        });
      } catch { /* ignore */ }
      try { await reply(event, message); } catch { /* reply failures already audited */ }
    }
  }

  async function routeByIntent({ key, boundTask, text, signal, server }) {
    const llm = ctx.get('llm');
    let provider = settingsRef.current.provider;
    let model = settingsRef.current.model;
    if (!provider || !model) {
      const selection = ctx.get('agentDefaultModel')?.currentSelection?.();
      provider = provider || selection?.provider;
      model = model || selection?.model;
    }
    if (!provider || !model) {
      return { kind: 'answer', text: '尚未配置本地模型：请在 DSH 设置中选择默认模型，或在本插件设置里填写 Provider/Model。' };
    }
    await audit({ action: 'intent.start', source: 'intent', status: 'ok', detail: `provider=${provider}; model=${model}; task=${boundTask?.taskId || 'none'}` });
    const conv = tables.conversations.get(key);
    const history = (conv?.recent ?? []).map((h) => ({ role: h.role, text: h.text }));
    const decision = await decide({
      llm, provider, model,
      settings: settingsRef.current,
      registry,
      text,
      history,
      task: boundTask ? {
        taskId: boundTask.taskId, title: boundTask.title, status: boundTask.status,
        running: boundTask.running, summary: boundTask.summary, lastReply: boundTask.lastReply,
      } : null,
      signal,
      audit: (a) => { void audit({ action: a.action, source: 'intent', status: a.status, detail: a.detail }); },
    });
    await audit({ action: `intent.${decision.kind}`, source: 'intent', status: 'ok', detail: `task=${boundTask?.taskId || 'none'}` });
    return decision;
  }

  async function dispatchCreate({ event, key, server, message, title, signal }) {
    if (!server) {
      await reply(event, '尚未配置 Crewmate MCP：请在本插件设置中添加并启用一个 crew 类型连接。');
      return;
    }
    const effectiveTitle = title || String(message).trim().split(/\n/)[0].slice(0, 40) || '飞书任务';
    const projectId = settingsRef.current.feishu.projectId || undefined;
    try {
      const payload = await registry.crew(server.id, 'create', {
        title: effectiveTitle, message, ...(projectId ? { projectId } : {}),
      }, signal);
      const taskId = String(payload.taskId ?? '');
      if (!taskId) throw new McpError('创建任务未返回 ID', { code: 'PROTOCOL' });
      const conv = tables.conversations.get(key) ?? { generation: 1, recent: [], updatedAt: 0 };
      await tables.conversations.put(key, {
        ...conv, taskId, taskServerId: server.id, taskTitle: String(payload.title ?? effectiveTitle),
        lastRoute: event.reply, updatedAt: Date.now(),
      });
      await tables.tasks.put(taskId, {
        serverId: server.id, taskId, title: String(payload.title ?? effectiveTitle),
        status: String(payload.status ?? 'running'), running: payload.running !== false,
        updatedAt: Date.now(), conversationKey: key, source: 'feishu', ...(projectId ? { projectId } : {}),
      });
      await reply(event, formatAck('create', { taskId, title: payload.title ?? effectiveTitle }));
      await audit({ action: 'task.create', source: 'feishu', taskId });
    } catch (err) {
      if (err instanceof McpError && !err.definite) {
        // Unknown outcome: record for reconciliation; never blind-retry the create.
        const pendingId = `pc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        await tables.pending.put(pendingId, {
          action: 'create', serverId: server.id, conversationKey: key,
          title: effectiveTitle, at: Date.now(), state: 'open', lastRoute: event.reply,
        });
        await reply(event, formatAck('create_pending'));
        await audit({ action: 'task.create', source: 'feishu', status: 'unknown', detail: err.message });
      } else {
        await reply(event, `创建任务失败：${err?.message ?? err}`);
        await audit({ action: 'task.create', source: 'feishu', status: 'failed', detail: String(err?.message ?? err) });
      }
    }
  }

  async function dispatchSend({ event, key, task, message, signal }) {
    try {
      const payload = await registry.crew(task.serverId, 'send', { taskId: task.taskId, message }, signal);
      await tables.tasks.put(task.taskId, { ...task, updatedAt: Date.now() });
      await reply(event, formatAck('send', { queued: payload?.queued === true }));
      await audit({ action: 'task.send', source: 'feishu', taskId: task.taskId });
    } catch (err) {
      await reply(event, `发送失败：${err?.message ?? err}`);
      await audit({ action: 'task.send', source: 'feishu', status: 'failed', taskId: task.taskId, detail: String(err?.message ?? err) });
    }
  }

  async function refreshTask(task, signal) {
    try {
      const payload = await registry.crew(task.serverId, 'status', { taskId: task.taskId }, signal);
      const next = {
        ...task,
        status: String(payload?.status ?? task.status),
        running: Boolean(payload?.running),
        updatedAt: Number(payload?.updatedAt ?? Date.now()),
        summary: String(payload?.summary ?? task.summary ?? ''),
        lastReply: String(payload?.lastReply ?? task.lastReply ?? ''),
      };
      await tables.tasks.put(task.taskId, next);
      return next;
    } catch (err) {
      await audit({ action: 'task.status', status: 'failed', taskId: task.taskId, detail: String(err?.message ?? err) });
      return undefined;
    }
  }

  async function clearBinding(key) {
    const conv = tables.conversations.get(key);
    if (!conv) return;
    await tables.conversations.put(key, {
      ...conv, taskId: undefined, taskServerId: undefined, taskTitle: undefined,
      generation: (conv.generation ?? 1) + 1, updatedAt: Date.now(),
    });
  }

  async function reply(event, text) {
    if (!feishu) throw new FeishuError('飞书未连接，回复未送达', { code: 'NOT_CONNECTED' });
    try {
      const result = await feishu.reply(event, String(text ?? ''));
      if (result?.sent) await audit({ action: 'feishu.reply', source: 'feishu', status: 'ok', detail: result.messageId || event?.messageId || '' });
    } catch (err) {
      await audit({ action: 'feishu.reply', status: 'failed', detail: String(err?.message ?? err) });
      if (err?.code === 'REPLY_UNKNOWN' || err?.code === 'STALE_ROUTE') return; // ambiguous: never resend
      throw err;
    }
  }

  // ---- background poller: task transitions, notifications, reconciliation ----
  let polling = false;
  const pollMs = () => Math.max(5, settingsRef.current.pollSeconds) * 1000;
  const pollTimer = setInterval(() => { void pollOnce(); }, pollMs());
  cleanups.push(() => clearInterval(pollTimer));

  async function pollOnce() {
    if (polling) return;
    polling = true;
    try {
      const active = [...tables.tasks.entries()]
        .map(([, t]) => t)
        .filter((t) => !isTerminal(t.status))
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .slice(0, 10);
      for (const task of active) {
        const before = `${task.status}:${task.running}`;
        const next = await refreshTask(task);
        if (!next) continue;
        const after = `${next.status}:${next.running}`;
        if (after !== before) {
          const notify = settingsRef.current.notify;
          const terminal = isTerminal(next.status);
          if (notify === 'changes' || (notify === 'final' && terminal)) {
            const conv = tables.conversations.get(task.conversationKey);
            if (conv?.lastRoute && feishu) {
              const text = terminal
                ? `任务已结束（${statusLabel(next.status)}）：${String(task.title || task.taskId).slice(0, 40)}\nID：${task.taskId}\n${String(next.summary || next.lastReply || '').slice(0, 500) || '（无摘要）'}`
                : `任务状态更新：${statusLabel(next.status)}\nID：${task.taskId}`;
              try { await feishu.reply({ reply: conv.lastRoute }, text); } catch { /* notification is best-effort */ }
            }
          }
          await audit({ action: 'task.poll', taskId: task.taskId, detail: `${before} → ${after}` });
        }
      }
      await reconcilePending();
    } finally {
      polling = false;
    }
  }

  async function reconcilePending() {
    const open = [...tables.pending.entries()]
      .map(([id, p]) => ({ id, ...p }))
      .filter((p) => p.state === 'open' && Date.now() - p.at > 60_000);
    if (!open.length) return;
    for (const pending of open.slice(0, 3)) {
      try {
        const payload = await registry.crew(pending.serverId, 'list', { keyword: pending.title.slice(0, 20), limit: 10 });
        const candidates = (Array.isArray(payload?.tasks) ? payload.tasks : [])
          .filter((t) => String(t.title ?? '') === pending.title)
          .filter((t) => !tables.tasks.get(String(t.id)));
        if (candidates.length === 1) {
          const hit = candidates[0];
          const taskId = String(hit.id);
          await tables.tasks.put(taskId, {
            serverId: pending.serverId, taskId, title: String(hit.title ?? pending.title),
            status: String(hit.status ?? 'running'), running: hit.running !== false,
            updatedAt: Number(hit.updatedAt ?? Date.now()), conversationKey: pending.conversationKey,
            source: 'feishu',
          });
          const conv = tables.conversations.get(pending.conversationKey);
          if (conv) {
            await tables.conversations.put(pending.conversationKey, {
              ...conv, taskId, taskServerId: pending.serverId, taskTitle: String(hit.title ?? pending.title), updatedAt: Date.now(),
            });
          }
          await tables.pending.put(pending.id, { ...pending, state: 'resolved', taskId });
          if (pending.lastRoute && feishu) {
            await feishu.reply({ reply: pending.lastRoute }, `任务创建已确认：${String(hit.title ?? '').slice(0, 40)}\nID：${taskId}`).catch?.(() => {});
          }
          await audit({ action: 'pending.reconcile', taskId });
        } else if (Date.now() - pending.at > 15 * 60_000) {
          await tables.pending.put(pending.id, { ...pending, state: 'expired' });
          if (pending.lastRoute && feishu) {
            await feishu.reply({ reply: pending.lastRoute }, '之前的任务创建未能在平台找到对应任务，已放弃自动核对；请重试或到任务页确认。').catch?.(() => {});
          }
        }
      } catch { /* next sweep retries */ }
    }
  }

  // retention sweep: prune audit/messages/tasks older than retentionDays
  const retentionTimer = setInterval(() => { void sweepRetention(); }, 60 * 60_000);
  cleanups.push(() => clearInterval(retentionTimer));
  async function sweepRetention() {
    try {
      const cutoff = Date.now() - settingsRef.current.retentionDays * 24 * 3600_000;
      for (const table of [tables.audit, tables.messages]) {
        const stale = [...table.entries()].filter(([, v]) => (v?.at ?? 0) < cutoff).map(([k]) => k);
        if (stale.length) await table.deleteMany(stale);
      }
      const staleTasks = [...tables.tasks.entries()]
        .filter(([, t]) => isTerminal(t.status) && (t.updatedAt ?? 0) < cutoff)
        .map(([k]) => k);
      if (staleTasks.length) await tables.tasks.deleteMany(staleTasks);
    } catch { /* sweep is best-effort */ }
  }

  // ---- management RPC ----
  const connection = ctx.get('connection');
  const ENDPOINT_PATH = '/api/crewmate/control';
  const disposeRoute = connection?.fetch?.register?.({
    path: ENDPOINT_PATH,
    methods: ['POST'],
    requestBody: 'buffered',
    async fetch(request) {
      if (request.method !== 'POST') return new Response('method not allowed', { status: 405 });
      if (request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase() !== 'application/json') {
        return new Response('content type must be application/json', { status: 415 });
      }
      let message;
      try { message = await request.json(); } catch { return new Response('body is not JSON', { status: 400 }); }
      const rpcId = typeof message?.rpcId === 'string' ? message.rpcId : 'invalid-request';
      const call = message?.payload;
      const okEnvelope = (value) => Response.json({ type: 'server-response', rpcId, result: { ok: true, value } });
      const errEnvelope = (code, text) => Response.json({
        type: 'server-response', rpcId,
        result: { ok: false, error: { code, message: text, details: {} } },
      });
      if (typeof message !== 'object' || message === null || message.type !== 'client-request'
        || message.method !== 'crewmate/control' || typeof call !== 'object' || call === null
        || typeof call.method !== 'string') {
        return errEnvelope('bad-request', '无效的管理请求');
      }
      try {
        const value = await handleManagement(call.method, call.payload ?? {}, request.signal);
        return okEnvelope(value);
      } catch (err) {
        const code = err instanceof McpError || err instanceof FeishuError ? err.code : 'INTERNAL';
        return errEnvelope(code, String(err?.message ?? err).slice(0, 500));
      }
    },
  });
  if (disposeRoute && typeof disposeRoute.then === 'function') cleanups.push(() => disposeRoute.then((d) => d?.(), () => {}));
  else if (typeof disposeRoute === 'function') cleanups.push(() => disposeRoute?.());

  async function handleManagement(method, payload, signal) {
    switch (method) {
      case 'info': return buildInfo();
      case 'llmOptions': {
        const llm = ctx.get('llm');
        const providers = llm && typeof llm.listProviders === 'function'
          ? llm.listProviders().map((p) => ({ id: String(p.id), name: String(p.name || p.id) }))
          : [];
        const selection = ctx.get('agentDefaultModel')?.currentSelection?.();
        return {
          providers,
          default: selection?.provider && selection?.model
            ? { provider: String(selection.provider), model: String(selection.model) }
            : null,
        };
      }
      case 'llmModels': {
        const provider = String(payload?.provider ?? '').trim();
        if (!provider) return { models: [] };
        const llm = ctx.get('llm');
        if (!llm || typeof llm.listModels !== 'function') {
          throw new McpError('宿主未提供模型目录', { code: 'LLM_UNAVAILABLE', definite: true });
        }
        try {
          const models = await llm.listModels(provider);
          return {
            models: (Array.isArray(models) ? models : []).map((m) => ({
              id: String(m.id), name: String(m.name || m.id),
            })),
          };
        } catch (err) {
          return { models: [], error: String(err?.message || '无法读取该 Provider 的模型列表').slice(0, 200) };
        }
      }
      case 'save': return saveSettings(payload?.settings);
      case 'probe': {
        const serverId = String(payload?.serverId ?? '');
        if (payload?.server && typeof payload.server === 'object') {
          // Test the draft currently shown in Settings without requiring a prior save.
          const draft = payload.server;
          const id = String(draft.id ?? serverId);
          const draftServer = {
            id, label: String(draft.label ?? ''), url: String(draft.url ?? ''),
            enabled: true, kind: draft.kind === 'tool' ? 'tool' : 'crew',
            description: String(draft.description ?? ''),
            allow: Array.isArray(draft.allow) ? draft.allow.map(String) : [],
          };
          const enteredToken = typeof payload.token === 'string' ? payload.token.trim() : '';
          const clearToken = payload.clearToken === true;
          const draftRegistry = new Registry({
            servers: [draftServer],
            getToken: async (sid) => {
              if (enteredToken) return enteredToken;
              if (clearToken) return '';
              try { return (await credentials?.resolve?.(serverTokenRef(sid)))?.value ?? ''; } catch { return ''; }
            },
          });
          try { return await draftRegistry.probe(id, signal); }
          finally { draftRegistry.close(); }
        }
        return registry.probe(serverId, signal);
      }
      case 'projects': {
        const server = registry.server(String(payload?.serverId ?? ''));
        const out = await registry.crew(server.id, 'projects', {}, signal);
        const projects = (Array.isArray(out?.projects) ? out.projects : [])
          .map((p) => ({ id: String(p?.id ?? ''), name: String(p?.name ?? p?.id ?? '') }))
          .filter((p) => p.id);
        return { projects };
      }
      case 'list': {
        const server = registry.server(String(payload?.serverId ?? ''));
        const out = await registry.crew(server.id, 'list', {
          keyword: payload?.keyword, status: payload?.status,
          limit: payload?.limit ?? 50, offset: payload?.offset ?? 0,
        }, signal);
        const tasks = (Array.isArray(out?.tasks) ? out.tasks : []).map((t) => {
          const taskId = String(t.id ?? '');
          const mirror = tables.tasks.get(taskId);
          return {
            id: taskId,
            title: String(t.title ?? ''),
            status: String(t.status ?? ''),
            running: t.running === true,
            updatedAt: Number(t.updatedAt ?? 0),
            projectId: t.projectId ? String(t.projectId) : undefined,
            initiator: t.initiator,
            source: mirror?.source,
            conversation: mirror?.conversationKey || undefined,
          };
        }).filter((t) => t.id);
        return {
          tasks, total: Number(out?.total ?? tasks.length),
          hasMore: out?.hasMore === true, nextOffset: out?.nextOffset,
          consoleUrl: out?.consoleUrl ? String(out.consoleUrl) : undefined,
        };
      }
      case 'detail': return buildDetail(payload, signal);
      case 'create': return writeWithDedup(payload, () => dispatchWriteCreate(payload, signal));
      case 'send': return writeWithDedup(payload, async () => {
        const out = await registry.crew(String(payload?.serverId), 'send', {
          taskId: String(payload?.taskId), message: String(payload?.message ?? ''),
        }, signal);
        await touchTaskAfterWrite(String(payload?.taskId));
        return { ok: true, taskId: String(payload?.taskId), queued: out?.queued === true };
      });
      case 'interrupt': return writeWithDedup(payload, async () => {
        const out = await registry.crew(String(payload?.serverId), 'interrupt', {
          taskId: String(payload?.taskId), ...(payload?.message ? { message: String(payload.message) } : {}),
        }, signal);
        await touchTaskAfterWrite(String(payload?.taskId));
        return { ok: true, taskId: String(payload?.taskId), interrupted: out?.interrupted === true, queued: out?.queued === true };
      });
      case 'cancel': return writeWithDedup(payload, async () => {
        await registry.crew(String(payload?.serverId), 'cancel', { taskId: String(payload?.taskId) }, signal);
        const mirror = tables.tasks.get(String(payload?.taskId));
        if (mirror) await tables.tasks.put(mirror.taskId, { ...mirror, status: 'cancelled', running: false, updatedAt: Date.now() });
        return { ok: true, taskId: String(payload?.taskId) };
      });
      case 'delete': return writeWithDedup(payload, async () => {
        await registry.crew(String(payload?.serverId), 'delete', { taskId: String(payload?.taskId) }, signal);
        try { await tables.tasks.delete(String(payload?.taskId)); } catch { /* noop */ }
        return { ok: true, taskId: String(payload?.taskId) };
      });
      case 'answer': return writeWithDedup(payload, async () => {
        const out = await registry.crew(String(payload?.serverId), 'answer', {
          taskId: String(payload?.taskId),
          ...(payload?.ref ? { agentId: String(payload.ref) } : {}),
          answers: payload?.answers,
        }, signal);
        await touchTaskAfterWrite(String(payload?.taskId));
        return { ok: true, taskId: String(payload?.taskId), data: out };
      });
      case 'resolve': {
        const pendingId = String(payload?.id ?? '');
        const pending = tables.pending.get(pendingId);
        if (!pending) throw new McpError('待确认记录不存在', { code: 'NOT_FOUND', definite: true });
        if (payload?.choice === 'bind' && payload?.taskId) {
          const taskId = String(payload.taskId);
          const conv = tables.conversations.get(pending.conversationKey);
          if (conv) {
            await tables.conversations.put(pending.conversationKey, {
              ...conv, taskId, taskServerId: pending.serverId, updatedAt: Date.now(),
            });
          }
          await tables.pending.put(pendingId, { ...pending, state: 'resolved', taskId });
          return { ok: true };
        }
        await tables.pending.put(pendingId, { ...pending, state: 'dismissed' });
        return { ok: true };
      }
      case 'testFeishu': {
        const f = settingsRef.current.feishu;
        const appId = String(payload?.appId ?? f.appId ?? '').trim();
        const domain = payload?.domain === 'lark' ? 'lark' : 'feishu';
        let secret = typeof payload?.secret === 'string' && payload.secret.trim() ? payload.secret.trim() : '';
        if (!secret) {
          try { secret = (await credentials?.resolve?.('CREWMATE_FEISHU_APP_SECRET'))?.value ?? ''; } catch { secret = ''; }
        }
        if (!appId) throw new FeishuError('请填写 App ID', { code: 'BAD_CONFIG', definite: true });
        if (!secret) throw new FeishuError('请填写 App Secret', { code: 'BAD_CONFIG', definite: true });
        const bot = await verifyApp({ appId, appSecret: secret, domain });
        return { ok: true, name: bot.name, openId: bot.openId };
      }
      case 'grantAccess': {
        const kind = payload?.kind === 'group' ? 'group' : payload?.kind === 'dm' ? 'dm' : '';
        const id = String(payload?.id ?? '').trim();
        if (!kind || !id) throw new McpError('无效的授权请求', { code: 'bad-request', definite: true });
        const next = normalizeSettings(settingsRef.current);
        if (kind === 'dm') next.feishu.users = [...new Set([...next.feishu.users, id])];
        else next.feishu.groups = [...new Set([...next.feishu.groups, id])];
        await persistSettings(next);
        settingsRef.current = next;
        await tables.accessRequests.delete(`${kind}:${id}`);
        await audit({ action: 'access.grant', source: 'ui', detail: `${kind}:${id}` });
        return { ok: true };
      }
      case 'dismissAccess': {
        const kind = payload?.kind === 'group' ? 'group' : payload?.kind === 'dm' ? 'dm' : '';
        const id = String(payload?.id ?? '').trim();
        if (kind && id) await tables.accessRequests.delete(`${kind}:${id}`);
        return { ok: true };
      }
      default:
        throw new McpError(`未知操作: ${method}`, { code: 'bad-request', definite: true });
    }
  }

  async function dispatchWriteCreate(payload, signal) {
    const server = registry.server(String(payload?.serverId));
    const out = await registry.crew(server.id, 'create', {
      title: payload?.title, message: String(payload?.message ?? ''),
      ...(payload?.projectId ? { projectId: String(payload.projectId) } : {}),
    }, signal);
    const taskId = String(out?.taskId ?? '');
    if (taskId) {
      await tables.tasks.put(taskId, {
        serverId: server.id, taskId, title: String(out?.title ?? payload?.title ?? ''),
        status: String(out?.status ?? 'running'), running: out?.running !== false,
        updatedAt: Date.now(), source: 'ui',
        ...(payload?.projectId ? { projectId: String(payload.projectId) } : {}),
      });
    }
    return { ok: true, taskId, title: out?.title };
  }

  async function writeWithDedup(payload, run) {
    const requestId = String(payload?.requestId ?? '');
    const key = `req:${requestId}`;
    if (requestId) {
      const seen = tables.messages.get(key);
      if (seen?.state === 'done') return { ok: true, deduped: true, ...(seen.outcome ? JSON.parse(seen.outcome) : {}) };
      await tables.messages.put(key, { state: 'processing', action: 'ui-write', at: Date.now() });
    }
    try {
      const result = await run();
      if (requestId) await tables.messages.put(key, { state: 'done', action: 'ui-write', outcome: JSON.stringify(result), at: Date.now() });
      return result;
    } catch (err) {
      if (requestId) {
        try { await tables.messages.delete(key); } catch { /* noop */ }
      }
      throw err;
    }
  }

  async function touchTaskAfterWrite(taskId) {
    const mirror = tables.tasks.get(taskId);
    if (mirror) await tables.tasks.put(taskId, { ...mirror, updatedAt: Date.now() });
  }

  async function buildDetail(payload, signal) {
    const serverId = String(payload?.serverId ?? '');
    const taskId = String(payload?.taskId ?? '');
    const mirror = tables.tasks.get(taskId);
    let full;
    let chat;
    try { full = await registry.crew(serverId, 'full', { taskId }, signal); } catch { full = undefined; }
    try { chat = await registry.crew(serverId, 'chat', { taskId, ...(payload?.subtaskId ? { subtaskId: String(payload.subtaskId) } : {}) }, signal); } catch (err) {
      if (err?.code === 'CHAT_TARGET_REQUIRED') chat = { targets: err.biz?.targets ?? [] };
      else chat = undefined;
    }
    const status = full ?? await registry.crew(serverId, 'status', { taskId }, signal).catch(() => ({}));
    const running = status?.running === true;
    return {
      taskId,
      title: String(status?.title ?? mirror?.title ?? ''),
      status: String(status?.status ?? mirror?.status ?? 'unknown'),
      running,
      createdAt: status?.createdAt ? Number(status.createdAt) : undefined,
      updatedAt: Number(status?.updatedAt ?? mirror?.updatedAt ?? 0),
      summary: String(status?.summary ?? ''),
      lastReply: String(status?.lastReply ?? ''),
      plan: status?.plan?.subtasks ? { subtasks: status.plan.subtasks } : undefined,
      members: Array.isArray(status?.members) ? status.members.map(String) : undefined,
      messages: (Array.isArray(chat?.messages) ? chat.messages : [])
        .map((m) => ({ role: String(m?.role ?? 'assistant'), content: String(m?.content ?? '') })),
      targets: Array.isArray(chat?.targets) ? chat.targets : undefined,
      clipped: chat?.clipped === true,
      pendingAsk: full?.task?.pendingAsk ? {
        agentId: String(full.task.pendingAsk.agentId ?? ''),
        questions: Array.isArray(full.task.pendingAsk.questions) ? full.task.pendingAsk.questions : [],
      } : undefined,
      source: mirror?.source,
      conversation: mirror?.conversationKey || undefined,
      consoleUrl: full?.consoleUrl ? String(full.consoleUrl) : undefined,
    };
  }

  async function buildInfo() {
    const credentialsInfo = [];
    for (const s of settingsRef.current.servers) {
      let hasToken = false;
      try { hasToken = (await credentials?.describe?.(serverTokenRef(s.id)))?.configured === true; } catch { /* unconfigured */ }
      credentialsInfo.push({
        id: s.id, label: s.label, url: s.url, enabled: s.enabled, kind: s.kind,
        description: s.description, allow: s.allow, hasToken,
      });
    }
    let secretConfigured = false;
    try { secretConfigured = (await credentials?.describe?.('CREWMATE_FEISHU_APP_SECRET'))?.configured === true; } catch { /* unconfigured */ }
    const feishuStatus = feishu?.status?.() ?? {
      connected: false,
      message: settingsRef.current.feishu.enabled ? '启动中' : '未启用',
      botName: '', botOpenId: undefined,
    };
    const auditList = [...tables.audit.entries()]
      .map(([k, v]) => ({ id: k, ...v }))
      .sort((a, b) => b.at - a.at).slice(0, 50);
    const pendingList = [...tables.pending.entries()]
      .map(([id, p]) => ({ id, ...p }))
      .filter((p) => p.state === 'open')
      .sort((a, b) => b.at - a.at);
    const accessRequests = [...tables.accessRequests.entries()]
      .map(([, v]) => v)
      .sort((a, b) => b.at - a.at).slice(0, 20);
    const taskList = [...tables.tasks.entries()].map(([, t]) => t);
    return {
      settings: {
        servers: credentialsInfo,
        primary: settingsRef.current.primary,
        provider: settingsRef.current.provider,
        model: settingsRef.current.model,
        pollSeconds: settingsRef.current.pollSeconds,
        notify: settingsRef.current.notify,
        retentionDays: settingsRef.current.retentionDays,
        feishu: { ...settingsRef.current.feishu, hasSecret: secretConfigured },
      },
      settingsSource,
      statePersistence,
      feishu: feishuStatus,
      accessRequests,
      audit: auditList,
      pending: pendingList,
      counts: {
        running: taskList.filter((t) => !isTerminal(t.status)).length,
        waiting: 0,
      },
    };
  }

  /** Persist non-secret settings. Prefer the credential record so live updates don't restart the plugin. */
  async function persistSettings(next) {
    if (credentials?.modifyRecord) {
      try {
        await credentials.modifyRecord(SETTINGS_RECORD_KEY, async () => ({ kind: 'grant', payload: { settings: next } }));
        settingsSource = 'record';
        return;
      } catch { /* fall back to config editor */ }
    }
    if (entry !== undefined && editor) {
      await editor.edit(entry, (current) => ({ ...current, settings: next }));
      settingsSource = 'config';
      return;
    }
    throw new McpError('当前环境无法持久化设置（缺少凭据存储与配置编辑器）', { code: 'PERSIST', definite: true });
  }

  async function saveSettings(rawSettings) {
    const next = normalizeSettings(rawSettings);
    // secrets: write/clear credential refs before persisting settings
    for (const s of next.servers) {
      const ref = serverTokenRef(s.id);
      const incoming = rawSettings?.servers?.find((x) => String(x?.id) === s.id);
      try {
        if (incoming?.clearToken === true) await credentials?.unset?.(ref);
        else if (typeof incoming?.token === 'string' && incoming.token.trim()) {
          await credentials?.set?.(ref, incoming.token.trim());
        }
      } catch (err) {
        throw new McpError(`保存令牌失败：${err?.message ?? err}`, { code: 'CREDENTIALS' });
      }
    }
    const feishuIncoming = rawSettings?.feishu;
    const secretChanged = Boolean(
      (typeof feishuIncoming?.secret === 'string' && feishuIncoming.secret.trim())
      || feishuIncoming?.clearSecret === true,
    );
    try {
      if (typeof feishuIncoming?.secret === 'string' && feishuIncoming.secret.trim()) {
        await credentials?.set?.('CREWMATE_FEISHU_APP_SECRET', feishuIncoming.secret.trim());
      } else if (feishuIncoming?.clearSecret === true) await credentials?.unset?.('CREWMATE_FEISHU_APP_SECRET');
    } catch (err) {
      throw new McpError(`保存飞书密钥失败：${err?.message ?? err}`, { code: 'CREDENTIALS' });
    }
    const previousFeishu = settingsRef.current.feishu;
    await persistSettings(next);
    settingsRef.current = next;
    registry = buildRegistry(next);
    // Whitelist/project changes take effect immediately without reconnecting the bot.
    const needsReconnect = !feishu
      || previousFeishu.enabled !== next.feishu.enabled
      || previousFeishu.appId !== next.feishu.appId
      || previousFeishu.domain !== next.feishu.domain
      || secretChanged
      || (next.feishu.enabled && !feishu.status().connected);
    if (needsReconnect) await startFeishu();
    await audit({ action: 'settings.save', source: 'ui', detail: settingsSource });
    return {
      ok: true,
      settingsSource,
      feishu: feishu?.status?.() ?? {
        connected: false,
        message: next.feishu.enabled ? '启动中' : '未启用',
        botName: '', botOpenId: undefined,
      },
    };
  }

  // ---- boot ----
  await startFeishu();
  await audit({ action: 'plugin.start', detail: `settings=${settingsSource}` });
  // stale 'processing' message markers from a previous crash: mark failed after grace
  for (const [k, v] of tables.messages.entries()) {
    if (v?.state === 'processing' && Date.now() - (v?.at ?? 0) > STALE_PROCESSING_MS) {
      await tables.messages.put(k, { ...v, state: 'done', outcome: 'interrupted' }).catch?.(() => {});
      try { await tables.messages.put(k, { ...v, state: 'done', outcome: 'interrupted' }); } catch { /* noop */ }
    }
  }
}
