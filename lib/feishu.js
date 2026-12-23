/**
 * Feishu adapter for the Crewmate plugin.
 *
 * Two access modes:
 * - `bridge`  : exclusive text intake through the same-Host `dshIm` service
 *   (inboundVersion 1, consumeInbound / replyChecked). Reuses dsh-im's verified
 *   bot identity; the bot switches to external-consumer mode.
 * - `direct`  : standalone app via @larksuiteoapi/node-sdk WSClient. Use a
 *   dedicated Feishu app; sharing one app with another bot disconnects the
 *   other bot's long connection.
 *
 * Both modes deliver the same normalized text event (dsh-im external event v1
 * shape) and reply through the verified original route. Non-text messages are
 * not executed; in direct mode a bounded notice is sent instead.
 */

const MAX_REPLY_CHARS = 3800;
const MAX_TEXT_CHARS = 16000;

export class FeishuError extends Error {
  constructor(message, { code = 'FEISHU_FAILED', definite = false } = {}) {
    super(message);
    this.name = 'FeishuError';
    this.code = code;
    this.definite = definite;
  }
}

function identifier(value) {
  return typeof value === 'string' && value.length > 0 && value.length <= 512 ? value : undefined;
}

/** Domain to API base for direct-mode REST verification. */
function apiBase(domain) {
  return domain === 'lark' ? 'https://open.larksuite.com' : 'https://open.feishu.cn';
}

/**
 * Authorization gate shared by both modes and re-checked after Host restarts.
 * Empty whitelist = deny everything (fail closed).
 */
export function authorized(settings, event) {
  if (!event || event.channel !== 'feishu') return false;
  const actorId = event?.actor?.id;
  const chatId = event?.conversation?.id;
  if (!actorId || !chatId) return false;
  if (settings.fingerprint && event.fingerprint && settings.fingerprint !== event.fingerprint) return false;
  if (event.conversation.kind === 'dm') {
    return Array.isArray(settings.users) && settings.users.includes(actorId);
  }
  if (event.conversation.kind === 'group') {
    if (!Array.isArray(settings.groups) || !settings.groups.includes(chatId)) return false;
    if (settings.requireMention && !event.mentionedAccount) return false;
    return true;
  }
  return false;
}

/** Strip the bot mention placeholder from the text (mention keys like @_user_1). */
export function stripBotMention(event) {
  let text = String(event?.text || '');
  for (const m of event?.mentions || []) {
    if (m?.id && m?.key && event.mentionedAccount && m.id === event.mentionedBotOpenId) {
      text = text.split(m.key).join('');
    }
  }
  return text.trim();
}

export async function listBots(bridge) {
  if (!bridge || typeof bridge.listBots !== 'function') return [];
  try {
    const entries = await bridge.listBots();
    const bots = [];
    for (const entry of Array.isArray(entries) ? entries : []) {
      const id = entry?.id ?? entry?.botId;
      if (!id) continue;
      let detail = {};
      try {
        if (typeof bridge.describeBot === 'function') detail = await bridge.describeBot(id) ?? {};
      } catch { /* unreachable bot: keep the listing row */ }
      const account = detail.account ?? {};
      bots.push({
        id: String(id),
        name: String(account.name || entry?.name || id),
        fingerprint: String(account.fingerprint || detail?.account?.fingerprint || entry?.fingerprint || ''),
        connected: Boolean(detail.connected ?? entry?.connected),
        capabilities: Array.isArray(detail.capabilities) ? detail.capabilities : [],
      });
    }
    return bots;
  } catch {
    return [];
  }
}

/** Verify a direct-mode app and resolve its bot open_id via REST (no SDK call shape risk). */
async function verifyDirectApp({ appId, appSecret, domain, fetchImpl }) {
  const doFetch = fetchImpl || fetch;
  const base = apiBase(domain);
  const tokenRes = await doFetch(`${base}/open-apis/auth/v3/app_access_token/internal`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ app_id: appId, app_secret: appSecret }),
  });
  const tokenBody = await tokenRes.json().catch(() => ({}));
  if (tokenBody?.code !== 0 || !tokenBody?.app_access_token) {
    throw new FeishuError(`飞书应用凭证校验失败（code ${tokenBody?.code ?? tokenRes.status}）`, { code: 'AUTH', definite: true });
  }
  const botRes = await doFetch(`${base}/open-apis/bot/v3/info`, {
    headers: { Authorization: `Bearer ${tokenBody.app_access_token}` },
  });
  const botBody = await botRes.json().catch(() => ({}));
  const bot = botBody?.bot ?? {};
  if (!bot?.open_id) {
    throw new FeishuError('无法读取机器人身份（bot/v3/info）', { code: 'AUTH', definite: true });
  }
  return { openId: String(bot.open_id), name: String(bot.app_name || appId), activate: bot.activate_status };
}

