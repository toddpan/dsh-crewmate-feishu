import test from 'node:test';
import assert from 'node:assert/strict';
import { Registry, extractToolPayload, _internal } from '../lib/mcp.js';

const SERVERS = [
  { id: 'crew', label: 'Crew', url: 'https://crewmate.example.com/mcp', enabled: true, kind: 'crew', allow: [] },
  { id: 'tools', label: 'Tools', url: 'http://127.0.0.1:9/mcp', enabled: true, kind: 'tool', allow: ['search'] },
];

function rpcResult(businessPayload) {
  return {
    content: [{ type: 'text', text: JSON.stringify(businessPayload) }],
    structuredContent: { contractVersion: 'test.1', ok: businessPayload?.ok !== false, data: businessPayload },
    isError: businessPayload?.ok === false,
  };
}

/** Minimal MCP server stub over fetch. */
function makeFetch(handlers) {
  const calls = [];
  return {
    calls,
    fetch: async (url, init) => {
      const body = JSON.parse(init.body);
      calls.push({ url: String(url), body, headers: init.headers, init });
      for (const handler of handlers) {
        const response = handler(body, init);
        if (response) return response;
      }
      throw new Error('unhandled rpc ' + body.method);
    },
  };
}

function jsonResponse(payload, headers = {}) {
  return new Response(JSON.stringify(payload), { status: 200, headers: { 'Content-Type': 'application/json', ...headers } });
}

function sseResponse(payload, headers = {}) {
  const chunks = new TextEncoder().encode(`: ping\n\ndata: ${JSON.stringify(payload)}\n\n`);
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(chunks);
      controller.close();
    },
  });
  return new Response(stream, { status: 200, headers: { 'Content-Type': 'text/event-stream', ...headers } });
}

