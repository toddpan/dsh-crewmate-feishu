/**
 * Standalone Feishu/Lark adapter for the Crewmate plugin.
 *
 * Uses the official @larksuiteoapi/node-sdk long connection (WSClient) with a
 * dedicated Feishu app (App ID + App Secret). No other plugin or service is
 * required; installing this plugin alone is enough.
 *
 * Only inbound text messages from human users are processed. Non-text events
 * are ignored, bot/app messages are ignored (no loops), and reply always goes
 * through the verified original message route. When a reply outcome is
 * ambiguous the adapter refuses to resend automatically.
 */

const MAX_REPLY_CHARS = 3800;
const MAX_TEXT_CHARS = 16000;
const READY_TIMEOUT_MS = 5000;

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

/** API base for the selected platform domain. */
export function apiBase(domain) {
  return domain === 'lark' ? 'https://open.larksuite.com' : 'https://open.feishu.cn';
}

/**
 * Authorization gate. Empty user/group whitelist means deny everything
 * (fail closed). Re-checked on every inbound event, including after restarts.
 */
export function authorized(settings, event) {
  if (!event || event.channel !== 'feishu') return false;
  const actorId = event?.actor?.id;
  const chatId = event?.conversation?.id;
  if (!actorId || !chatId) return false;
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

/**
 * Verify an app's App ID + Secret and resolve its bot identity via REST.
 * Used both at start and by the settings "test connection" action.
 */
export async function verifyApp({ appId, appSecret, domain, fetchImpl }) {
  const doFetch = fetchImpl || fetch;
  const base = apiBase(domain);
  let tokenRes;
  try {
    tokenRes = await doFetch(`${base}/open-apis/auth/v3/app_access_token/internal`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ app_id: appId, app_secret: appSecret }),
    });
  } catch (err) {
    throw new FeishuError(`无法连接飞书开放平台：${err?.message || '网络错误'}`, { code: 'NETWORK' });
  }
  const tokenBody = await tokenRes.json().catch(() => ({}));
  if (tokenBody?.code !== 0 || !tokenBody?.app_access_token) {
    throw new FeishuError(`飞书应用凭证校验失败（code ${tokenBody?.code ?? tokenRes.status}）`, { code: 'AUTH', definite: true });
  }
  let botRes;
  try {
    botRes = await doFetch(`${base}/open-apis/bot/v3/info`, {
      headers: { Authorization: `Bearer ${tokenBody.app_access_token}` },
    });
  } catch (err) {
    throw new FeishuError(`无法读取机器人信息：${err?.message || '网络错误'}`, { code: 'NETWORK' });
  }
  const botBody = await botRes.json().catch(() => ({}));
  const bot = botBody?.bot ?? {};
  if (!bot?.open_id) {
    throw new FeishuError('无法读取机器人身份（bot/v3/info）', { code: 'AUTH', definite: true });
  }
  return {
    openId: String(bot.open_id),
    name: String(bot.app_name || appId),
    activateStatus: bot.activate_status,
  };
}

/** Short safe message for unexpected runtime errors. */
function safeError(err) {
  const message = String(err?.message || err || '未知错误');
  return message.length > 200 ? `${message.slice(0, 199)}…` : message;
}

export class Feishu {
  /**
   * @param options {{settings: object, getSecret: () => Promise<string>,
   *   onEvent: (event, ctx: {signal}) => Promise<{accepted: true}>,
   *   onDiagnostic: (entry) => void,
   *   signal?: AbortSignal, sdk?: object, fetchImpl?: typeof fetch}}
   */
  constructor({ settings, getSecret, onEvent, onDiagnostic, signal, sdk, fetchImpl } = {}) {
    this.#settings = settings || {};
    this.#getSecret = getSecret;
    this.#onEvent = onEvent;
    this.#onDiagnostic = typeof onDiagnostic === 'function' ? onDiagnostic : () => {};
    this.#external = signal;
    this.#sdk = sdk;
    this.#fetchImpl = fetchImpl;
    this.#connected = false;
    this.#message = '未启动';
    this.#disposers = [];
    this.#botOpenId = undefined;
    this.#botName = '';
    this.#directClient = undefined;
    this.#wsReady = undefined;
  }

  #settings; #getSecret; #onEvent; #onDiagnostic; #external; #sdk; #fetchImpl;
  #connected; #message; #disposers; #botOpenId; #botName; #directClient; #wsReady;

  #lifetime(signal) {
    const parts = [];
    if (this.#external) parts.push(this.#external);
    if (signal) parts.push(signal);
    return parts.length ? AbortSignal.any(parts) : undefined;
  }

  status() {
    return {
      connected: this.#connected,
      message: this.#message,
      botName: this.#botName,
      botOpenId: this.#botOpenId,
    };
  }

  async start() {
    await this.stop();
    const s = this.#settings;
    if (!s?.enabled) {
      this.#message = '未启用';
      return;
    }
    try {
      await this.#startDirect();
    } catch (err) {
      this.#connected = false;
      this.#message = `连接失败：${safeError(err)}`;
      throw err;
    }
  }

  async stop() {
    for (const dispose of this.#disposers.splice(0)) {
      try { await dispose?.(); } catch { /* best-effort teardown */ }
    }
    this.#connected = false;
    this.#message = '未启动';
    this.#botName = '';
    this.#botOpenId = undefined;
    this.#directClient = undefined;
  }