export class Feishu {
  /**
   * @param options {{settings: object, bridge?: object, getSecret: () => Promise<string>,
   *   onEvent: (event, ctx: {signal}) => Promise<{accepted: true}>, signal?: AbortSignal, sdk?: object}}
   */
  constructor({ settings, bridge, getSecret, onEvent, signal, sdk, fetchImpl } = {}) {
    this.#settings = settings || {};
    this.#bridge = bridge;
    this.#getSecret = getSecret;
    this.#onEvent = onEvent;
    this.#external = signal;
    this.#sdk = sdk;
    this.#fetchImpl = fetchImpl;
    this.#connected = false;
    this.#message = '未启动';
    this.#disposers = [];
    this.#directClient = undefined;
    this.#wsReady = undefined;
  }

  #settings; #bridge; #getSecret; #onEvent; #external; #sdk; #fetchImpl;
  #connected; #message; #disposers; #botOpenId; #directClient; #wsReady;

  #lifetime(signal) {
    const parts = [];
    if (this.#external) parts.push(this.#external);
    if (signal) parts.push(signal);
    return parts.length ? AbortSignal.any(parts) : undefined;
  }

  status() {
    return { connected: this.#connected, message: this.#message };
  }

  async start() {
    await this.stop();
    const s = this.#settings;
    if (!s?.enabled) {
      this.#message = '未启用';
      return;
    }
    try {
      if (s.mode === 'bridge') await this.#startBridge();
      else await this.#startDirect();
      this.#connected = true;
      this.#message = '已连接';
    } catch (err) {
      this.#connected = false;
      this.#message = `连接失败: ${err?.message || err}`;
      throw err;
    }
  }

  async stop() {
    for (const dispose of this.#disposers.splice(0)) {
      try { await dispose?.(); } catch { /* best-effort teardown */ }
    }
    this.#connected = false;
  }

  async #startBridge() {
    const s = this.#settings;
    const bridge = this.#bridge;
    if (!bridge || typeof bridge.consumeInbound !== 'function') {
      throw new FeishuError('本机未安装 dsh-im（无法使用桥接模式），请改用直连模式', { code: 'BRIDGE_UNAVAILABLE', definite: true });
    }
    if (!s.botId || !s.fingerprint) {
      throw new FeishuError('桥接模式需要先选择机器人', { code: 'BAD_CONFIG', definite: true });
    }
    const described = await bridge.describeBot(s.botId);
    const capabilities = Array.isArray(described?.capabilities) ? described.capabilities : [];
    for (const cap of ['exclusive-text-consumer', 'reply-text-checked']) {
      if (!capabilities.includes(cap)) {
        throw new FeishuError(`机器人不支持 ${cap} 能力`, { code: 'CAPABILITY', definite: true });
      }
    }
    if (described?.account?.fingerprint && described.account.fingerprint !== s.fingerprint) {
      throw new FeishuError('机器人身份已变化，请重新选择', { code: 'ACCOUNT_CHANGED', definite: true });
    }
    const dispose = await bridge.consumeInbound(s.botId, {
      expectedFingerprint: s.fingerprint,
      signal: this.#external,
      onEvent: async (event, ctx) => this.#accept(event, ctx),
    });
    this.#disposers.push(dispose);
  }

