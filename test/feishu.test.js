import test from 'node:test';
import assert from 'node:assert/strict';
import { Feishu, authorized, stripBotMention, verifyApp } from '../lib/feishu.js';

const SETTINGS = {
  enabled: true,
  appId: 'cli_test',
  domain: 'feishu',
  users: ['ou_alice'],
  groups: ['oc_team'],
  requireMention: true,
};

function event(patch = {}) {
  return {
    version: 1,
    channel: 'feishu',
    botId: 'cli_test',
    eventId: 'ev1',
    messageId: 'om_1',
    actor: { kind: 'user', id: 'ou_alice' },
    conversation: { kind: 'dm', id: 'oc_dm' },
    mentions: [],
    mentionedAccount: false,
    at: new Date().toISOString(),
    text: 'hello',
    reply: { messageId: 'om_1', conversationId: 'oc_dm', actorId: 'ou_alice' },
    ...patch,
  };
}

function makeSdk(overrides = {}) {
  const captured = { ws: null, handlers: undefined, client: null, replyCalls: [], getCalls: [] };
  const sdk = {
    Domain: { Feishu: 'feishu', Lark: 'lark' },
    LoggerLevel: { info: 1 },
    Client: class {
      constructor(cfg) {
        captured.client = cfg;
        this.im = { v1: { message: {
          get: async (args) => {
            captured.getCalls.push(args);
            if (overrides.get) return overrides.get(args);
            return { code: 0, data: { items: [{ message_id: args.path.message_id, chat_id: 'oc_dm', sender: { id: 'ou_alice' } }] } };
          },
          reply: async (args) => {
            captured.replyCalls.push(args);
            if (overrides.reply) return overrides.reply(args);
            return { code: 0, data: { message_id: 'om_reply' } };
          },
        } } };
      }
    },
    EventDispatcher: class {
      register(handlers) { captured.handlers = handlers; return this; }
    },
    WSClient: class {
      constructor(opts) {
        captured.ws = opts;
        captured.closed = false;
      }
      async start() { captured.started = true; captured.ws.onReady?.(); }
      close(args) { captured.closed = true; captured.closeArgs = args; }
    },
  };
  return { sdk, captured };
}

function makeFetch(overrides = {}) {
  return async (url) => {
    if (String(url).includes('app_access_token')) {
      if (overrides.token) return { json: async () => overrides.token };
      return { json: async () => ({ code: 0, app_access_token: 'tok' }) };
    }
    if (String(url).includes('bot/v3/info')) {
      if (overrides.bot) return { json: async () => overrides.bot };
      return { json: async () => ({ code: 0, bot: { open_id: 'ou_bot', app_name: 'Test bot' } }) };
    }
    throw new Error('unexpected url ' + url);
  };
}

test('authorized() fails closed on empty lists and unknown users/groups', () => {
  assert.equal(authorized(SETTINGS, event()), true);
  assert.equal(authorized(SETTINGS, event({ actor: { kind: 'user', id: 'ou_mallory' } })), false);
  assert.equal(authorized({ ...SETTINGS, users: [] }, event()), false);
  assert.equal(authorized(SETTINGS, event({ conversation: { kind: 'group', id: 'oc_team' } })), false);
  assert.equal(
    authorized(SETTINGS, event({ conversation: { kind: 'group', id: 'oc_team' }, mentionedAccount: true })), true);
  assert.equal(
    authorized({ ...SETTINGS, requireMention: false }, event({ conversation: { kind: 'group', id: 'oc_team' } })), true);
  assert.equal(
    authorized(SETTINGS, event({ conversation: { kind: 'group', id: 'oc_other' }, mentionedAccount: true })), false);
  assert.equal(authorized(SETTINGS, { ...event(), channel: 'slack' }), false);
  assert.equal(authorized(SETTINGS, null), false);
});

test('stripBotMention removes the bot placeholder only', () => {
  const e = event({
    text: '@_user_1 帮我跑测试 @_user_2',
    mentions: [{ id: 'ou_bot', key: '@_user_1' }, { id: 'ou_friend', key: '@_user_2' }],
    mentionedAccount: true,
    mentionedBotOpenId: 'ou_bot',
  });
  assert.equal(stripBotMention(e), '帮我跑测试 @_user_2');
});

test('verifyApp returns bot identity and rejects bad credentials', async () => {
  const bot = await verifyApp({ appId: 'cli_x', appSecret: 'secret', domain: 'feishu', fetchImpl: makeFetch() });
  assert.equal(bot.openId, 'ou_bot');
  assert.equal(bot.name, 'Test bot');
  await assert.rejects(
    () => verifyApp({ appId: 'cli_x', appSecret: 'bad', domain: 'feishu', fetchImpl: makeFetch({ token: { code: 10003 } }) }),
    /凭证校验失败/);
  await assert.rejects(
    () => verifyApp({ appId: 'cli_x', appSecret: 'bad', domain: 'feishu', fetchImpl: async () => { throw new TypeError('fetch failed'); } }),
    (err) => err.code === 'NETWORK');
});