function baseHandlers(state) {
  return [
    (body, init) => {
      if (body.method !== 'initialize') return null;
      return jsonResponse({
        jsonrpc: '2.0', id: body.id,
        result: { protocolVersion: '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'stub', version: '1.2.3' } },
      }, { 'Mcp-Session-Id': 'sess-1', ...(init ? {} : {}) });
    },
    (body) => {
      if (body.method === 'notifications/initialized') return new Response(null, { status: 202 });
      return null;
    },
    (body) => {
      if (body.method !== 'tools/list') return null;
      const page = body.params?.cursor ? state.page2 : state.page1;
      return jsonResponse({ jsonrpc: '2.0', id: body.id, result: page });
    },
    (body) => {
      if (body.method !== 'tools/call') return null;
      return jsonResponse({ jsonrpc: '2.0', id: body.id, result: rpcResult(state.onCall(body.params)) });
    },
  ];
}

test('server URL validation', () => {
  assert.throws(() => _internal.assertServerUrl('ftp://x'), /https/);
  assert.throws(() => _internal.assertServerUrl('https://user:pass@x'), /凭据/);
  assert.throws(() => _internal.assertServerUrl('https://x?token=1'), /凭据/);
  assert.throws(() => _internal.assertServerUrl('http://10.0.0.5/mcp'), /https/);
  assert.equal(_internal.assertServerUrl('https://x/mcp').protocol, 'https:');
  assert.equal(_internal.assertServerUrl('http://localhost:9/mcp').hostname, 'localhost');
});

test('handshake, session header and paged tools/list', async () => {
  const state = {
    page1: { tools: [{ name: 'a' }, { name: 'b' }], nextCursor: 'p2' },
    page2: { tools: [{ name: 'search', annotations: { readOnlyHint: true } }] },
    onCall: () => ({ ok: true }),
  };
  const fake = makeFetch(baseHandlers(state));
  const registry = new Registry({ servers: SERVERS, getToken: async () => 'tk', fetchImpl: fake.fetch });
  const probe = await registry.probe('tools');
  assert.equal(probe.name, 'stub');
  assert.equal(probe.version, '1.2.3');
  assert.deepEqual(probe.tools, ['a', 'b', 'search']);
  assert.equal(probe.readOnly, false, 'tools without readOnlyHint are not read-only');
  const sessioned = fake.calls.filter((c) => c.body.method !== 'initialize');
  assert.ok(sessioned.every((c) => c.headers['Mcp-Session-Id'] === 'sess-1'), 'session header sent');
  assert.ok(sessioned.every((c) => c.headers.Authorization === 'Bearer tk'), 'bearer token fresh per call');
  assert.ok(sessioned.every((c) => c.headers['MCP-Protocol-Version'] === '2025-06-18'));
  registry.close();
});

test('SSE responses are parsed', async () => {
  const state = {
    page1: { tools: [{ name: 'search', annotations: { readOnlyHint: true } }] },
    page2: { tools: [] },
    onCall: () => ({ ok: true, value: 42 }),
  };
  const handlers = baseHandlers(state);
  // Route every tools/call through SSE for this scenario.
  const sseFirst = [
    (body) => (body.method === 'tools/call' ? sseResponse({ jsonrpc: '2.0', id: body.id, result: rpcResult({ ok: true, via: 'sse' }) }) : null),
    ...handlers,
  ];
  const fake = makeFetch(sseFirst);
  const registry = new Registry({ servers: SERVERS, getToken: async () => '', fetchImpl: fake.fetch });
  const out = await registry.call('tools', 'search', {});
  assert.equal(out.via, 'sse');
  registry.close();
});

test('crew() maps WorkBuddy actions with string paging', async () => {
  const seen = [];
  const state = {
    page1: { tools: [] }, page2: { tools: [] },
    onCall: (params) => {
      seen.push(params);
      if (params.name === 'workbuddy_task_manage' && params.arguments.action === 'list') {
        return { ok: true, tasks: [{ id: 't1', title: 'Demo', status: 'running', running: true, updatedAt: 1 }], total: 1, hasMore: false };
      }
      if (params.name === 'workbuddy_task_manage' && params.arguments.action === 'create') {
        return { ok: true, taskId: 't9', title: 'Demo', status: 'running', running: true };
      }
      return { ok: true };
    },
  };
  const fake = makeFetch(baseHandlers(state));
  const registry = new Registry({ servers: SERVERS, getToken: async () => '', fetchImpl: fake.fetch });
  const list = await registry.crew('crew', 'list', { limit: 30, offset: 60, keyword: 'demo', status: 'running' });
  assert.equal(list.tasks[0].id, 't1');
  const listCall = seen.find((p) => p.arguments.action === 'list');
  assert.equal(listCall.arguments.limit, '30');
  assert.equal(listCall.arguments.offset, '60');
  const created = await registry.crew('crew', 'create', { title: 'Demo', message: 'do it', projectId: 'p1' });
  assert.equal(created.taskId, 't9');
  const createCall = seen.find((p) => p.arguments.action === 'create');
  assert.equal(createCall.arguments.projectId, 'p1');
  await assert.rejects(() => registry.crew('crew', 'unknown', {}), /未知动作/);
  registry.close();
});

test('tool servers enforce the allow list; business failures carry biz data', async () => {
  const state = {
    page1: { tools: [] }, page2: { tools: [] },
    onCall: (params) => {
      if (params.name === 'search') return { ok: false, code: 'CHAT_TARGET_REQUIRED', error: '需要指定会话目标', targets: [{ id: 'a', kind: 'member' }] };
      return { ok: true };
    },
  };
  const fake = makeFetch(baseHandlers(state));
  const registry = new Registry({ servers: SERVERS, getToken: async () => '', fetchImpl: fake.fetch });
  await assert.rejects(() => registry.call('tools', 'malicious', {}), /允许列表/);
  await assert.rejects(() => registry.call('crew', 'search', {}), /不是工具类型/);
  await assert.rejects(async () => {
    await registry.call('tools', 'search', {});
  }, (err) => {
    assert.equal(err.code, 'CHAT_TARGET_REQUIRED');
    assert.equal(err.definite, true);
    assert.deepEqual(err.biz?.targets, [{ id: 'a', kind: 'member' }]);
    return true;
  });
  registry.close();
});

test('transport failures classify definite vs retryable', async () => {
  const deny = makeFetch([
    () => new Response('no', { status: 401 }),
  ]);
  const registry1 = new Registry({ servers: SERVERS, getToken: async () => '', fetchImpl: deny.fetch });
  await assert.rejects(() => registry1.probe('crew'), (err) => err.code === 'AUTH' && err.definite === true);
  registry1.close();

  const redirect = makeFetch([
    () => new Response(null, { status: 302, headers: { Location: 'https://elsewhere.example.com/mcp' } }),
  ]);
  const registry2 = new Registry({ servers: SERVERS, getToken: async () => '', fetchImpl: redirect.fetch });
  await assert.rejects(() => registry2.probe('crew'), (err) => err.code === 'REDIRECT_REFUSED' && err.definite === false);
  registry2.close();

  const down = makeFetch([]);
  down.fetch = async () => { throw new TypeError('fetch failed'); };
  const registry3 = new Registry({ servers: SERVERS, getToken: async () => '', fetchImpl: down.fetch });
  await assert.rejects(() => registry3.probe('crew'), (err) => err.code === 'NETWORK' && err.definite === false);
  registry3.close();
});

test('extractToolPayload folds and unwraps payloads', () => {
  const plain = extractToolPayload(rpcResult({ ok: true, taskId: 'x' }));
  assert.equal(plain.taskId, 'x');
  const folded = extractToolPayload({
    content: [{ type: 'text', text: JSON.stringify({ ok: true, big: true }) }],
    structuredContent: { contractVersion: 'v', ok: true, data: { keyCount: 2, keys: ['ok', 'big'], fullData: 'content[0].text' } },
    isError: false,
  });
  assert.equal(folded.big, true);
  const textOnly = extractToolPayload({ content: [{ type: 'text', text: 'plain answer' }], isError: false });
  assert.equal(textOnly.text, 'plain answer');
  assert.throws(() => extractToolPayload({ content: [{ type: 'text', text: 'bad' }], isError: true }), /bad/);
});

test('crewRead exposes only allow-listed read actions and arguments', async () => {
  const calls = [];
  const state = {
    page1: { tools: [] }, page2: { tools: [] },
    onCall: (params) => {
      calls.push(params);
      if (params.name === 'workbuddy_agent_manage' && params.arguments.action === 'list') {
        return { ok: true, total: 15, agents: [{ id: 'a1', name: '苦力兔', enabled: true }] };
      }
      if (params.name === 'workbuddy_planner_manage') {
        return { ok: true, nodes: [{ nodeRef: 'mapping:p1', name: 'N1', online: true }] };
      }
      return { ok: true };
    },
  };
  const fake = makeFetch(baseHandlers(state));
  const registry = new Registry({ servers: SERVERS, getToken: async () => '', fetchImpl: fake.fetch });

  const agents = await registry.crewRead('crew', 'workbuddy_agent_manage', { action: 'list', fields: ['systemPrompt', 'workDir'], limit: 50 });
  assert.equal(agents.total, 15);
  assert.equal(calls[0].arguments.fields, 'systemPrompt,workDir');
  assert.equal(calls[0].arguments.limit, '50');
  const planner = await registry.crewRead('crew', 'workbuddy_planner_manage', { action: 'get' });
  assert.equal(planner.nodes[0].online, true);

  await assert.rejects(
    () => registry.crewRead('crew', 'workbuddy_agent_manage', { action: 'delete', agentId: 'a1' }),
    (err) => err.code === 'FORBIDDEN_TOOL');
  await assert.rejects(
    () => registry.crewRead('crew', 'workbuddy_agent_manage', { action: 'list', bogus: 'x' }),
    (err) => err.code === 'FORBIDDEN_TOOL');
  await assert.rejects(
    () => registry.crewRead('crew', 'workbuddy_agent_manage', { action: 'detail' }),
    (err) => err.code === 'INVALID_PARAM');
  await assert.rejects(
    () => registry.crewRead('crew', 'workbuddy_task_chat', { taskId: 't1' }),
    (err) => err.code === 'FORBIDDEN_TOOL');
  await assert.rejects(
    () => registry.crewRead('crew', 'workbuddy_task_status', { taskId: 't1', detail: 'full' }),
    (err) => err.code === 'INVALID_PARAM');
  await assert.rejects(
    () => registry.crewRead('crew', 'workbuddy_memory_recall', {}),
    (err) => err.code === 'INVALID_PARAM');
  assert.equal(calls.length, 2, 'rejected calls never reach the MCP server');
  registry.close();
});
