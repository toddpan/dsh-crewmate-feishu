window.__ModuleLoader__.load({
  id: 'dsh-crewmate-feishu',
  factory(require) {
    const React = require('react');
    const h = React.createElement;

    const STRINGS = {
      en: {
        title: 'Crewmate tasks',
        tabTasks: 'Tasks', tabSettings: 'Settings',
        refresh: 'Refresh', newTask: 'New task',
        search: 'Search title / ID', allStatuses: 'All statuses',
        colTitle: 'Title', colStatus: 'Status', colUpdated: 'Updated', colSource: 'Source', colActions: 'Actions',
        detail: 'Task detail', summary: 'Summary', latestReply: 'Latest reply',
        sendMessage: 'Message to append…', send: 'Send', interrupt: 'Interrupt', stop: 'Cancel task', remove: 'Delete',
        confirmRemove: 'Delete this task on Crewmate?',
        answer: 'Submit answer', question: 'The task is asking:', other: 'Other…',
        running: 'running', queuedSent: 'Sent (queued: the task will pick it up after its current turn)',
        sent: 'Sent', interrupted: 'Interrupted', cancelled: 'Cancelled', deleted: 'Deleted', answered: 'Answer submitted',
        openConsole: 'Open in Crewmate', copyId: 'Copy ID',
        settingsGeneral: 'Advanced settings', settingsServers: 'Crewmate MCP', settingsFeishu: 'Feishu bot',
        addServer: 'Add another MCP', removeServer: 'Remove', test: 'Test',
        probeTesting: 'Testing connection…', probeOk: 'Connection OK', probeFail: 'Connection failed', probeTools: 'tools',
        name: 'Name', url: 'MCP URL', kind: 'Kind', crew: 'Crewmate', tool: 'Tool server',
        allow: 'Allowed tools (comma separated)', description: 'Notes', token: 'API token',
        tokenSet: 'Configured (leave blank to keep)', clearToken: 'Clear saved token', primary: 'Use as primary Crewmate connection',
        provider: 'LLM provider', model: 'LLM model',
        llmDefaultFollow: 'Follow DSH default', llmDefaultMissing: 'DSH default model is not set',
        llmSelectProvider: 'Select provider', llmSelectModel: 'Select model',
        llmLoading: 'Loading models…', llmNoModels: 'No models available for this provider',
        llmModelRequired: 'Please select a model',
        pollSeconds: 'Poll interval (seconds)', notify: 'Feishu notifications', notifyChanges: 'Every change', notifyFinal: 'Final state only', notifySilent: 'Off',
        retentionDays: 'Keep history (days)',
        enabled: 'Enable Feishu bot', serverEnabled: 'Enabled',
        appId: 'App ID', domain: 'Platform', feishuDomain: 'Feishu', larkDomain: 'Lark',
        secret: 'App Secret', secretSet: 'Configured (leave blank to keep)', clearSecret: 'Clear saved secret',
        users: 'Allowed users (open_id, one per line)', groups: 'Allowed groups (chat_id, one per line)',
        requireMention: 'Require @mention in group chats', projectId: 'Default project (optional)', fetchProjects: 'Load projects',
        save: 'Save settings', saved: 'Saved', saving: 'Saving…', saveConnect: 'Save & connect',
        feishuOn: 'Connected', feishuOff: 'Offline', feishuConnecting: 'Connecting',
        feishuGuide: 'How to connect the Feishu bot',
        feishuStep1: 'In Feishu Open Platform, create a custom app and enable the Bot feature.',
        feishuStep2: 'Event subscription: choose "Connect via long connection" and add im.message.receive_v1.',
        feishuStep3: 'Publish the app version, then fill App ID / App Secret below and click Save & connect.',
        feishuTest: 'Test credentials', feishuTesting: 'Testing…', feishuTestOk: 'Credentials valid. Bot:',
        secretHint: 'Only a dedicated Feishu app works with long connection; do not share it with another bot.',
        appIdRequired: 'Please enter App ID',
        accessRequests: 'Pending access requests',
        accessHint: 'Message the bot first (private chat, or @mention in a group). The request appears here; click Allow.',
        accessDm: 'DM user', accessGroup: 'Group', allow: 'Allow', ignore: 'Ignore',
        advanced: 'Advanced options',
        pending: 'Unconfirmed task creation', bind: 'Bind', dismiss: 'Dismiss', pendingHint: 'Pick the task created for this request:',
        loadFailed: 'Load failed', loading: 'Loading…', empty: 'No tasks yet', pagePrev: 'Prev', pageNext: 'Next',
        pickServerFirst: 'Add a Crewmate MCP server first.',
      },
      zh: {
        title: 'Crewmate 任务',
        tabTasks: '任务', tabSettings: '设置',
        refresh: '刷新', newTask: '新建任务',
        search: '搜索标题 / ID', allStatuses: '全部状态',
        colTitle: '标题', colStatus: '状态', colUpdated: '更新时间', colSource: '来源', colActions: '操作',
        detail: '任务详情', summary: '摘要', latestReply: '最新回复',
        sendMessage: '输入要追加的消息…', send: '发送', interrupt: '打断', stop: '取消任务', remove: '删除',
        confirmRemove: '确认在 Crewmate 平台上删除该任务？',
        answer: '提交答复', question: '任务正在等待答复：', other: '其他…',
        running: '运行中', queuedSent: '已排队（任务会在当前回合结束后处理）',
        sent: '已发送', interrupted: '已打断', cancelled: '已取消', deleted: '已删除', answered: '答复已提交',
        openConsole: '在 Crewmate 打开', copyId: '复制 ID',
        settingsGeneral: '高级设置', settingsServers: 'Crewmate MCP', settingsFeishu: '飞书机器人',
        addServer: '再添加一个 MCP', removeServer: '删除', test: '测试',
        probeTesting: '测试中…', probeOk: '连接成功', probeFail: '连接失败', probeTools: '个工具',
        name: '名称', url: 'MCP 地址', kind: '类型', crew: 'Crewmate', tool: '工具服务',
        allow: '允许的工具（逗号分隔）', description: '备注', token: 'API 令牌',
        tokenSet: '已配置（留空保持不变）', clearToken: '清除已存令牌', primary: '作为主 Crewmate 连接',
        provider: 'LLM Provider', model: 'LLM 模型',
        llmDefaultFollow: '跟随 DSH 默认', llmDefaultMissing: 'DSH 默认模型未设置',
        llmSelectProvider: '选择 Provider', llmSelectModel: '选择模型',
        llmLoading: '加载模型中…', llmNoModels: '该 Provider 暂无可用模型',
        llmModelRequired: '请选择模型',
        pollSeconds: '轮询间隔（秒）', notify: '飞书状态通知', notifyChanges: '每次变化', notifyFinal: '仅终态', notifySilent: '不通知',
        retentionDays: '历史保留（天）',
        enabled: '启用飞书机器人', serverEnabled: '启用',
        appId: 'App ID', domain: '平台', feishuDomain: '飞书', larkDomain: 'Lark',
        secret: 'App Secret', secretSet: '已配置（留空保持不变）', clearSecret: '清除已存密钥',
        users: '允许的用户（open_id，每行一个）', groups: '允许的群（chat_id，每行一个）',
        requireMention: '群聊需要 @机器人', projectId: '默认项目（可选）', fetchProjects: '加载项目',
        save: '保存设置', saved: '已保存', saving: '保存中…', saveConnect: '保存并连接',
        feishuOn: '已连接', feishuOff: '未连接', feishuConnecting: '连接中',
        feishuGuide: '如何接入飞书机器人',
        feishuStep1: '在飞书开放平台创建企业自建应用，并在「添加应用能力」中启用机器人。',
        feishuStep2: '事件订阅选择「使用长连接接收事件」，添加 im.message.receive_v1 事件。',
        feishuStep3: '发布应用版本后，在下方填写 App ID 和 App Secret，点击「保存并连接」。',
        feishuTest: '测试凭证', feishuTesting: '测试中…', feishuTestOk: '凭证有效，机器人：',
        secretHint: '请使用独立的飞书应用；同一应用不要与其他机器人共用，否则会互相踢掉长连接。',
        appIdRequired: '请填写 App ID',
        accessRequests: '待授权请求',
        accessHint: '先用飞书私聊机器人（或在群里 @机器人）发一条消息，请求会出现在这里，点「允许」即可使用。',
        accessDm: '私聊用户', accessGroup: '群聊', allow: '允许', ignore: '忽略',
        advanced: '高级选项',
        pending: '待确认的任务创建', bind: '绑定', dismiss: '忽略', pendingHint: '选择该请求对应的任务：',
        loadFailed: '加载失败', loading: '加载中…', empty: '暂无任务', pagePrev: '上一页', pageNext: '下一页',
        pickServerFirst: '请先添加一个 Crewmate MCP 连接。',
      },
    };

    const STATUS_TONE = {
      running: 'var(--dsw-alias-brand-primary)', draft: 'var(--dsw-alias-state-idle-primary)',
      completed: 'var(--dsw-alias-state-success-primary)', success: 'var(--dsw-alias-state-success-primary)',
      partial_success: 'var(--dsw-alias-state-warn-primary)', failed: 'var(--dsw-alias-state-error-primary)',
      cancelled: 'var(--dsw-alias-state-idle-primary)',
    };
    const STATUS_ZH = {
      running: '运行中', draft: '草稿', completed: '已完成', success: '成功',
      partial_success: '部分成功', failed: '失败', cancelled: '已取消',
    };

    function readActiveLocale(ctx) {
      try {
        const snap = ctx.locale?.getLocale?.() ?? ctx.locale?.getSnapshot?.();
        const active = String(snap?.active ?? navigator.language ?? 'en');
        return active.toLowerCase().startsWith('zh') ? 'zh' : 'en';
      } catch { return 'en'; }
    }

    /** Plain translate function: reads the active locale on every call (no hooks — apply is not a component). */
    function makeT(ctx) {
      return (key) => STRINGS[readActiveLocale(ctx)]?.[key] ?? STRINGS.en[key] ?? key;
    }

    function makeRpc(ctx) {
      return async (method, payload, signal) => {
        const res = await ctx.connection.rpc.call('/api', 'crewmate/control', { method, payload }, signal);
        if (!res || typeof res !== 'object' || res.ok !== true) {
          const message = res?.error?.message ?? `操作失败（${method}）`;
          const err = new Error(message);
          err.code = res?.error?.code;
          throw err;
        }
        return res.value;
      };
    }

    const CSS = `
.cf-root{display:flex;flex-direction:column;height:100%;min-height:0;color:var(--dsw-alias-label-primary);font-size:13px}
.cf-header{display:flex;align-items:center;gap:10px;padding:10px 14px;border-bottom:1px solid var(--dsw-alias-border-l1)}
.cf-title{font-size:14px;font-weight:600}
.cf-dot{width:8px;height:8px;border-radius:50%}
.cf-tabbtn{border:none;background:none;color:var(--dsw-alias-label-secondary);padding:4px 10px;border-radius:6px;cursor:pointer;font-size:13px}
.cf-tabbtn[data-active="true"]{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
.cf-body{flex:1;min-height:0;display:flex;flex-direction:column;padding:12px 14px;gap:10px;overflow:auto}
.cf-toolbar{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.cf-input,.cf-select,.cf-textarea{background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l1);border-radius:6px;color:var(--dsw-alias-label-primary);padding:5px 8px;font-size:13px}
.cf-textarea{width:100%;min-height:56px;resize:vertical;font-family:inherit}
.cf-btn{background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l1);border-radius:6px;color:var(--dsw-alias-label-primary);padding:5px 10px;cursor:pointer;font-size:13px}
.cf-btn[data-primary="true"]{background:var(--dsw-alias-brand-primary);border-color:var(--dsw-alias-brand-primary);color:#fff}
.cf-btn[data-danger="true"]{color:var(--dsw-alias-state-error-primary)}
.cf-btn:disabled{opacity:.5;cursor:default}
.cf-table{width:100%;border-collapse:collapse;font-size:13px}
.cf-table th{text-align:left;color:var(--dsw-alias-label-secondary);font-weight:500;padding:6px 8px;border-bottom:1px solid var(--dsw-alias-border-l1);white-space:nowrap}
.cf-table td{padding:7px 8px;border-bottom:1px solid var(--dsw-alias-border-l1);vertical-align:top}
.cf-tr{cursor:pointer}
.cf-tr:hover td{background:var(--dsw-alias-bg-layer-1)}
.cf-status{display:inline-flex;align-items:center;gap:6px;white-space:nowrap}
.cf-status::before{content:"";width:7px;height:7px;border-radius:50%;background:var(--cf-tone,var(--dsw-alias-state-idle-primary))}
.cf-muted{color:var(--dsw-alias-label-secondary)}
.cf-panel{border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-1);padding:10px 12px;display:flex;flex-direction:column;gap:8px}
.cf-section{font-size:13px;font-weight:600;margin-top:4px}
.cf-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.cf-grid{display:grid;grid-template-columns:110px 1fr;gap:6px 10px;align-items:center}
.cf-msg{border-left:2px solid var(--dsw-alias-border-l2);padding:2px 8px;white-space:pre-wrap;word-break:break-word;font-size:12.5px}
.cf-msg[data-role="user"]{border-left-color:var(--dsw-alias-brand-primary)}
.cf-error{color:var(--dsw-alias-state-error-primary);white-space:pre-wrap}
.cf-ok{color:var(--dsw-alias-state-success-primary)}
.cf-footbtn{display:flex;align-items:center;gap:6px;border:none;background:none;color:var(--dsw-alias-label-secondary);cursor:pointer;padding:6px 10px;border-radius:6px;font-size:13px;width:100%}
.cf-footbtn:hover{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
.cf-badge{font-size:11px;border:1px solid var(--dsw-alias-border-l1);border-radius:4px;padding:1px 5px;color:var(--dsw-alias-label-secondary)}
.cf-ask{border:1px solid var(--dsw-alias-state-warn-primary);border-radius:8px;padding:8px 10px;display:flex;flex-direction:column;gap:6px}
.cf-panel details>summary{cursor:pointer;color:var(--dsw-alias-label-secondary);font-size:12.5px}
.cf-steps{margin:0;padding-left:18px;color:var(--dsw-alias-label-secondary);display:flex;flex-direction:column;gap:4px;line-height:1.5}
.cf-savebar{position:sticky;bottom:0;display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:8px 0;background:var(--dsw-alias-bg-base);z-index:1}
.cf-code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;overflow-wrap:anywhere}
.cf-hint{font-size:12px;color:var(--dsw-alias-label-secondary);line-height:1.5}
.cf-note{border:1px solid var(--dsw-alias-border-l1);border-radius:8px;padding:8px 10px;background:var(--dsw-alias-bg-layer-2);font-size:12.5px;line-height:1.5}
`;

    function Style() { return h('style', null, CSS); }

    function statusCell(t) {
      return h('span', { className: 'cf-status', style: { '--cf-tone': STATUS_TONE[t.status] } },
        STATUS_ZH[t.status] ?? t.status, t.running ? ' ⟳' : '');
    }

    function fmtTime(ms) {
      if (!ms) return '—';
      try { return new Date(ms).toLocaleString(undefined, { hour12: false }); } catch { return '—'; }
    }

    // ---------- Sidebar entry ----------
    function FooterButton(ctx, t) {
      return function FooterButtonComponent(props) {
        const wide = props?.wide !== false;
        const select = () => {
          try { ctx.layout?.selectPanel?.('crewmate'); } catch { /* panel not registered yet */ }
        };
        return h('button', {
          className: 'cf-footbtn', onClick: select, title: t('title'),
          'aria-label': t('title'),
        },
        h('svg', { width: 15, height: 15, viewBox: '0 0 36 36', 'aria-hidden': true },
          h('path', {
            d: 'M7 11.5A3.5 3.5 0 0 1 10.5 8h15A3.5 3.5 0 0 1 29 11.5v9a3.5 3.5 0 0 1-3.5 3.5H16l-6.2 4.6A1 1 0 0 1 8 27.8V24a3.5 3.5 0 0 1-1-2.5v-10Z',
            fill: 'none', stroke: 'currentColor', 'stroke-width': 2.4, 'stroke-linejoin': 'round',
          }),
          h('path', { d: 'M20.5 23.5 24 27l5.5-5.5', stroke: 'currentColor', 'stroke-width': 2.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', fill: 'none' })),
        wide ? t('title') : null);
      };
    }

    // ---------- Task detail ----------
    function TaskDetail({ ctx, rpc, t, serverId, taskId, onBack, onChanged }) {
      const [detail, setDetail] = React.useState(undefined);
      const [error, setError] = React.useState('');
      const [notice, setNotice] = React.useState('');
      const [input, setInput] = React.useState('');
      const [answers, setAnswers] = React.useState({});
      const [custom, setCustom] = React.useState('');
      const [busy, setBusy] = React.useState(false);
      const genRef = React.useRef(0);

      const load = React.useCallback(async () => {
        const gen = ++genRef.current;
        try {
          const d = await rpc('detail', { serverId, taskId });
          if (gen === genRef.current) { setDetail(d); setError(''); }
        } catch (err) { if (gen === genRef.current) setError(err.message); }
      }, [rpc, serverId, taskId]);

      React.useEffect(() => { void load(); }, [load]);
      React.useEffect(() => {
        if (!detail?.running) return undefined;
        const timer = setInterval(() => { void load(); }, 8000);
        return () => clearInterval(timer);
      }, [detail?.running, load]);

      const act = async (method, payload, note) => {
        setBusy(true);
        try {
          await rpc(method, { serverId, taskId, requestId: crypto.randomUUID(), ...payload });
          setNotice(note ?? '');
          await load();
          onChanged?.();
        } catch (err) { setError(err.message); } finally { setBusy(false); }
      };

      const pending = detail?.pendingAsk;
      const questions = Array.isArray(pending?.questions) ? pending.questions : [];

      return h('div', { className: 'cf-panel' },
        h('div', { className: 'cf-row' },
          h('button', { className: 'cf-btn', onClick: onBack }, '←'),
          h('strong', null, detail?.title || taskId),
          detail ? statusCell(detail) : null,
          h('span', { className: 'cf-badge' }, taskId),
          h('span', { style: { flex: 1 } }),
          detail?.consoleUrl ? h('a', { href: detail.consoleUrl, target: '_blank', rel: 'noreferrer', className: 'cf-btn', style: { textDecoration: 'none' } }, t('openConsole')) : null,
          h('button', {
            className: 'cf-btn', onClick: () => { navigator.clipboard?.writeText(taskId).then(() => setNotice(t('copyId'))).catch(() => {}); },
          }, t('copyId'))),
        error ? h('div', { className: 'cf-error' }, error) : null,
        notice ? h('div', { className: 'cf-ok' }, notice) : null,
        detail?.summary ? h('div', null, h('span', { className: 'cf-muted' }, `${t('summary')}: `), detail.summary) : null,
        detail?.lastReply ? h('div', null, h('span', { className: 'cf-muted' }, `${t('latestReply')}: `), detail.lastReply) : null,
        detail?.plan?.subtasks?.length
          ? h('div', null, detail.plan.subtasks.map((s, i) => h('div', { key: s.id ?? i, className: 'cf-row' },
            h('span', { className: 'cf-badge' }, s.status ?? ''), h('span', null, s.title ?? s.id ?? `#${i}`)))) : null,
        (detail?.messages ?? []).slice(-30).map((m, i) => h('div', { key: i, className: 'cf-msg', 'data-role': m.role }, m.content)),
        pending && questions.length
          ? h('div', { className: 'cf-ask' },
            h('strong', null, t('question')),
            questions.map((q) => h('div', { key: q.id },
              h('div', null, q.question ?? q.id),
              Array.isArray(q.options) && q.options.length
                ? h('div', { className: 'cf-row' }, q.options.map((o) => h('label', { key: o.id ?? o.label, className: 'cf-row', style: { gap: 4 } },
                  h('input', {
                    type: q.multiSelect ? 'checkbox' : 'radio', name: q.id,
                    checked: (answers[q.id]?.selected ?? []).includes(o.id ?? o.label),
                    onChange: () => setAnswers((prev) => {
                      const key = o.id ?? o.label;
                      const cur = prev[q.id]?.selected ?? [];
                      const next = q.multiSelect
                        ? (cur.includes(key) ? cur.filter((x) => x !== key) : [...cur, key])
                        : [key];
                      return { ...prev, [q.id]: { selected: next } };
                    }),
                  }), o.label ?? o.id)))
                : null,
              h('input', {
                className: 'cf-input', style: { width: '100%' }, placeholder: t('other'),
                value: answers[q.id]?.custom ?? '', onChange: (e) => setAnswers((prev) => ({ ...prev, [q.id]: { ...(prev[q.id] ?? {}), selected: prev[q.id]?.selected ?? [], custom: e.target.value } })),
              }))),
            h('div', { className: 'cf-row' },
              h('button', {
                className: 'cf-btn', 'data-primary': true, disabled: busy,
                onClick: () => act('answer', {
                  ref: pending.agentId,
                  answers: questions.map((q) => ({
                    id: q.id,
                    selected: answers[q.id]?.selected ?? [],
                    ...(answers[q.id]?.custom ? { custom: answers[q.id].custom } : {}),
                  })),
                }, t('answered')),
              }, t('answer')))) : null,
        h('div', { className: 'cf-row' },
          h('input', {
            className: 'cf-input', style: { flex: 1, minWidth: 200 }, placeholder: t('sendMessage'),
            value: input, onChange: (e) => setInput(e.target.value),
            onKeyDown: (e) => {
              if (e.key === 'Enter' && !e.shiftKey && input.trim()) {
                e.preventDefault();
                const text = input; setInput('');
                void act('send', { message: text }, text.length && detail?.running ? t('queuedSent') : t('sent'));
              }
            },
          }),
          h('button', {
            className: 'cf-btn', 'data-primary': true, disabled: busy || !input.trim(),
            onClick: () => { const text = input; setInput(''); void act('send', { message: text }, detail?.running ? t('queuedSent') : t('sent')); },
          }, t('send')),
          h('button', {
            className: 'cf-btn', disabled: busy,
            title: t('interrupt'), onClick: () => void act('interrupt', { message: input.trim() || undefined }, t('interrupted')),
          }, t('interrupt')),
          h('button', { className: 'cf-btn', 'data-danger': true, disabled: busy, onClick: () => { if (window.confirm(t('confirmRemove'))) void act('cancel', {}, t('cancelled')); } }, t('stop')),
          h('button', { className: 'cf-btn', 'data-danger': true, disabled: busy, onClick: () => { if (window.confirm(t('confirmRemove'))) void act('delete', {}, t('deleted')).then(onBack); } }, t('remove'))));
    }

    // ---------- Tasks tab ----------
    function TasksTab({ ctx, rpc, t, info, onChanged, onOpenSettings }) {
      const servers = (info?.settings?.servers ?? []).filter((s) => s.enabled && s.kind === 'crew');
      const [serverId, setServerId] = React.useState(info?.settings?.primary || servers[0]?.id || '');
      React.useEffect(() => {
        if (!serverId && servers.length) setServerId(info?.settings?.primary || servers[0].id);
      }, [servers.length, info?.settings?.primary, serverId]);
      const [keyword, setKeyword] = React.useState('');
      const [status, setStatus] = React.useState('');
      const [rows, setRows] = React.useState([]);
      const [offset, setOffset] = React.useState(0);
      const [hasMore, setHasMore] = React.useState(false);
      const [loading, setLoading] = React.useState(false);
      const [error, setError] = React.useState('');
      const [selected, setSelected] = React.useState(null);
      const [creating, setCreating] = React.useState(false);
      const [createText, setCreateText] = React.useState('');
      const genRef = React.useRef(0);

      const load = React.useCallback(async (nextOffset = 0, replace = true) => {
        if (!serverId) return;
        const gen = ++genRef.current;
        setLoading(true);
        try {
          const out = await rpc('list', { serverId, keyword: keyword || undefined, status: status || undefined, limit: 50, offset: nextOffset });
          if (gen !== genRef.current) return;
          setRows((prev) => (replace ? out.tasks : [...prev, ...out.tasks]));
          setOffset(nextOffset);
          setHasMore(out.hasMore === true);
          setError('');
        } catch (err) {
          if (gen === genRef.current) setError(err.message);
        } finally {
          if (gen === genRef.current) setLoading(false);
        }
      }, [rpc, serverId, keyword, status]);

      React.useEffect(() => { void load(0); }, [load]);
      React.useEffect(() => {
        const active = rows.some((r) => !['completed', 'success', 'failed', 'partial_success', 'cancelled'].includes(r.status));
        if (!active) return undefined;
        const timer = setInterval(() => { void load(0); }, Math.max(5, info?.settings?.pollSeconds ?? 20) * 1000);
        return () => clearInterval(timer);
      }, [rows, info?.settings?.pollSeconds, load]);

      if (!servers.length) {
        return h('div', { className: 'cf-panel', style: { maxWidth: 480 } },
          h('div', null, t('pickServerFirst')),
          onOpenSettings ? h('div', null, h('button', { className: 'cf-btn', 'data-primary': true, onClick: onOpenSettings }, t('tabSettings'))) : null);
      }
      if (selected) {
        return h(TaskDetail, {
          ctx, rpc, t, serverId: selected.serverId, taskId: selected.id,
          onBack: () => setSelected(null), onChanged: () => void load(0),
        });
      }

      return h('div', { style: { display: 'flex', flexDirection: 'column', gap: 10 } },
        h('div', { className: 'cf-toolbar' },
          h('select', { className: 'cf-select', value: serverId, onChange: (e) => setServerId(e.target.value) },
            servers.map((s) => h('option', { key: s.id, value: s.id }, s.label || s.id))),
          h('input', {
            className: 'cf-input', placeholder: t('search'), value: keyword,
            onChange: (e) => setKeyword(e.target.value),
            onKeyDown: (e) => { if (e.key === 'Enter') void load(0); },
          }),
          h('select', { className: 'cf-select', value: status, onChange: (e) => setStatus(e.target.value) },
            h('option', { value: '' }, t('allStatuses')),
            ['running', 'completed', 'failed', 'cancelled'].map((s) => h('option', { key: s, value: s }, STATUS_ZH[s] ?? s))),
          h('button', { className: 'cf-btn', onClick: () => void load(0) }, `${t('refresh')}${loading ? '…' : ''}`),
          h('span', { style: { flex: 1 } }),
          h('button', { className: 'cf-btn', 'data-primary': true, onClick: () => setCreating(!creating) }, t('newTask'))),
        creating
          ? h('div', { className: 'cf-panel' },
            h('textarea', { className: 'cf-textarea', placeholder: t('sendMessage'), value: createText, onChange: (e) => setCreateText(e.target.value) }),
            h('div', { className: 'cf-row' },
              h('button', {
                className: 'cf-btn', 'data-primary': true, disabled: !createText.trim(),
                onClick: async () => {
                  try {
                    await rpc('create', { serverId, message: createText, requestId: crypto.randomUUID() });
                    setCreating(false); setCreateText(''); void load(0); onChanged?.();
                  } catch (err) { setError(err.message); }
                },
              }, t('newTask')))) : null,
        error ? h('div', { className: 'cf-error' }, error) : null,
        h('table', { className: 'cf-table' },
          h('thead', null, h('tr', null,
            h('th', null, t('colTitle')), h('th', null, t('colStatus')), h('th', null, t('colUpdated')),
            h('th', null, t('colSource')), h('th', null, t('colActions')))),
          h('tbody', null,
            rows.length === 0 && !loading ? h('tr', null, h('td', { colSpan: 5, className: 'cf-muted' }, t('empty'))) : null,
            rows.map((r) => h('tr', { key: r.id, className: 'cf-tr', onClick: () => setSelected(r) },
              h('td', null, r.title || r.id),
              h('td', null, statusCell(r)),
              h('td', { className: 'cf-muted' }, fmtTime(r.updatedAt)),
              h('td', { className: 'cf-muted' }, r.source === 'feishu' ? 'Feishu' : r.source === 'ui' ? 'DSH' : '—'),
              h('td', null,
                r.conversation ? h('span', { className: 'cf-badge' }, '💬') : null,
                r.projectId ? h('span', { className: 'cf-badge' }, r.projectId) : null))))),
        h('div', { className: 'cf-row' },
          h('button', { className: 'cf-btn', disabled: offset <= 0, onClick: () => void load(Math.max(0, offset - 50)) }, t('pagePrev')),
          h('button', { className: 'cf-btn', disabled: !hasMore, onClick: () => void load(offset + 50) }, t('pageNext'))));
    }

    // ---------- Settings tab ----------
    function SettingsTab({ ctx, rpc, t, info, onSaved }) {
      const initial = info?.settings ?? {};
      const [servers, setServers] = React.useState(initial.servers ?? []);
      const [primary, setPrimary] = React.useState(initial.primary ?? '');
      const [provider, setProvider] = React.useState(initial.provider ?? '');
      const [model, setModel] = React.useState(initial.model ?? '');
      const [pollSeconds, setPollSeconds] = React.useState(initial.pollSeconds ?? 20);
      const [notify, setNotify] = React.useState(initial.notify ?? 'changes');
      const [retentionDays, setRetentionDays] = React.useState(initial.retentionDays ?? 14);
      const [feishu, setFeishu] = React.useState({ ...(initial.feishu ?? {}) });
      const [tokens, setTokens] = React.useState({});
      const [secret, setSecret] = React.useState('');
      const [projects, setProjects] = React.useState([]);
      const [notice, setNotice] = React.useState('');
      const [error, setError] = React.useState('');
      const [busy, setBusy] = React.useState(false);
      const [testing, setTesting] = React.useState(false);
      const [llmInfo, setLlmInfo] = React.useState({ providers: [], default: null });
      const [llmModels, setLlmModels] = React.useState([]);
      const [llmLoading, setLlmLoading] = React.useState(false);
      const [llmError, setLlmError] = React.useState('');
      const providerReq = React.useRef(0);
      const [probeResults, setProbeResults] = React.useState({});
      const syncedSettingsRef = React.useRef('');

      // Sync settings when the authoritative server snapshot changes (e.g. startup config → credential record,
      // or another tab saved), but never reset fields on ordinary polling refreshes with identical content.
      React.useEffect(() => {
        const s = info?.settings;
        if (!s) return;
        const sig = JSON.stringify(s);
        if (syncedSettingsRef.current === sig) return;
        syncedSettingsRef.current = sig;
        setServers(s.servers ?? []);
        setPrimary(s.primary ?? '');
        setProvider(s.provider ?? '');
        setModel(s.model ?? '');
        setPollSeconds(s.pollSeconds ?? 20);
        setNotify(s.notify ?? 'changes');
        setRetentionDays(s.retentionDays ?? 14);
        setFeishu({ ...(s.feishu ?? {}) });
        setProbeResults({});
        if (s.provider) {
          const req = ++providerReq.current;
          setLlmError('');
          setLlmLoading(true);
          rpc('llmModels', { provider: s.provider }).then((res) => {
            if (req !== providerReq.current) return;
            setLlmModels(res.models ?? []);
            if (res.error) setLlmError(res.error);
          }).catch((err) => {
            if (req === providerReq.current) setLlmError(err.message);
          }).finally(() => {
            if (req === providerReq.current) setLlmLoading(false);
          });
        } else {
          setLlmModels([]);
          setLlmLoading(false);
        }
      }, [info?.settings]);

      React.useEffect(() => {
        let cancelled = false;
        (async () => {
          try {
            const data = await rpc('llmOptions', {});
            if (cancelled) return;
            setLlmInfo(data ?? { providers: [], default: null });
            if (initial.provider) {
              const req = ++providerReq.current;
              setLlmLoading(true);
              try {
                const res = await rpc('llmModels', { provider: initial.provider });
                if (cancelled || req !== providerReq.current) return;
                setLlmModels(res.models ?? []);
                if (res.error) setLlmError(res.error);
              } catch (err) {
                if (!cancelled && req === providerReq.current) setLlmError(err.message);
              } finally {
                if (!cancelled && req === providerReq.current) setLlmLoading(false);
              }
            }
          } catch (err) { if (!cancelled) setError(err.message); }
        })();
        return () => { cancelled = true; };
      }, []);

      const clearProbe = (id) => setProbeResults((prev) => {
        if (!prev[id]) return prev;
        const next = { ...prev };
        delete next[id];
        return next;
      });
      const patchServer = (id, patch) => {
        setServers((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
        clearProbe(id);
      };
      const toggleFeishu = (patch) => setFeishu((f) => ({ ...f, ...patch }));

      const chooseProvider = async (value) => {
        const req = ++providerReq.current;
        setProvider(value);
        setModel('');
        setLlmError('');
        setError('');
        setNotice('');
        if (!value) { setLlmModels([]); return; }
        setLlmLoading(true);
        try {
          const res = await rpc('llmModels', { provider: value });
          if (req !== providerReq.current) return;
          const list = res.models ?? [];
          setLlmModels(list);
          if (res.error) setLlmError(res.error);
          if (list.length === 1) setModel(list[0].id);
        } catch (err) {
          if (req === providerReq.current) setLlmError(err.message);
        } finally {
          if (req === providerReq.current) setLlmLoading(false);
        }
      };

      const buildPayload = () => {
        const users = String(feishu.usersText ?? toLines(feishu.users)).split('\n').map((x) => x.trim()).filter(Boolean);
        const groups = String(feishu.groupsText ?? toLines(feishu.groups)).split('\n').map((x) => x.trim()).filter(Boolean);
        return {
          servers: servers.map((s) => ({
            ...s,
            ...(tokens[s.id] ? { token: tokens[s.id] } : {}),
            ...(tokens[`${s.id}__clear`] ? { clearToken: true } : {}),
          })),
          primary, provider, model: provider ? model : '',
          pollSeconds: Number(pollSeconds) || 20,
          notify, retentionDays: Number(retentionDays) || 14,
          feishu: {
            ...feishu,
            users, groups,
            ...(secret ? { secret } : {}),
            ...(feishu.clearSecret ? { clearSecret: true } : {}),
          },
        };
      };

      const save = async () => {
        setBusy(true); setError(''); setNotice('');
        try {
          if (provider && !model) throw new Error(t('llmModelRequired'));
          const payload = buildPayload();
          const result = await rpc('save', { settings: payload });
          setTokens({}); setSecret('');
          setFeishu((f) => ({
            ...f,
            hasSecret: f.clearSecret ? false : (f.hasSecret || Boolean(secret.trim())),
            clearSecret: false,
          }));
          const status = result?.feishu;
          if (payload.feishu.enabled && status) {
            if (status.connected) setNotice(`${t('feishuOn')}${status.botName ? `：${status.botName}` : ''}`);
            else setNotice(`${status.message || t('feishuOff')}`);
          } else setNotice(t('saved'));
          onSaved?.();
        } catch (err) { setError(err.message); } finally { setBusy(false); }
      };

      const testFeishu = async () => {
        setTesting(true); setError(''); setNotice('');
        try {
          if (!String(feishu.appId ?? '').trim()) throw new Error(t('appIdRequired'));
          const out = await rpc('testFeishu', {
            appId: String(feishu.appId).trim(),
            domain: feishu.domain === 'lark' ? 'lark' : 'feishu',
            ...(secret.trim() ? { secret: secret.trim() } : {}),
          });
          setNotice(`${t('feishuTestOk')} ${out.name} (${out.openId})`);
        } catch (err) { setError(err.message); } finally { setTesting(false); }
      };

      const probe = async (s) => {
        const id = s.id;
        setError(''); setNotice('');
        setProbeResults((prev) => ({ ...prev, [id]: { state: 'testing', text: t('probeTesting') } }));
        try {
          const out = await rpc('probe', {
            serverId: id,
            server: {
              id, label: s.label ?? '', url: s.url ?? '', kind: s.kind,
              description: s.description ?? '', allow: s.allow ?? [],
            },
            ...(tokens[id] ? { token: tokens[id] } : {}),
            ...(tokens[`${id}__clear`] ? { clearToken: true } : {}),
          });
          setProbeResults((prev) => ({
            ...prev,
            [id]: {
              state: 'ok',
              text: `${t('probeOk')}: ${out.name} ${out.version} · ${out.tools.length} ${t('probeTools')} · ${out.latencyMs}ms`,
            },
          }));
        } catch (err) {
          setProbeResults((prev) => ({
            ...prev,
            [id]: { state: 'error', text: `${t('probeFail')}: ${err.message}` },
          }));
        }
      };

      const crewServer = primary || servers.find((s) => s.kind === 'crew')?.id || '';
      const loadProjects = async () => {
        if (!crewServer) return;
        try {
          const out = await rpc('projects', { serverId: crewServer });
          setProjects(out.projects ?? []);
          setNotice(`${out.projects?.length ?? 0}`);
        } catch (err) { setError(err.message); }
      };

      const grantAccess = async (req) => {
        try {
          await rpc('grantAccess', { kind: req.kind, id: req.id });
          if (req.kind === 'dm') {
            setFeishu((f) => {
              const lines = String(f.usersText ?? toLines(f.users)).split('\n').map((x) => x.trim()).filter(Boolean);
              if (!lines.includes(req.id)) lines.push(req.id);
              return { ...f, users: lines, usersText: lines.join('\n') };
            });
          } else {
            setFeishu((f) => {
              const lines = String(f.groupsText ?? toLines(f.groups)).split('\n').map((x) => x.trim()).filter(Boolean);
              if (!lines.includes(req.id)) lines.push(req.id);
              return { ...f, groups: lines, groupsText: lines.join('\n') };
            });
          }
          setNotice(t('saved'));
          onSaved?.();
        } catch (err) { setError(err.message); }
      };

      const dismissAccess = async (req) => {
        try { await rpc('dismissAccess', { kind: req.kind, id: req.id }); onSaved?.(); }
        catch (err) { setError(err.message); }
      };

      const feishuStatus = info?.feishu ?? {};
      const defaultLlm = llmInfo.default;
      const providerChoices = [...(llmInfo.providers ?? [])];
      if (provider && !providerChoices.some((p) => p.id === provider)) {
        providerChoices.unshift({ id: provider, name: provider });
      }
      const modelChoices = [...(llmModels ?? [])];
      if (provider && model && !modelChoices.some((m) => m.id === model)) {
        modelChoices.unshift({ id: model, name: model });
      }
      const defaultLlmLabel = defaultLlm
        ? `${t('llmDefaultFollow')} · ${defaultLlm.provider} / ${defaultLlm.model}`
        : `${t('llmDefaultFollow')}（${t('llmDefaultMissing')}）`;
      const modelSelectChildren = provider === ''
        ? [h('option', { key: 'default', value: '' }, defaultLlm
          ? `${t('llmDefaultFollow')} · ${defaultLlm.model}`
          : t('llmDefaultMissing'))]
        : llmLoading
          ? [h('option', { key: 'loading', value: '' }, t('llmLoading'))]
          : modelChoices.length === 0
            ? [h('option', { key: 'empty', value: '' }, t('llmNoModels'))]
            : [
              ...(model ? [] : [h('option', { key: 'pick', value: '', disabled: true }, t('llmSelectModel'))]),
              ...modelChoices.map((m) => h('option', { key: m.id, value: m.id },
                m.name === m.id ? m.id : `${m.name}（${m.id}）`)),
            ];
      const statusTone = feishuStatus.connected
        ? 'var(--dsw-alias-state-success-primary)'
        : (feishu.enabled ? 'var(--dsw-alias-state-warn-primary)' : 'var(--dsw-alias-state-idle-primary)');
      const statusText = feishuStatus.connected
        ? `${t('feishuOn')}${feishuStatus.botName ? ` · ${feishuStatus.botName}` : ''}`
        : (feishuStatus.message || t('feishuOff'));

      return h('div', { style: { display: 'flex', flexDirection: 'column', gap: 12, maxWidth: 820 } },
        h('div', { className: 'cf-section' }, t('settingsServers')),
        servers.map((s) => {
          const advanced = h('details', null,
            h('summary', null, t('advanced')),
            h('div', { className: 'cf-grid', style: { marginTop: 6 } },
              h('span', { className: 'cf-muted' }, t('name')),
              h('input', { className: 'cf-input', value: s.label ?? '', onChange: (e) => patchServer(s.id, { label: e.target.value }) }),
              h('span', { className: 'cf-muted' }, t('kind')),
              h('select', { className: 'cf-select', value: s.kind, onChange: (e) => patchServer(s.id, { kind: e.target.value }) },
                h('option', { value: 'crew' }, t('crew')), h('option', { value: 'tool' }, t('tool'))),
              h('span', { className: 'cf-muted' }, t('allow')),
              h('input', { className: 'cf-input', value: (s.allow ?? []).join(', '), onChange: (e) => patchServer(s.id, { allow: e.target.value.split(',').map((x) => x.trim()).filter(Boolean) }) }),
              h('span', { className: 'cf-muted' }, t('description')),
              h('input', { className: 'cf-input', value: s.description ?? '', onChange: (e) => patchServer(s.id, { description: e.target.value }) })));
          return h('div', { key: s.id, className: 'cf-panel', 'data-testid': `server-${s.id}` },
            h('div', { className: 'cf-grid' },
              h('span', { className: 'cf-muted' }, t('url')),
              h('input', { className: 'cf-input', value: s.url, onChange: (e) => patchServer(s.id, { url: e.target.value }) }),
              h('span', { className: 'cf-muted' }, t('token')),
              h('div', { className: 'cf-row' },
                h('input', {
                  className: 'cf-input', style: { flex: 1, minWidth: 180 }, type: 'password', placeholder: s.hasToken ? t('tokenSet') : '',
                  value: tokens[s.id] ?? '', onChange: (e) => { setTokens((prev) => ({ ...prev, [s.id]: e.target.value })); clearProbe(s.id); },
                }),
                s.hasToken ? h('label', { className: 'cf-row', style: { gap: 4 } },
                  h('input', {
                    type: 'checkbox', checked: tokens[`${s.id}__clear`] === true,
                    onChange: (e) => { setTokens((prev) => ({ ...prev, [`${s.id}__clear`]: e.target.checked })); clearProbe(s.id); },
                  }), t('clearToken')) : null)),
            h('div', { className: 'cf-row' },
              h('label', { className: 'cf-row', style: { gap: 4 } },
                h('input', { type: 'checkbox', checked: s.enabled !== false, onChange: (e) => patchServer(s.id, { enabled: e.target.checked }) }),
                t('serverEnabled')),
              s.kind === 'crew' ? h('label', { className: 'cf-row', style: { gap: 4 } },
                h('input', { type: 'radio', name: 'cf-primary', checked: primary === s.id, onChange: () => setPrimary(s.id) }),
                t('primary')) : null,
              h('span', { style: { flex: 1 } }),
              h('button', {
                className: 'cf-btn', disabled: probeResults[s.id]?.state === 'testing',
                onClick: () => void probe(s),
              }, probeResults[s.id]?.state === 'testing' ? t('probeTesting') : t('test')),
              h('button', { className: 'cf-btn', 'data-danger': true, onClick: () => { setServers((prev) => prev.filter((x) => x.id !== s.id)); if (primary === s.id) setPrimary(''); clearProbe(s.id); } }, t('removeServer'))),
            probeResults[s.id] ? h('div', {
              className: probeResults[s.id].state === 'error' ? 'cf-error' : probeResults[s.id].state === 'ok' ? 'cf-ok' : 'cf-hint',
              role: 'status',
            }, probeResults[s.id].text) : null,
            advanced);
        }),
        h('div', { className: 'cf-row' },
          h('button', {
            className: 'cf-btn', onClick: () => setServers((prev) => [...prev, {
              id: `server-${Math.random().toString(36).slice(2, 6)}`, label: '', url: '', enabled: true,
              kind: prev.some((s) => s.kind === 'crew') ? 'tool' : 'crew', description: '', allow: [],
            }]),
          }, t('addServer'))),

        h('div', { className: 'cf-section' }, t('settingsFeishu')),
        h('div', { className: 'cf-panel' },
          h('div', { className: 'cf-row' },
            h('span', { className: 'cf-status', style: { '--cf-tone': statusTone } }, statusText),
            h('span', { style: { flex: 1 } }),
            h('button', { className: 'cf-btn', disabled: testing || busy, onClick: () => void testFeishu() }, testing ? t('feishuTesting') : t('feishuTest'))),
          h('details', null,
            h('summary', null, t('feishuGuide')),
            h('ol', { className: 'cf-steps', style: { marginTop: 6 } },
              h('li', null, t('feishuStep1')),
              h('li', null, t('feishuStep2')),
              h('li', null, t('feishuStep3')))),
          h('label', { className: 'cf-row', style: { gap: 6 } },
            h('input', { type: 'checkbox', checked: feishu.enabled === true, onChange: (e) => toggleFeishu({ enabled: e.target.checked }) }),
            t('enabled')),
          h('div', { className: 'cf-grid' },
            h('span', { className: 'cf-muted' }, t('appId')),
            h('input', { className: 'cf-input', value: feishu.appId ?? '', placeholder: 'cli_xxxxx', onChange: (e) => toggleFeishu({ appId: e.target.value }) }),
            h('span', { className: 'cf-muted' }, t('secret')),
            h('div', { className: 'cf-row' },
              h('input', {
                className: 'cf-input', style: { flex: 1, minWidth: 180 }, type: 'password', placeholder: feishu.hasSecret ? t('secretSet') : '',
                value: secret, onChange: (e) => setSecret(e.target.value),
              }),
              feishu.hasSecret ? h('label', { className: 'cf-row', style: { gap: 4 } },
                h('input', { type: 'checkbox', checked: feishu.clearSecret === true, onChange: (e) => toggleFeishu({ clearSecret: e.target.checked }) }),
                t('clearSecret')) : null),
            h('span', { className: 'cf-muted' }, t('domain')),
            h('select', { className: 'cf-select', value: feishu.domain ?? 'feishu', onChange: (e) => toggleFeishu({ domain: e.target.value }) },
              h('option', { value: 'feishu' }, t('feishuDomain')), h('option', { value: 'lark' }, t('larkDomain')))),
          h('div', { className: 'cf-hint' }, t('secretHint')),
          h('div', { className: 'cf-grid', style: { marginTop: 4 } },
            h('span', { className: 'cf-muted' }, t('users')),
            h('textarea', { className: 'cf-textarea', placeholder: 'ou_xxxxxxxx', value: feishu.usersText ?? toLines(feishu.users), onChange: (e) => toggleFeishu({ usersText: e.target.value }) }),
            h('span', { className: 'cf-muted' }, t('groups')),
            h('textarea', { className: 'cf-textarea', placeholder: 'oc_xxxxxxxx', value: feishu.groupsText ?? toLines(feishu.groups), onChange: (e) => toggleFeishu({ groupsText: e.target.value }) }),
            h('span', { className: 'cf-muted' }, t('requireMention')),
            h('input', { type: 'checkbox', checked: feishu.requireMention !== false, onChange: (e) => toggleFeishu({ requireMention: e.target.checked }) }),
            h('span', { className: 'cf-muted' }, t('projectId')),
            h('div', { className: 'cf-row' },
              h('input', { className: 'cf-input', style: { flex: 1, minWidth: 160 }, value: feishu.projectId ?? '', onChange: (e) => toggleFeishu({ projectId: e.target.value }) }),
              projects.length ? h('select', {
                className: 'cf-select', value: '', onChange: (e) => { if (e.target.value) toggleFeishu({ projectId: e.target.value }); },
              }, h('option', { value: '' }, '—'), projects.map((p) => h('option', { key: p.id, value: p.id }, p.name))) : null,
              h('button', { className: 'cf-btn', onClick: () => void loadProjects() }, t('fetchProjects')))),
          (info?.accessRequests ?? []).length ? h('div', { className: 'cf-note' },
            h('strong', null, t('accessRequests')),
            h('div', { className: 'cf-hint', style: { margin: '4px 0 6px' } }, t('accessHint')),
            (info.accessRequests ?? []).map((req) => h('div', { key: `${req.kind}:${req.id}`, className: 'cf-row', style: { marginBottom: 4 } },
              h('span', { className: 'cf-badge' }, req.kind === 'group' ? t('accessGroup') : t('accessDm')),
              h('code', { className: 'cf-code' }, req.id),
              h('button', { className: 'cf-btn', 'data-primary': true, onClick: () => void grantAccess(req) }, t('allow')),
              h('button', { className: 'cf-btn', onClick: () => void dismissAccess(req) }, t('ignore'))))) : null),

        h('details', { className: 'cf-panel' },
          h('summary', null, t('settingsGeneral')),
          h('div', { className: 'cf-grid', style: { marginTop: 6 } },
            h('span', { className: 'cf-muted' }, t('provider')),
            h('select', {
              className: 'cf-select', value: provider,
              onChange: (e) => void chooseProvider(e.target.value),
            },
            h('option', { value: '' }, defaultLlmLabel),
            providerChoices.map((p) => h('option', { key: p.id, value: p.id },
              p.name === p.id ? p.id : `${p.name}（${p.id}）`))),
            h('span', { className: 'cf-muted' }, t('model')),
            h('select', {
              className: 'cf-select',
              value: provider === '' ? '' : model,
              disabled: provider === '' || llmLoading || modelChoices.length === 0,
              onChange: (e) => setModel(e.target.value),
            }, modelSelectChildren),
            h('span', { className: 'cf-muted' }, t('pollSeconds')),
            h('input', { className: 'cf-input', type: 'number', min: 5, max: 300, value: pollSeconds, onChange: (e) => setPollSeconds(e.target.value) }),
            h('span', { className: 'cf-muted' }, t('notify')),
            h('select', { className: 'cf-select', value: notify, onChange: (e) => setNotify(e.target.value) },
              h('option', { value: 'changes' }, t('notifyChanges')),
              h('option', { value: 'final' }, t('notifyFinal')),
              h('option', { value: 'silent' }, t('notifySilent'))),
            h('span', { className: 'cf-muted' }, t('retentionDays')),
            h('input', { className: 'cf-input', type: 'number', min: 1, max: 365, value: retentionDays, onChange: (e) => setRetentionDays(e.target.value) }),
            llmError ? h('div', { className: 'cf-error', style: { gridColumn: '1 / -1' } }, llmError) : null)),

        error ? h('div', { className: 'cf-error' }, error) : null,
        notice ? h('div', { className: 'cf-ok' }, notice) : null,
        h('div', { className: 'cf-savebar' },
          h('button', { className: 'cf-btn', 'data-primary': true, disabled: busy, onClick: () => void save() }, busy ? t('saving') : (feishu.enabled ? t('saveConnect') : t('save')))));
    }

    function toLines(list) { return Array.isArray(list) ? list.join('\n') : ''; }

    // ---------- Pending decisions ----------
    function PendingList({ rpc, t, info, onDone }) {
      const pending = info?.pending ?? [];
      const [choice, setChoice] = React.useState({});
      if (!pending.length) return null;
      const rows = pending.map((p) => {
        const options = [
          h('option', { value: '' }, t('pendingHint')),
          ...(info?.recentTasks ?? []).map((task) => h('option', { key: task.id, value: task.id }, `${task.title ?? task.id} (${task.id})`)),
        ];
        return h('div', { key: p.id, className: 'cf-row' },
          h('span', { className: 'cf-muted' }, `${p.action} · ${p.title ?? ''}`),
          h('span', { className: 'cf-badge' }, new Date(p.at).toLocaleTimeString()),
          h('select', {
            className: 'cf-select', value: choice[p.id] ?? '',
            onChange: (e) => setChoice((c) => ({ ...c, [p.id]: e.target.value })),
          }, options),
          h('button', {
            className: 'cf-btn', 'data-primary': true, disabled: !choice[p.id],
            onClick: async () => {
              await rpc('resolve', { id: p.id, choice: 'bind', taskId: choice[p.id] });
              onDone?.();
            },
          }, t('bind')),
          h('button', {
            className: 'cf-btn',
            onClick: async () => {
              await rpc('resolve', { id: p.id, choice: 'dismiss' });
              onDone?.();
            },
          }, t('dismiss')));
      });
      return h('div', { className: 'cf-panel' }, h('strong', null, t('pending')), rows);
    }

    // ---------- Page ----------
    function Page(ctx, t) {
      return function PageComponent() {
        const rpc = React.useMemo(() => makeRpc(ctx), []);
        const [info, setInfo] = React.useState(null);
        const [tab, setTab] = React.useState('tasks');
        const [error, setError] = React.useState('');
        const [recentTasks, setRecentTasks] = React.useState([]);

        const refreshInfo = React.useCallback(async () => {
          try {
            const next = await rpc('info', {});
            setInfo(next);
            setError('');
            const crewServer = next.settings.primary || (next.settings.servers ?? []).find((s) => s.enabled && s.kind === 'crew')?.id;
            if (crewServer) {
              try {
                const out = await rpc('list', { serverId: crewServer, limit: 20, offset: 0 });
                setRecentTasks(out.tasks ?? []);
              } catch { /* list errors surface in the tasks tab */ }
            }
          } catch (err) { setError(err.message); }
        }, [rpc]);

        React.useEffect(() => { void refreshInfo(); }, [refreshInfo]);

        const pollSeconds = Math.max(5, info?.settings?.pollSeconds ?? 20);
        React.useEffect(() => {
          const timer = setInterval(() => { void refreshInfo(); }, pollSeconds * 1000);
          return () => clearInterval(timer);
        }, [pollSeconds, refreshInfo]);

        const connected = info?.feishu?.connected === true;

        return h('div', { className: 'cf-root' },
          h(Style, null),
          h('div', { className: 'cf-header' },
            h('span', { className: 'cf-title' }, t('title')),
            h('span', { className: 'cf-dot', style: { background: connected ? 'var(--dsw-alias-state-success-primary)' : 'var(--dsw-alias-state-idle-primary)' }, title: connected ? t('feishuOn') : (info?.feishu?.message || t('feishuOff')) }),
            h('button', { className: 'cf-tabbtn', 'data-active': tab === 'tasks', onClick: () => setTab('tasks') }, t('tabTasks')),
            h('button', { className: 'cf-tabbtn', 'data-active': tab === 'settings', onClick: () => setTab('settings') }, t('tabSettings')),
            h('span', { style: { flex: 1 } }),
            info?.counts?.running ? h('span', { className: 'cf-badge' }, `${t('running')} ${info.counts.running}`) : null),
          error ? h('div', { className: 'cf-body' }, h('div', { className: 'cf-error' }, `${t('loadFailed')}: ${error}`)) : null,
          !error && tab === 'tasks'
            ? h('div', { className: 'cf-body' },
              h(PendingList, { rpc, t, info: { ...info, recentTasks }, onDone: () => void refreshInfo() }),
              h(TasksTab, { ctx, rpc, t, info, onChanged: () => void refreshInfo(), onOpenSettings: () => setTab('settings') }))
            : null,
          !error && tab === 'settings'
            ? h('div', { className: 'cf-body' },
              !info
                ? h('div', { className: 'cf-hint' }, t('loading'))
                : h(SettingsTab, { ctx, rpc, t, info, onSaved: () => void refreshInfo() }))
            : null);
      };
    }

    return {
      inject: ['slots', 'layout', 'locale', 'connection'],
      apply(ctx) {
        const t = makeT(ctx);
        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main', id: 'crewmate-panel', key: 'crewmate', order: 1,
        }, Page(ctx, t)));
        ctx.slots.inject('sidebar.footer.action', () => ctx.slots.register({
          name: 'sidebar.footer.action', id: 'crewmate-open', order: 1,
        }, FooterButton(ctx, t)));
      },
    };
  },
});
