# Harness：打开它、拿根会话、看清“存了什么”和“解析成什么”

`Harness` 是 `Session` 加上会话句柄和持久任务。这一篇把三件平时混着用的东西分开：**存储**（持久）、**注册表**（本进程的代码，不存）、**会话的 agent 选择**（存名字和选项，每次用代码解析）。

## 打开

```ts
const harness = await Harness.open(new MemoryStorage(), { models: createModels(), registry }, context);
```

| 参数 | 含义 |
|---|---|
| storage | 持久层（记忆/JSONL/SQLite/StoreStorage） |
| `models` | pi-ai 的模型目录与凭证 |
| `registry` | 本进程安装的扩展代码：**永远不落盘** |

注册表里的东西每次进程启动都要重新装——这就是 30 里“重启后工具消失”的原因。存进存储的只有**名字**。

## 根会话：id 1，只在第一次被创建

```ts
const root = await harness.root(context, {
  agent: { thinkingLevel: "low" },
  init: async (tx, rootId) => { (await tx.doc(Notes, rootId)).text = "root notes"; },
});
```

- 根会话使用**保留 id 1**（`ROOT_CONVERSATION_ID`）。
- 第一次调用会一次提交里建好：会话记录、内置文档（`pi.agent`/`pi.live`/`pi.inbox`/`pi.usage`/`pi.provider`）、`agent` 选项、`init` 写的内容。
- **之后的调用（包括重启后）直接返回它，并忽略 `agent` 和 `init`**。所以“改配置”要用 `configure()`（14/26），不是再调 `root()`。

## “存的选择” vs “解析的结果”

```ts
stored agent: { thinkingLevel: 'low' }
resolved:     low [ 'files' ] [ 'read' ]
```

- `AgentDoc` 快照只有 `thinkingLevel: 'low'`——**没写的字段表示“跟随宿主默认”**，不是空数组。
- `root.agent(ctx)` 把存储的选择 + 注册表的代码合成出来：扩展是 `files`（宿主默认选中的），工具是 `read`。

所以排查“为什么模型没有某个工具”要分两步：先看 `AgentDoc`（选择对不对），再看注册表里装没装（代码在不在）。09/30 讲的就是这两步各自的失败方式。

## init 在创建提交里

```ts
init: async (tx, rootId) => { … }
```

和 `createConversation` 的 `init` 一样（28 用过）：会话存在与初始数据写入是原子的，不会有“会话建好了但初始化没跑”的中间态。

## 关闭

`await harness.close(context)`：等运行中的代码返回、刷存储、结束 watch。之后再用就抛错。

## 类型与语法

- `Harness.open(storage, options, context)` 是静态工厂——要读存储，所以是 `await`。
- `AgentDoc` 是导出的会话文档 token，可以 `snapshot` 读原始选择。
- `agent.thinkingLevel` / `agent.extensions` / `agent.tools` 是**解析后**的值：扩展是对象数组（含名字），工具是最终给模型的列表。
- `init(tx, conversationId)` 与创建同提交；`tx.doc` 在这里可写。
- `defineDoc` 的 `history: "rewindable"` + `fork: "asOf"`：这篇顺带演示“会话级文档在 fork 时取那一刻的值”。
