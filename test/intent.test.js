import test from 'node:test';
import assert from 'node:assert/strict';
import { decide, _internal } from '../lib/intent.js';

function fakeLlm(responses) {
  let i = 0;
  return {
    async *stream() {
      const response = responses[Math.min(i++, responses.length - 1)];
      if (response?.throw) {
        yield { type: 'finish', reason: { kind: 'error', failure: { message: response.throw } } };
        return;
      }
      yield { type: 'text-delta', index: 0, text: response };
      yield { type: 'finish', reason: { kind: 'stop' } };
    },
  };
}

test('collects real DSH StreamChunks (type/text-delta) and block-end fallback', async () => {
  const deltaLlm = {
    async *stream() {
      yield { type: 'block-start', index: 0, blockType: 'text' };
      yield { type: 'text-delta', index: 0, text: '你好' };
      yield { type: 'reasoning-delta', index: 1, text: '内部思考' };
      yield { type: 'text-delta', index: 0, text: '，我是机器人' };
      yield { type: 'block-end', index: 0, block: { type: 'text', text: '你好，我是机器人' } };
      yield { type: 'finish', reason: { kind: 'stop' } };
    },
  };
  const out = await decide({
    llm: deltaLlm, provider: 'p', model: 'm', settings: {}, registry: undefined,
    text: '在吗', history: [], task: null,
  });
  assert.equal(out.kind, 'answer');
  assert.equal(out.text, '你好，我是机器人');

  const blockOnlyLlm = {
    async *stream() {
      yield { type: 'block-end', index: 0, block: { type: 'text', text: '{"kind":"answer","text":"在的"}' } };
      yield { type: 'finish', reason: { kind: 'stop' } };
    },
  };
  const out2 = await decide({
    llm: blockOnlyLlm, provider: 'p', model: 'm', settings: {}, registry: undefined,
    text: '在吗', history: [], task: null,
  });
  assert.equal(out2.kind, 'answer');
  assert.equal(out2.text, '在的');
});

const TOOLS_SETTINGS = {
  servers: [
    { id: 'srv', label: 'Tools', kind: 'tool', enabled: true, allow: ['search'] },
  ],
};
const stubRegistry = {
  server: (id) => ({ id }),
  tools: async () => [
    { name: 'search', description: 'search stuff', inputSchema: { type: 'object', properties: { q: { type: 'string' } }, required: ['q'] }, annotations: { readOnlyHint: true } },
    { name: 'danger', description: 'writes', annotations: { readOnlyHint: false } },
    { name: 'unknown', description: 'not in allow list' },
  ],
  call: async (id, name, args) => ({ name, args, hits: 3 }),
};

test('dispatch passes the original text through untouched', async () => {
  const text = '修复登录页的 bug 并补测试';
  const out = await decide({
    llm: fakeLlm(['{"kind":"dispatch","message":"模型试图改写的内容","title":"假标题"}']),
    provider: 'p', model: 'm', settings: {}, registry: undefined,
    text, history: [], task: null,
  });
  assert.equal(out.kind, 'dispatch');
  assert.equal(out.message, text, 'model-provided message must be ignored');
  assert.ok(out.title.length <= 40);
});

test('answer and status decisions', async () => {
  const answer = await decide({
    llm: fakeLlm(['{"kind":"answer","text":"当前任务在跑，预计 5 分钟。"}']),
    provider: 'p', model: 'm', settings: {}, registry: undefined,
    text: '现在怎么样了', history: [], task: { taskId: 't1', title: 'x', status: 'running', running: true },
  });
  assert.equal(answer.kind, 'answer');
  assert.match(answer.text, /5 分钟/);
  const status = await decide({
    llm: fakeLlm(['```json\n{"kind":"status"}\n```']),
    provider: 'p', model: 'm', settings: {}, registry: undefined, text: '进度?', history: [], task: null,
  });
  assert.equal(status.kind, 'status');
});

test('context challenge instructions explicitly route to an answer using chat history', async () => {
  const llm = {
    async *stream(options) {
      const system = options.messages[0].content[0].text;
      assert.match(system, /上下文规则/);
      assert.match(system, /不要把这类话派发成任务/);
      const context = JSON.parse(options.messages[1].content[0].text);
      assert.deepEqual(context.recentChat, [
        { role: 'user', text: '列出平台智能体' },
        { role: 'assistant', text: '我会先查询 CrewMate 平台。' },
      ]);
      assert.equal(context.userMessage, '你没有上下文吗');
      yield { type: 'text-delta', index: 0, text: '{"kind":"answer","text":"有的，我能看到你刚才让我列出平台智能体。"}' };
      yield { type: 'finish', reason: { kind: 'stop' } };
    },
  };
  const out = await decide({
    llm, provider: 'p', model: 'm', settings: {}, registry: undefined,
    text: '你没有上下文吗',
    history: [
      { role: 'user', text: '列出平台智能体' },
      { role: 'assistant', text: '我会先查询 CrewMate 平台。' },
    ],
    task: { taskId: 'task-1', title: '列出平台智能体', status: 'completed', running: false },
  });
  assert.equal(out.kind, 'answer');
  assert.match(out.text, /刚才让我列出平台智能体/);
});

