# dsh-crewmate-feishu

[中文](#中文) | [English](#english)

---

<a id="中文"></a>

## 中文

Crewmate 任务与飞书机器人的 DeepSeek Harness 插件：通过 MCP 派发 Crewmate（WorkBuddy 平台）任务并在任务工作台管理；飞书机器人把聊天消息路由成任务或追问，由 DSH 本地模型判断意图。

![icon](icon.svg)

### 功能

- **多 MCP 连接**：可配置多个 Streamable HTTP MCP（仅允许 https 或本机 http，拒绝重定向与内嵌凭据；令牌存 DSH 凭据库，不进配置文件）。`crew` 类型连接提供任务操作；`tool` 类型连接只向本地模型暴露 `readOnlyHint` 且在允许列表内的只读查询工具。
- **任务工作台**：DSH 侧栏「Crewmate 任务」进入。任务列表支持搜索、状态筛选、分页、按连接切换；详情含摘要、最新回复、消息记录、计划子任务、任务提问卡（`ask_user_question`）作答，以及发送追问、打断（可带新指令）、取消、删除。
- **飞书接入**（两种模式）：
  - **桥接模式**：复用本机 [dsh-im](https://github.com/xmanrui/dsh-im) 已验证的飞书机器人（独占文本接入，`inboundVersion: 1` 的 `consumeInbound` / `replyChecked`）。
  - **直连模式**：使用独立飞书应用（App ID + Secret）官方 SDK 长连接。**不要与其它机器人共用同一个飞书应用**，否则会挤掉对方的连接。
  - 两种模式均只处理文本；用户/群白名单为空时一律拒绝（fail-closed）；群聊可要求 @机器人。
- **会话与任务绑定**：会话键 = 机器人 + 会话 + 话题 + 发送者。已绑定的任务（无论运行中还是已结束）会接收后续消息作为追问（`send`）；只有显式 `/new` 解绑后，下一条执行描述才创建新任务 —— 不会每句话都新建任务。
- **意图路由**：普通消息由 DSH 默认模型（或插件设置里的 provider/model）判断：直接回答 / 查询状态 / 派发执行。模型不能改写派发内容、指定目标 taskId、或直接调用取消/删除等写操作。
- **可靠性**：按 `message_id` 幂等去重；按会话串行处理；任务创建失败且结果未知时登记「待确认」，后台按标题对账自动绑定，也可在页面手动绑定/忽略；后台轮询（默认 20 秒，可配）跟踪状态变化，按设置推送飞书通知（每次变化 / 仅终态 / 关闭）；历史按保留天数清理；状态持久化（storageDomain 或内置 JSON 存储），Host 重启后会话绑定不丢。

### 飞书命令

| 命令 | 作用 |
|---|---|
| `/run <内容>` | 强制创建新任务 |
| `/send <内容>` | 向当前绑定任务追加消息 |
| `/status` | 查看当前任务状态 |
| `/tasks` | 最近任务列表 |
| `/stop` | 取消当前任务并解绑 |
| `/new` | 解绑当前任务 |
| `/help` | 帮助 |

### 安装

1. 安装 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)。
2. 克隆本仓库，在 DSH 的 **Plugins → Add plugin** 中选择本目录安装（或用 CLI `dsh plugin add <目录>`）。
3. 打开「Crewmate 任务」→ 设置：
   - 添加 Crewmate MCP 连接（URL 形如 `https://<host>/mcp`），填 API 令牌，点「测试」，设为主连接；
   - （可选）配置工具类型 MCP 与允许的只读工具；
   - 配置飞书接入模式与白名单，保存。

### 开发与测试

```bash
npm install
npm test        # node --test，32 个用例
```

无构建步骤；Host 与 Client 均为纯 ESM JavaScript。

### 已知限制

- 仅文本消息；图片/文件暂不支持。
- 飞书回复为纯文本，长度截断到 3800 字。
- 运行中任务的普通追问是排队语义（当前回合结束后处理）；需要立即改向请用「打断」。
- 桥接模式独占文本后，dsh-im 不再为该机器人创建会话，也不接收卡片按钮回调。
- 「待确认」任务的后台对账按「标题精确匹配 + 未绑定」判定，多个候选时保持待确认，请在页面手动绑定。

## English

A DeepSeek Harness plugin that connects **Crewmate** (the WorkBuddy multi-agent platform) over MCP with a **Feishu/Lark bot** and a task workbench page.

- **Multi-MCP configuration**: multiple Streamable-HTTP MCP servers; only `https` or loopback `http`, redirects refused, tokens stored in the DSH credential store. Crew servers expose task operations; tool servers expose only allow-listed read-only (`readOnlyHint`) tools to the local model.
- **Task workbench**: search/filter/paginate tasks, inspect summaries, replays, plans and pending `ask_user_question` cards; send follow-ups, interrupt (optionally with a new instruction), cancel or delete.
- **Feishu intake**: either bridge through a verified local [dsh-im](https://github.com/xmanrui/dsh-im) bot (exclusive text intake) or run a dedicated Feishu app via the official SDK. Empty user/group whitelists deny everything (fail closed).
- **Conversation-to-task binding**: a bound task — running or finished — receives follow-ups; only an explicit `/new` unbinds, so ordinary follow-up messages never spawn duplicate tasks.
- **Local-model intent routing**: the DSH model decides answer vs. status vs. dispatch; it cannot rewrite dispatched content or pick target tasks.
- **Reliability**: per-`message_id` dedup, per-conversation serialization, reconciliation of unconfirmed task creations, background polling with configurable Feishu notifications, retention-based cleanup, and durable state that survives Host restarts.

See the [Chinese section](#中文) for full details, commands and the known limitations.

### Development

```bash
npm install
npm test
```

### License

[MIT](LICENSE) · Runtime dependencies are MIT-licensed, see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
