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
        settingsGeneral: 'General', settingsServers: 'MCP servers', settingsFeishu: 'Feishu bot',
        addServer: 'Add server', removeServer: 'Remove', test: 'Test',
        name: 'Name', url: 'MCP URL', kind: 'Kind', crew: 'Crewmate', tool: 'Tool server',
        allow: 'Allowed tools (comma separated)', description: 'Notes', token: 'API token',
        tokenSet: 'Configured', clearToken: 'Clear stored token', primary: 'Primary Crewmate connection',
        provider: 'LLM provider (empty = host default)', model: 'LLM model',
        pollSeconds: 'Poll interval (seconds)', notify: 'Notify on', notifyChanges: 'any change', notifyFinal: 'final state only', notifySilent: 'never (silent)',
        retentionDays: 'Keep history (days)',
        enabled: 'Enabled', mode: 'Access mode', bridge: 'Bridge via dsh-im (shared bot, exclusive intake)',
        direct: 'Direct app (dedicated Feishu app required)',
        bot: 'Bot account', appId: 'App ID', domain: 'Platform', feishuDomain: 'Feishu', larkDomain: 'Lark',
        secret: 'App secret', secretSet: 'Configured', clearSecret: 'Clear stored secret',
        users: 'Allowed users (open_id, one per line)', groups: 'Allowed groups (chat_id, one per line)',
        requireMention: 'Require @mention in groups', projectId: 'Default project (optional)', fetchProjects: 'Load projects',
        save: 'Save settings', saved: 'Saved', saving: 'Saving…',
        feishuOn: 'Feishu connected', feishuOff: 'Feishu offline',
        pending: 'Unconfirmed task creation', bind: 'Bind', dismiss: 'Dismiss', pendingHint: 'Pick the task created for this request:',
        loadFailed: 'Load failed', empty: 'No tasks yet', pagePrev: 'Prev', pageNext: 'Next',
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
        settingsGeneral: '通用', settingsServers: 'MCP 连接', settingsFeishu: '飞书机器人',
        addServer: '添加连接', removeServer: '删除', test: '测试',
        name: '名称', url: 'MCP 地址', kind: '类型', crew: 'Crewmate', tool: '工具服务',
        allow: '允许的工具（逗号分隔）', description: '备注', token: 'API 令牌',
        tokenSet: '已配置', clearToken: '清除已存令牌', primary: '主 Crewmate 连接',
        provider: 'LLM Provider（留空用宿主默认）', model: 'LLM 模型',
        pollSeconds: '轮询间隔（秒）', notify: '状态通知', notifyChanges: '每次变化', notifyFinal: '仅终态', notifySilent: '关闭',
        retentionDays: '历史保留（天）',
        enabled: '启用', mode: '接入方式', bridge: '经 dsh-im 桥接（共用机器人，独占接入）',
        direct: '独立应用（需要专用飞书应用）',
        bot: '机器人账号', appId: 'App ID', domain: '平台', feishuDomain: '飞书', larkDomain: 'Lark',
        secret: 'App Secret', secretSet: '已配置', clearSecret: '清除已存密钥',
        users: '允许的用户（open_id，每行一个）', groups: '允许的群（chat_id，每行一个）',
        requireMention: '群聊需要 @机器人', projectId: '默认项目（可选）', fetchProjects: '获取项目',
        save: '保存设置', saved: '已保存', saving: '保存中…',
        feishuOn: '飞书已连接', feishuOff: '飞书未连接',
        pending: '待确认的任务创建', bind: '绑定', dismiss: '忽略', pendingHint: '选择该请求对应的任务：',
        loadFailed: '加载失败', empty: '暂无任务', pagePrev: '上一页', pageNext: '下一页',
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

      React.useEffect(() => {
        setServers(initial.servers ?? []);
        setPrimary(initial.primary ?? '');
        setProvider(initial.provider ?? '');
        setModel(initial.model ?? '');
        setPollSeconds(initial.pollSeconds ?? 20);
        setNotify(initial.notify ?? 'changes');
        setRetentionDays(initial.retentionDays ?? 14);
        setFeishu({ ...(initial.feishu ?? {}) });
      }, [info?.settings]);

      const patchServer = (id, patch) => setServers((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));

      const buildPayload = () => ({
        servers: servers.map((s) => ({
          ...s,
          ...(tokens[s.id] ? { token: tokens[s.id] } : {}),
          ...(tokens[`${s.id}__clear`] ? { clearToken: true } : {}),
        })),
        primary, provider, model,
        pollSeconds: Number(pollSeconds) || 20,
        notify, retentionDays: Number(retentionDays) || 14,
        feishu: {
          ...feishu,
          users: String(feishu.usersText ?? toLines(feishu.users)),
          groups: String(feishu.groupsText ?? toLines(feishu.groups)),
          ...(secret ? { secret } : {}),
          ...(feishu.clearSecret ? { clearSecret: true } : {}),
        },
      });

      const save = async () => {
        setBusy(true); setError(''); setNotice('');
        try {
          const payload = buildPayload();
          payload.feishu.users = String(payload.feishu.users).split('\n').map((x) => x.trim()).filter(Boolean);
          payload.feishu.groups = String(payload.feishu.groups).split('\n').map((x) => x.trim()).filter(Boolean);
          await rpc('save', { settings: payload });
          setNotice(t('saved'));
          setTokens({}); setSecret('');
          onSaved?.();
        } catch (err) { setError(err.message); } finally { setBusy(false); }
      };

      const probe = async (id) => {
        setError(''); setNotice('');
        try {
          const out = await rpc('probe', { serverId: id });
          setNotice(`${id}: ${out.name} ${out.version} · ${out.tools.length} tools · ${out.latencyMs}ms`);
        } catch (err) { setError(`${id}: ${err.message}`); }
      };

      const crewServer = primary || servers.find((s) => s.kind === 'crew')?.id || '';
      const loadProjects = async () => {
        if (!crewServer) return;
        try {
          const out = await rpc('projects', { serverId: crewServer });
          setProjects(out.projects ?? []);
          setNotice(`${out.projects?.length ?? 0} projects`);
        } catch (err) { setError(err.message); }
      };

      return h('div', { style: { display: 'flex', flexDirection: 'column', gap: 12, maxWidth: 760 } },
        h('div', { className: 'cf-section' }, t('settingsServers')),
        servers.map((s) => h('div', { key: s.id, className: 'cf-panel' },
          h('div', { className: 'cf-grid' },
            h('span', { className: 'cf-muted' }, t('name')),
            h('input', { className: 'cf-input', value: s.label ?? '', onChange: (e) => patchServer(s.id, { label: e.target.value }) }),
            h('span', { className: 'cf-muted' }, t('url')),
            h('input', { className: 'cf-input', value: s.url, onChange: (e) => patchServer(s.id, { url: e.target.value }) }),
            h('span', { className: 'cf-muted' }, t('kind')),
            h('select', { className: 'cf-select', value: s.kind, onChange: (e) => patchServer(s.id, { kind: e.target.value }) },
              h('option', { value: 'crew' }, t('crew')), h('option', { value: 'tool' }, t('tool'))),
            h('span', { className: 'cf-muted' }, t('allow')),
            h('input', { className: 'cf-input', value: (s.allow ?? []).join(', '), onChange: (e) => patchServer(s.id, { allow: e.target.value.split(',').map((x) => x.trim()).filter(Boolean) }) }),
            h('span', { className: 'cf-muted' }, t('description')),
            h('input', { className: 'cf-input', value: s.description ?? '', onChange: (e) => patchServer(s.id, { description: e.target.value }) }),
            h('span', { className: 'cf-muted' }, t('token')),
            h('div', { className: 'cf-row' },
              h('input', {
                className: 'cf-input', type: 'password', placeholder: s.hasToken ? t('tokenSet') : '',
                value: tokens[s.id] ?? '', onChange: (e) => setTokens((prev) => ({ ...prev, [s.id]: e.target.value })),
              }),
              s.hasToken ? h('label', { className: 'cf-row', style: { gap: 4 } },
                h('input', {
                  type: 'checkbox', checked: tokens[`${s.id}__clear`] === true,
                  onChange: (e) => setTokens((prev) => ({ ...prev, [`${s.id}__clear`]: e.target.checked })),
                }), t('clearToken')) : null),
            h('span', { className: 'cf-muted' }, t('enabled')),
            h('input', { type: 'checkbox', checked: s.enabled !== false, onChange: (e) => patchServer(s.id, { enabled: e.target.checked }) })),
          h('div', { className: 'cf-row' },
            h('label', { className: 'cf-row', style: { gap: 4 } },
              h('input', { type: 'radio', name: 'cf-primary', checked: primary === s.id && s.kind === 'crew', onChange: () => setPrimary(s.kind === 'crew' ? s.id : primary) }),
              t('primary')),
            h('button', { className: 'cf-btn', onClick: () => void probe(s.id) }, t('test')),
            h('button', { className: 'cf-btn', 'data-danger': true, onClick: () => setServers((prev) => prev.filter((x) => x.id !== s.id)) }, t('removeServer'))))),
        h('button', {
          className: 'cf-btn', onClick: () => setServers((prev) => [...prev, {
            id: `server-${Math.random().toString(36).slice(2, 6)}`, label: '', url: '', enabled: true,
            kind: 'crew', description: '', allow: [],
          }]),
        }, t('addServer')),

        h('div', { className: 'cf-section' }, t('settingsGeneral')),
        h('div', { className: 'cf-grid' },
          h('span', { className: 'cf-muted' }, t('provider')),
          h('input', { className: 'cf-input', value: provider, onChange: (e) => setProvider(e.target.value) }),
          h('span', { className: 'cf-muted' }, t('model')),
          h('input', { className: 'cf-input', value: model, onChange: (e) => setModel(e.target.value) }),
          h('span', { className: 'cf-muted' }, t('pollSeconds')),
          h('input', { className: 'cf-input', type: 'number', min: 5, max: 300, value: pollSeconds, onChange: (e) => setPollSeconds(e.target.value) }),
          h('span', { className: 'cf-muted' }, t('notify')),
          h('select', { className: 'cf-select', value: notify, onChange: (e) => setNotify(e.target.value) },
            h('option', { value: 'changes' }, t('notifyChanges')),
            h('option', { value: 'final' }, t('notifyFinal')),
            h('option', { value: 'silent' }, t('notifySilent'))),
          h('span', { className: 'cf-muted' }, t('retentionDays')),
          h('input', { className: 'cf-input', type: 'number', min: 1, max: 365, value: retentionDays, onChange: (e) => setRetentionDays(e.target.value) })),

        h('div', { className: 'cf-section' }, `${t('settingsFeishu')} · ${info?.feishu?.connected ? t('feishuOn') : t('feishuOff')}`),
        h('div', { className: 'cf-grid' },
          h('span', { className: 'cf-muted' }, t('enabled')),
          h('input', { type: 'checkbox', checked: feishu.enabled === true, onChange: (e) => setFeishu((f) => ({ ...f, enabled: e.target.checked })) }),
          h('span', { className: 'cf-muted' }, t('mode')),
          h('select', { className: 'cf-select', value: feishu.mode ?? 'bridge', onChange: (e) => setFeishu((f) => ({ ...f, mode: e.target.value })) },
            h('option', { value: 'bridge' }, t('bridge')), h('option', { value: 'direct' }, t('direct'))),
          feishu.mode !== 'direct' ? h(React.Fragment, null,
            h('span', { className: 'cf-muted' }, t('bot')),
            h('select', {
              className: 'cf-select', value: feishu.botId ?? '',
              onChange: (e) => {
                const bot = (info?.bots ?? []).find((b) => b.id === e.target.value);
                setFeishu((f) => ({ ...f, botId: e.target.value, fingerprint: bot?.fingerprint ?? f.fingerprint }));
              },
            },
            h('option', { value: '' }, '—'),
            (info?.bots ?? []).map((b) => h('option', { key: b.id, value: b.id }, `${b.name}${b.connected ? ' ●' : ''}`)))) : null,
          feishu.mode === 'direct' ? h(React.Fragment, null,
            h('span', { className: 'cf-muted' }, t('appId')),
            h('input', { className: 'cf-input', value: feishu.appId ?? '', onChange: (e) => setFeishu((f) => ({ ...f, appId: e.target.value })) }),
            h('span', { className: 'cf-muted' }, t('domain')),
            h('select', { className: 'cf-select', value: feishu.domain ?? 'feishu', onChange: (e) => setFeishu((f) => ({ ...f, domain: e.target.value })) },
              h('option', { value: 'feishu' }, t('feishuDomain')), h('option', { value: 'lark' }, t('larkDomain'))),
            h('span', { className: 'cf-muted' }, t('secret')),
            h('div', { className: 'cf-row' },
              h('input', { className: 'cf-input', type: 'password', placeholder: feishu.hasSecret ? t('secretSet') : '', value: secret, onChange: (e) => setSecret(e.target.value) }),
              feishu.hasSecret ? h('label', { className: 'cf-row', style: { gap: 4 } },
                h('input', { type: 'checkbox', checked: feishu.clearSecret === true, onChange: (e) => setFeishu((f) => ({ ...f, clearSecret: e.target.checked })) }), t('clearSecret')) : null)) : null,
          h('span', { className: 'cf-muted' }, t('users')),
          h('textarea', { className: 'cf-textarea', value: feishu.usersText ?? toLines(feishu.users), onChange: (e) => setFeishu((f) => ({ ...f, usersText: e.target.value })) }),
          h('span', { className: 'cf-muted' }, t('groups')),
          h('textarea', { className: 'cf-textarea', value: feishu.groupsText ?? toLines(feishu.groups), onChange: (e) => setFeishu((f) => ({ ...f, groupsText: e.target.value })) }),
          h('span', { className: 'cf-muted' }, t('requireMention')),
          h('input', { type: 'checkbox', checked: feishu.requireMention !== false, onChange: (e) => setFeishu((f) => ({ ...f, requireMention: e.target.checked })) }),
          h('span', { className: 'cf-muted' }, t('projectId')),
          h('div', { className: 'cf-row' },
            h('input', { className: 'cf-input', value: feishu.projectId ?? '', onChange: (e) => setFeishu((f) => ({ ...f, projectId: e.target.value })) }),
            projects.length ? h('select', {
              className: 'cf-select', value: '', onChange: (e) => { if (e.target.value) setFeishu((f) => ({ ...f, projectId: e.target.value })); },
            }, h('option', { value: '' }, '—'), projects.map((p) => h('option', { key: p.id, value: p.id }, p.name))) : null,
            h('button', { className: 'cf-btn', onClick: () => void loadProjects() }, t('fetchProjects')))),

        error ? h('div', { className: 'cf-error' }, error) : null,
        notice ? h('div', { className: 'cf-ok' }, notice) : null,
        h('div', { className: 'cf-row' },
          h('button', { className: 'cf-btn', 'data-primary': true, disabled: busy, onClick: () => void save() }, busy ? t('saving') : t('save'))));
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
            h('span', { className: 'cf-dot', style: { background: connected ? 'var(--dsw-alias-state-success-primary)' : 'var(--dsw-alias-state-idle-primary)' }, title: connected ? t('feishuOn') : t('feishuOff') }),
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
            ? h('div', { className: 'cf-body' }, h(SettingsTab, { ctx, rpc, t, info, onSaved: () => void refreshInfo() }))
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