test('non-JSON model output degrades to an answer', async () => {
  const out = await decide({
    llm: fakeLlm(['好的，任务正在运行，无需派发。']),
    provider: 'p', model: 'm', settings: {}, registry: undefined, text: 'hi', history: [], task: null,
  });
  assert.equal(out.kind, 'answer');
  assert.match(out.text, /任务正在运行/);
});

test('read-only tool loop: allowed tool is executed, results feed the final decision', async () => {
  const calls = [];
  const registry = {
    ...stubRegistry,
    call: async (id, name, args) => { calls.push({ id, name, args }); return { answer: '42' }; },
  };
  const llm = fakeLlm([
    '{"kind":"tool","server":"srv","tool":"search","args":{"q":" policies","extra":1}}',
    '{"kind":"answer","text":"根据查询：42 条结果"}',
  ]);
  const out = await decide({
    llm, provider: 'p', model: 'm', settings: TOOLS_SETTINGS, registry,
    text: '查一下政策里写了什么', history: [], task: null,
  });
  assert.equal(out.kind, 'answer');
  assert.match(out.text, /42/);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].name, 'search');
  assert.equal(calls[0].args.q, ' policies'); // string coercion, undeclared "extra" dropped
});

test('tool guardrails: disallowed or write tools never execute', async () => {
  const calls = [];
  const registry = { ...stubRegistry, call: async (...a) => { calls.push(a); return {}; } };
  const llm = fakeLlm([
    '{"kind":"tool","server":"srv","tool":"danger","args":{}}',
    '{"kind":"answer","text":"改用回答"}',
  ]);
  const out = await decide({
    llm, provider: 'p', model: 'm', settings: TOOLS_SETTINGS, registry, text: 'x', history: [], task: null,
  });
  assert.equal(out.kind, 'answer');
  assert.equal(calls.length, 0, 'write-annotated tool must not run');
});

test('tool rounds are bounded', async () => {
  const registry = stubRegistry;
  const llm = fakeLlm(['{"kind":"tool","server":"srv","tool":"search","args":{"q":"a"}}']);
  const out = await decide({
    llm, provider: 'p', model: 'm', settings: TOOLS_SETTINGS, registry, text: 'x', history: [], task: null,
  });
  assert.equal(out.kind, 'answer');
  assert.match(out.text, /上限/);
});

test('llm failures surface with a stable code', async () => {
  await assert.rejects(() => decide({
    llm: fakeLlm([{ throw: 'quota' }]),
    provider: 'p', model: 'm', settings: {}, registry: undefined, text: 'x', history: [], task: null,
  }), (err) => err.code === 'LLM_FAILED' && /quota/.test(err.message));
});

test('helpers', () => {
  assert.deepEqual(_internal.deriveTitle('第一行\n第二行'), '第一行');
  assert.equal(_internal.extractJson('前缀 {"kind":"status"} 后缀')?.kind, 'status');
  assert.equal(_internal.extractJson('no json'), undefined);
  const args = _internal.validateArgs(
    { type: 'object', properties: { n: { type: 'number' }, b: { type: 'boolean' } }, required: ['n'] },
    { n: '5', b: 'true', junk: 'x' },
  );
  assert.equal(args.n, 5);
  assert.equal(args.b, true);
  assert.equal(args.junk, undefined);
  assert.throws(() => _internal.validateArgs({ required: ['n'], properties: { n: {} } }, {}));
});

test('injects Crewmate read-only MCP tools and executes the model tool call', async () => {
  const calls = [];
  const crewRegistry = {
    server: (id) => ({ id }),
    crewRead: async (serverId, toolName, args) => {
      calls.push({ serverId, toolName, args });
      return { ok: true, total: 15, agents: [{ id: 'a1', name: '苦力兔', enabled: true }] };
    },
  };
  const llm = {
    requests: [],
    async *stream(options) {
      this.requests.push(options);
      const text = this.requests.length === 1
        ? '{"kind":"tool","server":"crew","tool":"workbuddy_agent_manage","args":{"action":"list","fields":"fields","limit":"50"}}'
        : '{"kind":"answer","text":"Crewmate 上共有 15 个已启用的智能体可以先待命。"}';
      yield { type: 'text-delta', index: 0, text };
      yield { type: 'finish', reason: { kind: 'stop' } };
    },
  };
  const out = await decide({
    llm, provider: 'p', model: 'm',
    settings: { servers: [{ id: 'crew', label: 'Crewmate', kind: 'crew', enabled: true }] },
    registry: crewRegistry,
    text: '现在有多少智能体可以待命', history: [], task: null,
  });
  assert.equal(out.kind, 'answer');
  assert.match(out.text, /15 个/);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].toolName, 'workbuddy_agent_manage');
  assert.equal(calls[0].args.action, 'list');
  // The model prompt must actually contain the Crewmate MCP catalog and returned tool data.
  const system = llm.requests[0].messages[0].content[0].text;
  assert.match(system, /workbuddy_agent_manage/);
  const toolTurn = llm.requests[1].messages.find((m) => m.role === 'user' && String(m.content[0].text).includes('"tool":"crew/workbuddy_agent_manage"'));
  assert.ok(toolTurn, 'tool result fed back to model');
  assert.match(toolTurn.content[0].text, /15/);
  assert.match(toolTurn.content[0].text, /苦力兔/);
});
