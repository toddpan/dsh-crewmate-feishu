/**
 * Pure conversation-flow helpers: Feishu text commands, dispatch policy and
 * reply formatting. No I/O — everything here is covered by unit tests and the
 * host orchestrator composes these decisions with the MCP adapter and storage.
 */

const COMMAND_RE = /^\/(new|tasks|status|stop|run|send|help)(?:\s+([\s\S]+))?$/i;

/** Parse a Feishu text message into a command (or none). */
export function parseCommand(text) {
  const raw = String(text ?? '').trim();
  const match = raw.match(COMMAND_RE);
  if (!match) return { kind: 'none', rest: raw };
  return { kind: match[1].toLowerCase(), rest: String(match[2] ?? '').trim() };
}

/**
 * Conversation key per the confirmed plan:
 * bot + chat kind + chat id + thread (if any) + sender id.
 */
export function conversationKey(event) {
  const parts = [
    String(event?.botId ?? ''),
    String(event?.conversation?.kind ?? ''),
    String(event?.conversation?.id ?? ''),
    String(event?.reply?.threadId ?? ''),
    String(event?.actor?.id ?? ''),
  ];
  return parts.join('|');
}

/**
 * Decide the concrete operation for an execution request.
 * Policy (confirmed plan): a bound task — running or finished — receives
 * follow-ups via send; a new task only starts when nothing is bound.
 */
export function planDispatch({ hasBinding, message, title }) {
  const text = String(message ?? '').trim();
  if (!text) return { op: 'none', reason: 'empty' };
  if (hasBinding) return { op: 'send', message: text };
  return { op: 'create', message: text, title };
}

const STATUS_LABELS = {
  draft: '草稿', running: '运行中', completed: '已完成', failed: '失败',
  partial_success: '部分成功', success: '成功', cancelled: '已取消',
};

export function statusLabel(status) {
  return STATUS_LABELS[String(status)] ?? String(status ?? '未知');
}

export function isTerminal(status) {
  return ['completed', 'failed', 'partial_success', 'success', 'cancelled'].includes(String(status));
}

export function formatStatus(task) {
  if (!task) return '当前没有绑定任务。发送执行描述即可创建新任务；/run <内容> 强制新建。';
  const lines = [
    `任务 ${task.title || task.taskId}`,
    `状态：${statusLabel(task.status)}${task.running ? '（执行中）' : ''}`,
    `ID：${task.taskId}`,
  ];
  if (task.summary) lines.push(`摘要：${clip(task.summary, 600)}`);
  if (task.lastReply) lines.push(`最新回复：${clip(task.lastReply, 600)}`);
  lines.push('继续追问直接发送消息；/new 解绑后重新开始。');
  return lines.join('\n');
}

export function formatTaskList(tasks) {
  if (!tasks?.length) return '还没有任务记录。发送执行描述即可创建任务。';
  const lines = tasks.slice(0, 8).map((t, i) => {
    const meta = [statusLabel(t.status)];
    if (t.updatedAt) meta.push(new Date(t.updatedAt).toLocaleString('zh-CN', { hour12: false }));
    return `${i + 1}. ${clip(t.title || t.taskId, 40)}（${meta.join(' · ')}）\n   ${t.taskId}`;
  });
  lines.push('', '续派：直接发消息绑定最近任务；查看详情请在 DSH 任务页打开。');
  return lines.join('\n');
}

export function formatAck(op, result) {
  if (op === 'create') {
    return `已创建任务：${clip(result.title || result.taskId, 60)}\nID：${result.taskId}\n后续消息会续派到这个任务；发送 /new 可解绑。`;
  }
  if (op === 'send') {
    return result.queued
      ? '消息已排队：任务正在执行当前回合，新消息会在本回合结束后处理。'
      : '消息已发送到当前任务，等待执行结果。';
  }
  if (op === 'interrupt') {
    return result.queued
      ? '已打断当前回合，新指令将立即作为下一回合执行。'
      : '任务当前没有运行中的回合，指令已按普通消息投递。';
  }
  if (op === 'cancel') return '任务已取消，会话绑定已解除。发送新的执行描述即可开始新任务。';
  if (op === 'create_pending') {
    return '任务创建请求已发出，但结果尚未确认。稍后会自动核对；也可发送 /tasks 查看。';
  }
  return clip(String(result ?? ''), 500);
}

export function formatHelp() {
  return [
    '指令：',
    '/run <内容> — 强制创建新任务',
    '/send <内容> — 向当前绑定任务追加消息',
    '/status — 查看当前任务状态',
    '/tasks — 最近任务列表',
    '/stop — 取消当前任务并解绑',
    '/new — 解绑当前任务（下一条执行描述将新建任务）',
    '/help — 本帮助',
    '',
    '普通消息由本地模型判断：执行类请求会自动续派到当前任务。',
  ].join('\n');
}

function clip(text, max) {
  const s = String(text ?? '');
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}
