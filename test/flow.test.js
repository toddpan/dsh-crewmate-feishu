import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseCommand, conversationKey, planDispatch,
  formatStatus, formatTaskList, formatAck, formatHelp, isTerminal,
} from '../lib/flow.js';

test('parseCommand', () => {
  assert.deepEqual(parseCommand('/run 写个爬虫'), { kind: 'run', rest: '写个爬虫' });
  assert.deepEqual(parseCommand('/STOP'), { kind: 'stop', rest: '' });
  assert.deepEqual(parseCommand('/new'), { kind: 'new', rest: '' });
  assert.deepEqual(parseCommand('/tasks'), { kind: 'tasks', rest: '' });
  assert.deepEqual(parseCommand('/send 补充：加上重试'), { kind: 'send', rest: '补充：加上重试' });
  assert.deepEqual(parseCommand('/help'), { kind: 'help', rest: '' });
  assert.deepEqual(parseCommand('普通消息 /run 不算'), { kind: 'none', rest: '普通消息 /run 不算' });
  assert.deepEqual(parseCommand('/unknown x'), { kind: 'none', rest: '/unknown x' });
  assert.deepEqual(parseCommand('/run'), { kind: 'run', rest: '' });
  assert.deepEqual(parseCommand('   /run   内容  '), { kind: 'run', rest: '内容' });
});

test('conversationKey isolates bot/chat/thread/sender', () => {
  const event = {
    botId: 'bot1',
    conversation: { kind: 'group', id: 'oc_1' },
    reply: { threadId: 'omt_1' },
    actor: { id: 'ou_a' },
  };
  assert.equal(conversationKey(event), 'bot1|group|oc_1|omt_1|ou_a');
  assert.notEqual(
    conversationKey({ ...event, actor: { id: 'ou_b' } }),
    conversationKey(event),
    'different senders must not share a binding',
  );
  assert.notEqual(
    conversationKey({ ...event, reply: {} }),
    conversationKey(event),
    'thread vs mainline must not share a binding',
  );
});

test('planDispatch keeps follow-ups on the bound task', () => {
  assert.deepEqual(planDispatch({ hasBinding: false, message: '做事', title: '做事' }), { op: 'create', message: '做事', title: '做事' });
  assert.deepEqual(planDispatch({ hasBinding: true, message: '继续，加上测试' }), { op: 'send', message: '继续，加上测试' });
  assert.deepEqual(planDispatch({ hasBinding: true, message: '  ' }).op, 'none');
});

test('isTerminal', () => {
  for (const s of ['completed', 'success', 'failed', 'partial_success', 'cancelled']) assert.equal(isTerminal(s), true);
  for (const s of ['running', 'draft', undefined]) assert.equal(isTerminal(s), false);
});

test('formatStatus and lists stay bounded and helpful', () => {
  assert.match(formatStatus(null), /没有绑定任务/);
  const task = { taskId: 't1', title: ' Demo ', status: 'running', running: true, summary: 'x'.repeat(2000), lastReply: 'y' };
  const text = formatStatus(task);
  assert.match(text, /t1/);
  assert.ok(text.length < 1600, `status text too long: ${text.length}`);
  const list = formatTaskList([{ taskId: 't1', title: 'T', status: 'failed', updatedAt: 1 }]);
  assert.match(list, /t1/);
  assert.match(formatAck('create', { taskId: 't9', title: 'X' }), /t9/);
  assert.match(formatAck('send', { queued: true }), /排队/);
  assert.match(formatAck('send', {}), /已发送/);
  assert.match(formatAck('interrupt', { queued: true }), /下一回合/);
  assert.match(formatAck('cancel'), /取消/);
  assert.match(formatAck('create_pending'), /尚未确认/);
  assert.match(formatHelp(), /\/run/);
});