test('standalone direct mode: starts WS, normalizes messages, ignores bots and non-text', async () => {
  const { sdk, captured } = makeSdk();
  const received = [];
  const feishu = new Feishu({
    settings: SETTINGS,
    getSecret: async () => 'secret',
    onEvent: async (e) => { received.push(e); return { accepted: true }; },
    sdk,
    fetchImpl: makeFetch(),
  });
  await feishu.start();
  assert.equal(captured.started, true);
  assert.equal(captured.client.appId, 'cli_test');
  const status = feishu.status();
  assert.equal(status.connected, true);
  assert.equal(status.botName, 'Test bot');
  assert.equal(status.botOpenId, 'ou_bot');
  assert.equal(received.length, 0);

  captured.handlers['im.message.receive_v1']({
    event_id: 'evt1',
    sender: { sender_type: 'user', sender_id: { open_id: 'ou_alice' } },
    message: {
      message_id: 'om_9', chat_id: 'oc_dm', chat_type: 'p2p', message_type: 'text',
      content: JSON.stringify({ text: '  跑一下构建  ' }),
      create_time: String(Date.now()),
    },
  });
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(received.length, 1);
  const normalized = received[0];
  assert.equal(normalized.text, '跑一下构建');
  assert.equal(normalized.actor.id, 'ou_alice');
  assert.equal(normalized.conversation.kind, 'dm');
  assert.equal(normalized.reply.messageId, 'om_9');
  assert.equal(authorized(SETTINGS, normalized), true);

  // bot-sent and non-text events are dropped before onEvent
  captured.handlers['im.message.receive_v1']({
    sender: { sender_type: 'bot', sender_id: { open_id: 'ou_bot' } },
    message: { message_id: 'om_10', chat_type: 'p2p', message_type: 'text', content: '{"text":"loop"}' },
  });
  captured.handlers['im.message.receive_v1']({
    sender: { sender_type: 'user', sender_id: { open_id: 'ou_alice' } },
    message: { message_id: 'om_11', chat_type: 'p2p', message_type: 'image', content: '{}' },
  });
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(received.length, 1);

  await feishu.stop();
  assert.equal(captured.closed, true);
  assert.deepEqual(captured.closeArgs, { force: true });
  assert.equal(feishu.status().connected, false);
});

test('direct start reports missing credentials and bad credentials', async () => {
  const { sdk } = makeSdk();
  const missing = new Feishu({ settings: SETTINGS, getSecret: async () => '', onEvent: async () => ({ accepted: true }), sdk, fetchImpl: makeFetch() });
  await assert.rejects(() => missing.start(), /缺少飞书 App Secret/);

  const wrong = new Feishu({ settings: SETTINGS, getSecret: async () => 'wrong', onEvent: async () => ({ accepted: true }), sdk, fetchImpl: makeFetch({ token: { code: 99991663 } }) });
  await assert.rejects(() => wrong.start(), /凭证校验失败/);
  assert.equal(wrong.status().connected, false);
  assert.match(wrong.status().message, /连接失败/);
});

test('disabled adapter stays offline without throwing', async () => {
  const { sdk, captured } = makeSdk();
  const feishu = new Feishu({ settings: { ...SETTINGS, enabled: false }, getSecret: async () => '', onEvent: async () => ({ accepted: true }), sdk, fetchImpl: makeFetch() });
  await feishu.start();
  assert.equal(feishu.status().connected, false);
  assert.equal(feishu.status().message, '未启用');
  assert.notEqual(captured.started, true);
});

test('reply verifies route, threads replies, and truncates long text', async () => {
  const { sdk, captured } = makeSdk();
  const feishu = new Feishu({ settings: SETTINGS, getSecret: async () => 'secret', onEvent: async () => ({ accepted: true }), sdk, fetchImpl: makeFetch() });
  await feishu.start();
  const route = { messageId: 'om_1', conversationId: 'oc_dm', actorId: 'ou_alice', threadId: 'omt_9' };
  // source mock must reflect threadId
  captured.getCalls.length = 0;
  // override get in this client via client replacement isn't easy; set reply target route and adjust mock below
  // Use a separate adapter with a matching-thread mock:
  const { sdk: sdk2, captured: c2 } = makeSdk({
    get: (args) => ({ code: 0, data: { items: [{ message_id: args.path.message_id, chat_id: 'oc_dm', sender: { id: 'ou_alice' }, thread_id: 'omt_9' }] } }),
  });
  const adapter = new Feishu({ settings: SETTINGS, getSecret: async () => 'secret', onEvent: async () => ({ accepted: true }), sdk: sdk2, fetchImpl: makeFetch() });
  await adapter.start();
  const out = await adapter.reply(event({ reply: route }), 'x'.repeat(5000));
  assert.equal(out.messageId, 'om_reply');
  assert.equal(c2.replyCalls.length, 1);
  assert.equal(c2.replyCalls[0].data.reply_in_thread, true);
  assert.ok(c2.replyCalls[0].data.content.length < 5000);
  const parsed = JSON.parse(c2.replyCalls[0].data.content);
  assert.ok(parsed.text.length <= 3800);
  assert.ok(parsed.text.endsWith('…'));
  await adapter.stop();
  await feishu.stop();
});

test('reply refuses stale routes and ambiguous outcomes without resend', async () => {
  const { sdk, captured } = makeSdk({
    get: () => ({ code: 0, data: { items: [{ message_id: 'om_1', chat_id: 'oc_other', sender: { id: 'ou_alice' } }] } }),
  });
  const feishu = new Feishu({ settings: SETTINGS, getSecret: async () => 'secret', onEvent: async () => ({ accepted: true }), sdk, fetchImpl: makeFetch() });
  await feishu.start();
  await assert.rejects(() => feishu.reply(event(), 'hi'), (err) => err.code === 'STALE_ROUTE');
  assert.equal(captured.replyCalls.length, 0);

  const { sdk: sdk2, captured: c2 } = makeSdk({ reply: async () => { throw new Error('timeout'); } });
  const adapter = new Feishu({ settings: SETTINGS, getSecret: async () => 'secret', onEvent: async () => ({ accepted: true }), sdk: sdk2, fetchImpl: makeFetch() });
  await adapter.start();
  await assert.rejects(() => adapter.reply(event(), 'hi'), (err) => err.code === 'REPLY_UNKNOWN');
  assert.equal(c2.replyCalls.length, 1, 'must not resend after ambiguous failure');
  await feishu.stop();
  await adapter.stop();
});
