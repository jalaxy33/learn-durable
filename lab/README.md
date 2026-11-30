# lab

跑通 `@earendil-works/pi-durable` **v1.7.0** 官方示例的实验目录。`examples/` 是改写成包导入的示例代码，`notes/` 是已收录示例的机制笔记。

## 运行

```bash
node examples/13-chat.ts     # Node 26 已默认剥离类型
npm run typecheck            # tsc --noEmit
```

本目录装的是发布包，导入解析到 `dist`。部分示例会调用真实模型，需要 `DEEPSEEK_API_KEY`；未设置时回退到脚本化的假模型或直接跳过。

## 示例

节间按使用频率与缺失代价排序，节内按依赖顺序。

### 1. 核心：读完能写一个能跑的 agent

| 文件 | 演示什么 | 关键机制 | 笔记 |
|---|---|---|---|
| [`13-chat.ts`](examples/13-chat.ts) | 一问一答 | `submit` / `wait` 的提交与结算；`pi.generation` 运行；sections 系统提示词；条目只追加 | [13-chat](notes/13-chat.md) |
| [`14-system-prompt.ts`](examples/14-system-prompt.ts) | 系统提示词 | sections + `wrapSection` 装饰；`pi.system` 只存差异补丁；`env` 工厂；每会话 agent | [14-system-prompt](notes/14-system-prompt.md) |
| [`16-coding-tools.ts`](examples/16-coding-tools.ts) | 带工具的一轮对话，JSONL 存储 | `Storage` 接口换实现；`env` 决定文件/进程访问；每个调用一个 `pi.tool` 任务；`beforeTool`/`afterTool`；工具错误是数据 | [16-coding-tools](notes/16-coding-tools.md) |
| [`15-real-model.ts`](examples/15-real-model.ts) | 用 DeepSeek 流式输出答案 | provider / `Models` 目录；`pi.live` 节流的部分回答；`watchDoc` 看文档；补齐差额 | [15-real-model](notes/15-real-model.md) |
| [`19-inbox.ts`](examples/19-inbox.ts) | 忙碌时的 steer、follow-up、write 与撤回 | 忙时提交的四种去向；`pi.inbox` 队列；边界放置顺序；write 不排队；`continue` | [19-inbox](notes/19-inbox.md) |
| [`12-recovery.ts`](examples/12-recovery.ts) | 自写任务 + 关掉重开继续（SQLite） | `defineTask` 阶段状态机；检查点 + `memo` 幂等；`sleepUntil` 睡眠不占调用 | [12-recovery](notes/12-recovery.md) |
| [`38-signals.ts`](examples/38-signals.ts) | `defineSignal()`、`harness.signal()` 的每种结果、提前到的信号立刻唤醒 sleep | 信号的 name/version/schema；五种投递结果；睡在 key 上、唤醒即消费；`wake()` 的宿主视角 | [38-signals](notes/38-signals.md) |
| [`39-ask-a-person.ts`](examples/39-ask-a-person.ts) | 问人：先答，再过期，迟到回答被拒 | 信号 + `until` 同时挂；`reason` 决定走哪条；时钟注入；过期后迟到值 `closed`；问题内容归宿主存 | [39-ask-a-person](notes/39-ask-a-person.md) |
| [`24-compaction.ts`](examples/24-compaction.ts) | 长对话压缩：后台、手动、上下文溢出后 | 三条触发路径；摘要是 `pi.compaction` 条目 + `head` 标记；手动压缩排队放置；`entries` 与 `context` 的区别 | [24-compaction](notes/24-compaction.md) |
| [`33-turn-limit-and-continue.ts`](examples/33-turn-limit-and-continue.ts) | 每会话 turn 上限、`runFailure`、不带用户消息继续 | `maxTurns` 存会话 agent；`turn_limit` 是可恢复停止；`continue` 重置预算且不排队；`nothing_to_answer` | [33-turn-limit-and-continue](notes/33-turn-limit-and-continue.md) |
| [`21-subagent-foreground.ts`](examples/21-subagent-foreground.ts) | 前台 subagent：调用拥有子会话，子 transcript 挂在调用下 | 子会话 `ownership: task`；`replay: "safe"` + owner 扫描 + `requestId` 的幂等三件套；`api.details` 暴露子会话；按条目 ID 读答案 | [21-subagent-foreground](notes/21-subagent-foreground.md) |

### 2. 进阶：loop 控制与编排