  async #startDirect() {
    const s = this.#settings;
    if (!s.appId) throw new FeishuError('缺少飞书 App ID', { code: 'BAD_CONFIG', definite: true });
    const secret = String(await this.#getSecret() || '');
    if (!secret) throw new FeishuError('缺少飞书 App Secret', { code: 'BAD_CONFIG', definite: true });
    const sdk = this.#sdk || await import('@larksuiteoapi/node-sdk');
    const verified = await verifyApp({
      appId: s.appId, appSecret: secret, domain: s.domain, fetchImpl: this.#fetchImpl,
    });
    this.#botOpenId = verified.openId;
    this.#botName = verified.name;
    const domain = s.domain === 'lark' ? sdk.Domain.Lark : sdk.Domain.Feishu;
    const client = new sdk.Client({ appId: s.appId, appSecret: secret, domain }, { appType: 'self' });
    this.#directClient = client;
    const dispatcher = new sdk.EventDispatcher({}).register({
      'im.message.receive_v1': (event) => {
        const normalized = this.#normalizeDirect(event);
        if (!normalized) {
          this.#onDiagnostic({ action: 'feishu.event_ignored', detail: 'unsupported-or-empty-message' });
          return;
        }
        void this.#accept(normalized, {}).catch((err) => {
          this.#onDiagnostic({ action: 'feishu.callback', detail: safeError(err) });
        });
      },
    });
    let markReady;
    const ready = new Promise((resolve) => { markReady = resolve; });
    this.#message = '连接中…';
    const ws = new sdk.WSClient({
      appId: s.appId,
      appSecret: secret,
      domain,
      loggerLevel: sdk.LoggerLevel.info,
      onReady: () => { this.#connected = true; this.#message = '已连接'; markReady?.(); },
      onReconnected: () => { this.#connected = true; this.#message = '已连接'; markReady?.(); },
      onReconnecting: () => { this.#connected = false; this.#message = '连接中断，正在重连…'; },
      onError: (err) => {
        this.#connected = false;
        this.#message = `连接异常：${safeError(err)}`;
        this.#onDiagnostic({ action: 'feishu.connection_error', detail: safeError(err) });
      },
    });
    const dispose = () => {
      // The SDK exposes close(), not disconnect(). Leaving the old socket alive
      // on reload can exhaust Feishu's connection slot and silently lose events.
      try { ws.close?.({ force: true }); } catch { /* noop */ }
      markReady?.();
    };
    this.#disposers.push(dispose);
    this.#wsReady = ws.start({ eventDispatcher: dispatcher }).catch((err) => {
      this.#connected = false;
      this.#message = `连接失败：${safeError(err)}`;
      markReady?.();
    });
    // Wait for the SDK's onReady callback, bounded so Host startup never hangs.
    let readyTimer;
    await Promise.race([
      ready,
      new Promise((resolve) => { readyTimer = setTimeout(resolve, READY_TIMEOUT_MS); }),
    ]);
    clearTimeout(readyTimer);
    if (this.#connected) return;
    if (this.#message === '连接中…') this.#message = '已启动，等待飞书长连接就绪…';
  }

  /** Normalize a direct-mode im.message.receive_v1 event to the plugin's internal shape. */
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
    const botOpenId = this.#botOpenId;
    const mentions = (Array.isArray(message.mentions) ? message.mentions : []).map((m) => ({
      id: identifier(m?.id?.open_id) ?? '',
      key: identifier(m?.key) ?? '',
      name: identifier(m?.name) ?? '',
    })).filter((m) => m.id && m.key);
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
      appId: this.#settings.appId,
      domain: this.#settings.domain,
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

  /** Reply through the verified original message/thread route (never resends on ambiguity). */
  async reply(event, text) {
    let body = String(text || '').trim();
    if (!body) return { sent: false };
    if (body.length > MAX_REPLY_CHARS) body = `${body.slice(0, MAX_REPLY_CHARS - 1)}…`;
    return this.#replyDirect(event.reply, body);
  }

  async #replyDirect(route, body) {
    const client = this.#directClient;
    if (!client || !route?.messageId) throw new FeishuError('飞书未连接，回复未送达', { code: 'NOT_CONNECTED' });
    let routeVerified = false;
    try {
      const current = await client.im.v1.message.get({ path: { message_id: route.messageId } });
      const source = current?.data?.items?.find((item) => item.message_id === route.messageId);
      if (!source || source.deleted === true || source.chat_id !== route.conversationId
        || source.sender?.id !== route.actorId
        || (source.thread_id || undefined) !== (route.threadId || undefined)) {
        throw new FeishuError('原消息已变化，放弃回复', { code: 'STALE_ROUTE', definite: true });
      }
      routeVerified = true;
    } catch (err) {
      if (err instanceof FeishuError && err.code === 'STALE_ROUTE') throw err;
      // Verification failure due to transient network: still never fall back to a group mainline.
      throw new FeishuError(`无法确认回复目标：${safeError(err)}`, { code: 'REPLY_UNKNOWN' });
    }
    if (!routeVerified) throw new FeishuError('无法确认回复目标', { code: 'REPLY_UNKNOWN' });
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
      throw new FeishuError(`回复结果未知：${safeError(err)}`, { code: 'REPLY_UNKNOWN' });
    }
    if (response?.code !== 0 || !response?.data?.message_id) {
      throw new FeishuError(`回复失败（code ${response?.code ?? 'unknown'}）`, { code: 'REPLY_FAILED', definite: true });
    }
    return { sent: true, messageId: response.data.message_id };
  }
}
