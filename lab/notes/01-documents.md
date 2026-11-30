# documents：范围、历史、分叉语义

文档是“某个对象拥有的命名 JSON 值”，在提交里读写。三个选择决定它的行为：**挂在哪一层**、**要不要历史**、**分叉时给什么**。

## 读写

```ts
const firstEntry = await session.commit(async (tx) => {
  const entry = await tx.appendEntry(chat.id, { kind: "note", data: "hello" });
  (await tx.doc(Notes, chat.id)).text = "after hello";   // 可编辑副本，提交结束才落盘
  return entry;
}, context);
```

- `tx.doc(token, …)` 返回**可编辑副本**，首次使用即创建；对它的赋值在提交完成时保存。
- 同一次提交里“追加条目 + 改文档”是原子的——这正是“文档和 transcript 一起前进”的意义。

读有两个入口：

```ts
session.snapshot(Notes, chat.id, ctx);                      // 最新值
session.snapshotAsOf(Notes, chat.id, firstEntry.id, ctx);   // 那条条目那次提交时的值
```

实测：

```
latest notes: { text: 'after goodbye' }
notes at first entry: { text: 'after hello' }
notes at second entry: { text: 'after goodbye' }
```

`snapshotAsOf` 要 `history: "rewindable"` 才有意义——它按“某次提交保存的值”回看，不是按时间戳猜。

## 三个选择

| `scope` | `history` | `fork` | 用途 |
|---|---|---|---|
| `session` | 只有 latest | — | 整个会话共用一份（应用级状态） |
| `conversation` | `latest` | `current` / `initial` | 每会话一份，不需要回看（配置、进度） |
| `conversation` | `rewindable` | `asOf` / `current` / `initial` | 每会话一份且可按条目回看（笔记、计划） |
| `task` | 只有 latest | — | 挂在任务上，任务结束即退休 |

两条硬约束：

- **`fork: "asOf"` 只和 `rewindable` 搭配**：要看“分叉点那一刻的值”，必须先有历史。写错组合编译期就报。
- `session` / `task` 文档没有 `history`/`fork` 字段，它们永远是“当前值”。

内置文档的选择可以对照记：

| 文档 | scope | history | fork |
|---|---|---|---|
| `pi.agent` | conversation | latest | current（配置继承当前） |
| `pi.live` | conversation | latest | initial（进度不继承） |
| `pi.inbox` / `pi.usage` | conversation | latest | initial |
| 22 的 `app.subagents` / 28 的 `app.sandbox` | conversation | latest | initial |
| 10 的 todos / 26 的 plan / 本示例 | conversation | rewindable | asOf |

记忆法：**“随对话演进的业务状态”用 rewindable + asOf；“某个开关/进度”用 latest + initial/current。**

## `checkpointWhen`

```ts
checkpointWhen: () => false,
```

文档的历史是“初始值 + 一串增量”。`checkpointWhen` 决定什么时候把增量折叠成一个新基点：

- `() => false`：永不折叠。每次读都要从初始值重放增量——小文档、写不频繁时没问题。
- `({ deltasSinceBase }) => deltasSinceBase > 100`：攒够就折叠，控制重放开销与存储大小。

写得多、读得频繁的文档（比如每个 token 都在变的进度）应该折叠；`pi.live` 这类由框架管的不需要你操心。

## 什么时候该用文档而不是条目

| 想存 | 用 |
|---|---|
| 发生过什么（不可变历史） | 条目（`appendEntry`） |
| 当前是什么（可覆盖） | 文档 |
| 要能被模型看到 | 两者都行：条目进模型上下文，文档要靠段落渲染（10） |
| 要跨会话共享 | `scope: "session"` 的文档 |

## 类型与语法

- `defineDoc<T>` 的 `T` 必须是 JSON 对象（根是 object）。
- `tx.doc` 是异步的（要读当前值），拿到副本后直接改字段。
- `snapshot` / `snapshotAsOf` 返回 `T | undefined`（文档从未创建时 undefined）。
- `snapshotAsOf` 的第三个参数是**条目 ID**，不是时间。
- `initial()` 每次新建文档时调用一次；不要在里面做副作用。
