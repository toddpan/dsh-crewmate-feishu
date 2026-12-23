import test from 'node:test';
import assert from 'node:assert/strict';
import { Feishu, listBots, authorized, stripBotMention } from '../lib/feishu.js';

const BASE_SETTINGS = {
  enabled: true,
  mode: 'bridge',
  botId: 'bot1',
  fingerprint: 'f'.repeat(64),
  users: ['ou_alice'],
  groups: ['oc_team'],
  requireMention: true,
};

function event(patch = {}) {
  return {
    version: 1,
    channel: 'feishu',
    botId: 'bot1',
    fingerprint: 'f'.repeat(64),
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

test('authorized() fails closed', () => {
  assert.equal(authorized(BASE_SETTINGS, event()), true);
  assert.equal(authorized(BASE_SETTINGS, event({ actor: { kind: 'user', id: 'ou_mallory' } })), false, 'unknown user denied');
  assert.equal(authorized({ ...BASE_SETTINGS, users: [] }, event()), false, 'empty whitelist denies dm');
  assert.equal(authorized(BASE_SETTINGS, event({ conversation: { kind: 'group', id: 'oc_team' } })), false, 'group without mention denied');
  assert.equal(
    authorized(BASE_SETTINGS, event({ conversation: { kind: 'group', id: 'oc_team' }, mentionedAccount: true })),
    true,
  );
  assert.equal(
    authorized({ ...BASE_SETTINGS, requireMention: false }, event({ conversation: { kind: 'group', id: 'oc_team' } })),
    true,
  );
  assert.equal(
    authorized(BASE_SETTINGS, event({ conversation: { kind: 'group', id: 'oc_other' }, mentionedAccount: true })),
    false,
    'unknown group denied',
  );
  assert.equal(
    authorized({ ...BASE_SETTINGS, fingerprint: '0'.repeat(64) }, event()),
    false,
    'fingerprint mismatch denied',
  );
  assert.equal(authorized(BASE_SETTINGS, { ...event(), channel: 'slack' }), false);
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

test('listBots maps bridge accounts defensively', async () => {
  const bridge = {
    async listBots() { return [{ id: 'b1', name: 'n1' }, { id: 'b2' }]; },
    async describeBot(id) {
      if (id === 'b1') return { connected: true, account: { fingerprint: 'a'.repeat(64), name: 'Feishu bot' }, capabilities: ['exclusive-text-consumer', 'reply-text-checked'] };
      throw new Error('down');
    },
  };
  const bots = await listBots(bridge);
  assert.equal(bots.length, 2);
  assert.equal(bots[0].fingerprint, 'a'.repeat(64));
  assert.equal(bots[0].connected, true);
  assert.deepEqual(bots[0].capabilities, ['exclusive-text-consumer', 'reply-text-checked']);
  assert.equal(bots[1].connected, false);
  assert.deepEqual(await listBots(undefined), []);
});

test('bridge reply uses replyChecked and truncates long text', async () => {
  let captured;
  const bridge = {
    async replyChecked(botId, route, text, options) {
      captured = { botId, route, text, options };
      return { sent: true, messageId: 'om_reply' };
    },
  };
  const feishu = new Feishu({ settings: BASE_SETTINGS, bridge, getSecret: async () => '' });
  const out = await feishu.reply(event({ reply: { messageId: 'om_1', conversationId: 'oc_dm', actorId: 'ou_alice', threadId: 'omt_9' } }), 'x'.repeat(5000));
  assert.equal(out.messageId, 'om_reply');
  assert.equal(captured.botId, 'bot1');
  assert.equal(captured.route.threadId, 'omt_9');
  assert.equal(captured.options.expectedFingerprint, BASE_SETTINGS.fingerprint);
  assert.ok(captured.text.length <= 3800);
  assert.ok(captured.text.endsWith('…'));
});

test('bridge start requires exclusive capabilities', async () => {
  const weakBridge = {
    async describeBot() { return { connected: true, account: { fingerprint: BASE_SETTINGS.fingerprint }, capabilities: ['reply-text-checked'] }; },
    async consumeInbound() { throw new Error('should not be called'); },
  };
  const feishu = new Feishu({ settings: BASE_SETTINGS, bridge: weakBridge, getSecret: async () => '', onEvent: async () => ({ accepted: true }) });
  await assert.rejects(() => feishu.start(), /exclusive-text-consumer/);
});

test('direct mode normalizes SDK events and verifies the app', async () => {
  const captured = { handlers: undefined, started: false };
  const sdk = {
    Domain: { Feishu: 'feishu', Lark: 'lark' },
    LoggerLevel: { info: 1 },
    Client: class { constructor(cfg) { captured.client = cfg; } },
    EventDispatcher: class {
      register(handlers) { captured.handlers = handlers; return this; }
    },
    WSClient: class {
      async start() { captured.started = true; }
      disconnect() { /* noop */ }
    },
  };
  const fetchImpl = async (url) => {
    if (String(url).includes('app_access_token')) {
      return { json: async () => ({ code: 0, app_access_token: 'tok' }) };
    }
    return { json: async () => ({ code: 0, bot: { open_id: 'ou_bot', app_name: 'Test bot' } }) };
  };
  const received = [];
  const feishu = new Feishu({
    settings: { ...BASE_SETTINGS, mode: 'direct', appId: 'cli_x', domain: 'feishu' },
    bridge: undefined,
    getSecret: async () => 'sec',
    onEvent: async (e) => { received.push(e); return { accepted: true }; },
    sdk,
    fetchImpl,
  });
  await feishu.start();
  assert.equal(captured.started, true);
  assert.equal(received.length, 0, 'nothing delivered before SDK events');
  captured.handlers['im.message.receive_v1']({
    event_id: 'evt1',
    sender: { sender_type: 'user', sender_id: { open_id: 'ou_alice' } },
    message: {
      message_id: 'om_9', chat_id: 'oc_dm', chat_type: 'p2p', message_type: 'text',
      content: JSON.stringify({ text: '  跑一下构建  ' }),
      create_time: String(Date.now()),
    },
  });
  await new Promise((resolve) => setTimeout(resolve, 30));
  assert.equal(received.length, 1);
  const normalized = received[0];
  assert.equal(normalized.text, '跑一下构建');
  assert.equal(normalized.actor.id, 'ou_alice');
  assert.equal(normalized.conversation.kind, 'dm');
  assert.equal(normalized.reply.messageId, 'om_9');
  assert.equal(authorized({ ...BASE_SETTINGS, mode: 'direct' }, normalized), true);

  // bot-sent and non-text events are dropped before onEvent
  captured.handlers['im.message.receive_v1']({
    sender: { sender_type: 'bot', sender_id: { open_id: 'ou_bot' } },
    message: { message_id: 'om_10', chat_type: 'p2p', message_type: 'text', content: '{"text":"loop"}' },
  });
  captured.handlers['im.message.receive_v1']({
    sender: { sender_type: 'user', sender_id: { open_id: 'ou_alice' } },
    message: { message_id: 'om_11', chat_type: 'p2p', message_type: 'image', content: '{}' },
  });
  await new Promise((resolve) => setTimeout(resolve, 30));
  assert.equal(received.length, 1);
  await feishu.stop();
});

test('direct verification rejects bad credentials', async () => {
  const sdk = {
    Domain: { Feishu: 'feishu', Lark: 'lark' }, LoggerLevel: { info: 1 },
    Client: class {}, EventDispatcher: class { register() { return this; } }, WSClient: class { start() {} },
  };
  const fetchImpl = async () => ({ json: async () => ({ code: 99991663, msg: 'bad secret' }) });
  const feishu = new Feishu({
    settings: { ...BASE_SETTINGS, mode: 'direct', appId: 'cli_x' },
    getSecret: async () => 'wrong',
    onEvent: async () => ({ accepted: true }),
    sdk, fetchImpl,
  });
  await assert.rejects(() => feishu.start(), /凭证校验失败/);
});