| 文件 | 演示什么 | 关键机制 | 笔记 |
|---|---|---|---|
| [`40-tool-waits-for-webhook.ts`](examples/40-tool-waits-for-webhook.ts) | CI 工具落在自己 webhook 的 signal 上：park 前崩溃（幂等 memo）与 park 中被 Stop（`cancel`） | 工具三段式；`replay: "safe"` + memo 幂等键；先登记回调再触发；park 不占进程；`cancel` 两种情况 | [40-tool-waits-for-webhook](notes/40-tool-waits-for-webhook.md) |
| [`41-tool-polls.ts`](examples/41-tool-polls.ts) | 按时间 park，带退避地轮询一个慢任务 | `{kind:"sleep", until}` 纯时间 park；checkpoint 累积轮次与间隔；指数退避封顶；幂等键 memo；`durationMs` 含停车时间 | [41-tool-polls](notes/41-tool-polls.md) |
| [`32-tests-after-edits.ts`](examples/32-tests-after-edits.ts) | `afterRun` 钩子在改过文件的 run 之后跑测试，失败则发起修复 run，输入等它们 | `afterRun` 在答案之后、把任务挂进 `run.afterRun`；按 `run.first`/`last` 扫条目判断改动；`hookTask`；提交里 `admit` 修复输入 + `requestId` 幂等；循环刹车 | [32-tests-after-edits](notes/32-tests-after-edits.md) |
| [`45-review-on-yield.ts`](examples/45-review-on-yield.ts) | `onYield` 审查 task，`{ continue }` 把 agent 送回去；排队的用户消息胜出 | 答案先提交、输入保持 `placed`；`run.yield.answer` 供审查；打回重置轮数并再审；`takesContinuation` 让用户输入优先 | [45-review-on-yield](notes/45-review-on-yield.md) |
| [`46-after-tools-terminate.ts`](examples/46-after-tools-terminate.ts) | `afterTools` task 问人是否继续：一次 steer，然后 `{ terminate: true }` | 轮内检查点；`terminate` 省掉下一次请求；steer 在终结提交里放行；任务睡信号期间零进程；`oneOf` schema | [46-after-tools-terminate](notes/46-after-tools-terminate.md) |
| [`43-subagent-waits.ts`](examples/43-subagent-waits.ts) | subagent 工具 park 在 `SubmissionSettled`（`notify`）上，子会话 park 在人身上 | `notify` 在结算提交里投内建信号；父调用零进程等待；醒来按条目 ID 读答案；失败变成错误结果 | [43-subagent-waits](notes/43-subagent-waits.md) |
| [`42-parallel-children.ts`](examples/42-parallel-children.ts) | `executeTool(..., { wait: false })` 与 `policy: "any"` 的 park，跨唤醒按 key 收结果 | `executeTool` 不等待 + `{kind:"wait",on,policy:"any"}`；key 跨唤醒重连；累积 `wake.ended`；`nestedTools` 可见；零进程扇出 | [42-parallel-children](notes/42-parallel-children.md) |
| [`23-child-tasks.ts`](examples/23-child-tasks.ts) | 一个 checkout 拥有并等待四笔支付：failFast、abort、重启 | 子任务 `ownership: task`；建任务+等待一次提交；三种 join policy；`failFast` 不带走父；abort 先子后父；`watchTaskGraph` 看树 | [23-child-tasks](notes/23-child-tasks.md) |
| [`22-subagent-background.ts`](examples/22-subagent-background.ts) | 常驻 subagent：生成、steer、停止、列出，答案回报给父会话，重启安全 | 文档记名字→会话；Anchor 后台任务让子会话越过主 agent 边界；Reporter 两阶段 + requestId + `reported[]`；`replay: "unsafe"` 的理由 | [22-subagent-background](notes/22-subagent-background.md) |
| [`27-reviewer.ts`](examples/27-reviewer.ts) | 自带 model、扩展、工具、目录的 reviewer 会话与评审循环 | 两个会话各自存 agent；`tools` 绝对列表实现只读；`onYield` 把“再查一遍”变成同 run 循环；必须有刹车 | [27-reviewer](notes/27-reviewer.md) |
| [`30-reload-and-restart.ts`](examples/30-reload-and-restart.ts) | 调用进行中重载扩展；存储的选择跨重启存活 | 扩展身份是名字；快照在阶段边界切换；重启后未安装则解析为空；改名即静默丢失 | [30-reload-and-restart](notes/30-reload-and-restart.md) |

### 3. 产品化装配