  async #startDirect() {
    const s = this.#settings;
    if (!s.appId) throw new FeishuError('直连模式需要 App ID', { code: 'BAD_CONFIG', definite: true });
    const secret = String(await this.#getSecret() || '');
    if (!secret) throw new FeishuError('直连模式需要 App Secret', { code: 'BAD_CONFIG', definite: true });
    const sdk = this.#sdk || await import('@larksuiteoapi/node-sdk');
    const verified = await verifyDirectApp({
      appId: s.appId, appSecret: secret, domain: s.domain, fetchImpl: this.#fetchImpl,
    });
    this.#botOpenId = verified.openId;
    const domain = s.domain === 'lark' ? sdk.Domain.Lark : sdk.Domain.Feishu;
    const client = new sdk.Client({ appId: s.appId, appSecret: secret, domain }, { appType: 'self' });
    this.#directClient = client;
    const dispatcher = new sdk.EventDispatcher({}).register({
      'im.message.receive_v1': (event) => {
        const normalized = this.#normalizeDirect(event);
        if (!normalized) return;
        void this.#accept(normalized, {}).catch(() => { /* durable commit is onEvent's duty */ });
      },
    });
    const ws = new sdk.WSClient({
      appId: s.appId, appSecret: secret, domain, loggerLevel: sdk.LoggerLevel.info,
    });
    this.#disposers.push(async () => { try { ws.disconnect?.(); } catch { /* noop */ } });
    // WSClient.start keeps the connection alive; do not await beyond readiness.
    this.#wsReady = ws.start({ eventDispatcher: dispatcher }).then(() => undefined, (err) => {
      this.#connected = false;
      this.#message = `连接断开: ${err?.message || err}`;
    });
    await Promise.race([
      this.#wsReady,
      new Promise((resolve) => setTimeout(resolve, 3000)).then(() => undefined),
    ]);
  }

  /** Normalize a direct-mode im.message.receive_v1 event to the shared v1 shape. */
  #normalizeDirect(event) {
    const message = event?.message;
    const sender = event?.sender;
    if (!message || !sender) return null;
    if (sender.sender_type === 'app' || sender.sender_type === 'bot') return null;
    if (sender.sender_type !== 'user') return null;
    if (!['p2p', 'group'].includes(message.chat_type) || message.message_type !== 'text') return null;
    let text;
    try { text = JSON.parse(message.content)?.text; } catch { return null; }
    if (typeof text !== 'string' || !text.trim() || text.length > MAX_TEXT_CHARS) return null;
    const mentions = (Array.isArray(message.mentions) ? message.mentions : []).map((m) => ({
      id: identifier(m?.id?.open_id) ?? '',
      key: identifier(m?.key) ?? '',
      name: identifier(m?.name) ?? '',
    })).filter((m) => m.id && m.key);
    const botOpenId = this.#botOpenId;
    for (const m of mentions) {
      if (m.id === botOpenId) text = text.split(m.key).join('');
    }
    const milliseconds = Number(message.create_time);
    const at = Number.isFinite(milliseconds) && milliseconds > 0
      ? new Date(milliseconds).toISOString() : new Date().toISOString();
    return {
      version: 1,
      channel: 'feishu',
      botId: this.#settings.appId,
      fingerprint: '',
      eventId: identifier(event?.event_id ?? event?.header?.event_id) ?? `direct-${message.message_id}`,
      messageId: identifier(message.message_id),
      actor: { kind: 'user', id: identifier(sender.sender_id?.open_id) ?? '' },
      conversation: { kind: message.chat_type === 'group' ? 'group' : 'dm', id: identifier(message.chat_id) ?? '' },
      mentions,
      mentionedAccount: mentions.some((m) => m.id === botOpenId),
      mentionedBotOpenId: botOpenId,
      at,
      text: text.trim(),
      reply: {
        messageId: message.message_id,
        conversationId: message.chat_id,
        actorId: sender.sender_id?.open_id,
        ...(message.thread_id ? { threadId: message.thread_id } : {}),
        ...(message.root_id ? { rootId: message.root_id } : {}),
        ...(message.parent_id ? { parentId: message.parent_id } : {}),
      },
    };
  }

  async #accept(event, ctx) {
    if (!event) return { accepted: true, ignored: true };
    const signal = this.#lifetime(ctx?.signal);
    const result = await this.#onEvent(event, { signal: signal ?? undefined });
    if (result?.accepted !== true) throw new FeishuError('事件未被接受', { code: 'NOT_ACCEPTED' });
    return result;
  }

  /** Reply through the verified original message/thread route. */
  async reply(event, text) {
    let body = String(text || '').trim();
    if (!body) return { sent: false };
    if (body.length > MAX_REPLY_CHARS) body = `${body.slice(0, MAX_REPLY_CHARS - 1)}…`;
    const s = this.#settings;
    if (s.mode === 'bridge') {
      if (!this.#bridge || typeof this.#bridge.replyChecked !== 'function') {
        throw new FeishuError('桥接不可用', { code: 'BRIDGE_UNAVAILABLE', definite: true });
      }
      const result = await this.#bridge.replyChecked(s.botId, event.reply, body, {
        expectedFingerprint: s.fingerprint,
        signal: this.#lifetime(),
      });
      return { sent: true, messageId: result?.messageId };
    }
    return this.#replyDirect(event.reply, body);
  }

  async #replyDirect(route, body) {
    const client = this.#directClient;
    if (!client || !route?.messageId) throw new FeishuError('直连未就绪', { code: 'NOT_CONNECTED' });
    const current = await client.im.v1.message.get({ path: { message_id: route.messageId } });
    const source = current?.data?.items?.find((item) => item.message_id === route.messageId);
    if (!source || source.deleted === true || source.chat_id !== route.conversationId
      || source.sender?.id !== route.actorId
      || (source.thread_id || undefined) !== (route.threadId || undefined)) {
      throw new FeishuError('原消息已变化，放弃回复', { code: 'STALE_ROUTE', definite: true });
    }
    let response;
    try {
      response = await client.im.v1.message.reply({
        path: { message_id: route.messageId },
        data: {
          msg_type: 'text',
          content: JSON.stringify({ text: body }),
          reply_in_thread: Boolean(route.threadId),
        },
      });
    } catch (err) {
      // Ambiguous outcome: never resend automatically.
      throw new FeishuError(`回复结果未知: ${err?.message || '请求失败'}`, { code: 'REPLY_UNKNOWN' });
    }
    if (response?.code !== 0 || !response?.data?.message_id) {
      throw new FeishuError(`回复失败（code ${response?.code ?? 'unknown'}）`, { code: 'REPLY_FAILED', definite: true });
    }
    return { sent: true, messageId: response.data.message_id };
  }
}