| 文件 | 演示什么 | 关键机制 | 笔记 |
|---|---|---|---|
| [`25-coding-agent.ts`](examples/25-coding-agent.ts) | 小编码 agent 的组装：工具、提示词、活设置、跟随会话目录的环境 | 五块零件的组装；getter 设置每次读取；env 工厂跟随会话 cwd；用 `bash pwd` 做自检回路；产品化缺口清单 | [25-coding-agent](notes/25-coding-agent.md) |
| [`26-plan-mode.ts`](examples/26-plan-mode.ts) | 只读 plan 模式，作为带自己 document 的扩展，用 `configure()` 切换 | 模式=改 agent（扩展 `add` + 工具绝对列表）；`null` 清回默认；切换落成 `pi.system` 补丁；`submit_plan` 用 `control.terminate` 收尾 | [26-plan-mode](notes/26-plan-mode.md) |
| [`29-tool-override.ts`](examples/29-tool-override.ts) | 部分会话换用同名 bash，再包一层给胜出的 bash 计时 | 同名工具按选中顺序替换（后者赢、位置不变）；`wrapTool` 按名字装饰、不捕获对象；包装器必须透传 park | [29-tool-override](notes/29-tool-override.md) |
| [`28-sandbox-per-conversation.ts`](examples/28-sandbox-per-conversation.ts) | 每会话一个 environment，从 app document 里查 | `env` 可异步、带 `conversationId` + 已提交 `read`；返回 `undefined` = 没有环境（工具干净失败）；`init` 在创建提交里写记录；`fork: initial` 不继承沙箱 | [28-sandbox-per-conversation](notes/28-sandbox-per-conversation.md) |
| [`44-approval-gate.ts`](examples/44-approval-gate.ts) | 审批闸：按参数派生 key、deadline 带 memo，含拒绝与过期 | 闸门三种返回；`sleep` 重跑 call 阶段；参数摘要当 key；deadline 必须 memo；拒绝/超时都是错误结果 | [44-approval-gate](notes/44-approval-gate.md) |
| [`47-fit-images.ts`](examples/47-fit-images.ts) | 存储前把图片适配模型上限：`fitImage` 附照片、`fit-images` 扩展处理工具截图 | 入库前适配的理由（不可变 + prompt cache）；两个入口；`omitted`/`notes` 结果；`imageLimits(model)`；Photon 在 worker 线程 | [47-fit-images](notes/47-fit-images.md) |
| [`17-print.ts`](examples/17-print.ts) | print 模式：提交 prompt，打印答案 | 等自己的 submission 而不是全局 idle；按条目 ID 读答案；`unanswered` 走 stderr + 退出码 1 | [17-print](notes/17-print.md) |
| [`18-json.ts`](examples/18-json.ts) | JSON 模式：原始 view 操作，或追加 entry + 每次变化触发的 `pi.live`，跑在 SQLite / JSONL / memory 上 | `ConversationView` 的窗口与 docs；ops 补丁 vs state 快照；折叠与积压整体替换；三种存储同构 | [18-json](notes/18-json.md) |
| [`20-late-join.ts`](examples/20-late-join.ts) | 运行中接入 view：先拿到运行中工具的输出，再看流式答案 | 中途接入 = 快照 + 之后增量（无重放）；`pi.live` 的三类过程数据与节奏；`api.output` 是有界的过程；客户端要自己记 `shown` 去重 | [20-late-join](notes/20-late-join.md) |
| [`31-transcript.ts`](examples/31-transcript.ts) | 客户端 transcript 走 windowed view：实时追加、带 gap 的停顿、加载与更早分页、用 `from` 续读 | 窗口 `min`/`max`；`ConversationTranscript.merge` 只增不改；`gap`/`earlier` 两类标记；`resume` 靠 `from` 续上；`fillGap` 一页一页补 | [31-transcript](notes/31-transcript.md) |
| [`34-submit-in-commit.ts`](examples/34-submit-in-commit.ts) | 用 `admit(tx, draft)` 与 `whenIdle: "reject"` 在宿主自己的 commit 内接纳 visitor 的 steer | 检查+接纳+自有写入原子；拒绝发生在任何写入前；`admit` 必须先于表写入；`requestId` 幂等；`ConversationIdle` | [34-submit-in-commit](notes/34-submit-in-commit.md) |

### 4. 基础机制

| 文件 | 演示什么 | 关键机制 | 笔记 |
|---|---|---|---|
| [`00-conversation.ts`](examples/00-conversation.ts) | 最小用法：storage + context + 一次 commit 建会话 | commit 回调的返回值就是这次提交的返回值；id 1 保留给根会话；Session 不跑任务 | [00-conversation](notes/00-conversation.md) |
| [`01-documents.ts`](examples/01-documents.ts) | 文档的范围 / 历史 / 分叉语义 | scope × history × fork 的组合矩阵；`tx.doc` 可编辑副本首次使用即创建；`snapshot` vs `snapshotAsOf(条目ID)`；`checkpointWhen` 控制增量折叠 | [01-documents](notes/01-documents.md) |
| [`02-forks.ts`](examples/02-forks.ts) | 从某个条目分叉一条新会话 | `forkConversation` 从条目分叉；`defineDoc` 的 history/fork 组合决定文档继承哪一刻；条目不复制 | [02-forks](notes/02-forks.md) |
| [`03-owned-conversations.ts`](examples/03-owned-conversations.ts) | 后台任务拥有的子会话 | 一次提交建“后台任务 + 子会话 + 登记表”；`ownership` 与 `background` 是两个维度；`ConversationRecord.owner`；`requestId` 当固定名字；`fork: initial` 不继承登记表 | [03-owned-conversations](notes/03-owned-conversations.md) |
| [`04-watches.ts`](examples/04-watches.ts) | watch 的串行投递与折叠 | 采集基线 + 唯一串行监听；回调期间落下的提交折叠成一次（多个 append 合成一个 op）；五种 `WatchEnd`；`failed` 是源可恢复失败、durable 不发 | [04-watches](notes/04-watches.md) |
| [`05-harness.ts`](examples/05-harness.ts) | Harness 的三层分离与根会话 | 存储 / 注册表（代码不落盘）/ 会话的 agent 选择三层分开；根会话 id 1 只在首次创建；`AgentDoc` 存的选择 vs `agent()` 解析的结果 | [05-harness](notes/05-harness.md) |
| [`06-configuration.ts`](examples/06-configuration.ts) | 宿主设置与会话配置 | 两层配置：`HarnessSettings` 不落盘、每次读（getter 活设置）vs 会话 `pi.agent` 按名字存；`null` 清回默认；名字活得比代码久；`AppTool` 泛型给工具挂元数据 | [06-configuration](notes/06-configuration.md) |
| [`07-harness-conversations.ts`](examples/07-harness-conversations.ts) | 会话句柄、类型化条目、创建与分叉 | 句柄按 id 比较（无状态）；`defineEntry` 给条目 `data` 定型；`createConversation` 的 agent/init 同提交；`fork` 拿“分叉条目那一刻”的 agent | [07-harness-conversations](notes/07-harness-conversations.md) |
| [`08-context.ts`](examples/08-context.ts) | 条目如何变成请求消息 | 条目→请求消息的五条推导规则：`head` 开新上下文、`edits` 替换、中断/报错不发、工具结果按调用顺序、缺结果补合成错误 | [08-context](notes/08-context.md) |
| [`09-registry-reload.ts`](examples/09-registry-reload.ts) | 注册表热重载与工具环绕 | 重载是同名原地替换（一次发布）；`wrapTool` 按名字环绕、随被环绕工具重载仍生效；`uninstall` 静默降级 | [09-registry-reload](notes/09-registry-reload.md) |
| [`10-extension-state.ts`](examples/10-extension-state.ts) | 扩展自己的文档状态 | 扩展自有状态用文档；工具 `tx.doc` 首次写即创建；段落 `input.read.snapshot` 缺省当默认；`pi.system` 只追加变化 | [10-extension-state](notes/10-extension-state.md) |
| [`11-tasks.ts`](examples/11-tasks.ts) | 任务状态机与检查点 | 任务最小状态机：`initial`/`phases`/`abort`、每个阶段用 `runtime.commit` 保存检查点；先存意图再做再存结果；七种状态一览；`waitForTask` 才开调度 | [11-tasks](notes/11-tasks.md) |

### 5. 低频：Chord 集成

需要先理解 Chord 的对象/存储设计；真有宿主需求时再看。

| 文件 | 演示什么 | 关键机制 | 笔记 |
|---|---|---|---|
| `35-durable-on-the-store.ts` | Harness 建在 Chord 宿主 store 上，与对象自己的表并存：一个提交队列、一个 id 分配器、一次导出 | `self.open` 宿主级资源；`StoreStorage.open(store, ownerName)` 按 owner 归属 | — |
| `36-durable-views.ts` | Chord 对象用 `self.follow` 跟一个 Durable view | — | — |
| `37-harness-registry.ts` | Harness 放在 Chord 对象里，扩展经 Chord registry 贡献 | — | — |
