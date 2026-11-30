# conversation：Session 的最小用法

`Session` 是数据层：会话、条目、任务、文档都在它上面。这一篇只做一件事——建一个会话，看清楚“所有写入都在提交里”。

## 四行代码

```ts
const session = createSession(new MemoryStorage());          // ① 存储
const context = BACKGROUND_CONTEXT;                          // ② 上下文
const standalone = await session.commit(                     // ③ 一次提交
  (tx) => tx.createConversation({ ownership: { kind: "ownerless" } }),
  context,
);
await session.close(context);                                // ④ 收尾
```

实测：

```
standalone conversation: { id: 2 }
```

## 三个要点

**① `Session` vs `Harness`**

| | `Session` | `Harness`（= Session + 更多） |
|---|---|---|
| 会话、条目、任务、文档 | ✅ | ✅ |
| 调度器（真的跑任务） | ❌ | ✅ |
| 模型、工具、生成 | ❌ | ✅ |
| 用途 | 数据层、回放、只读查看、测试 | 应用运行时 |

`Harness implements Session`，所以 `createSession` 的 API 在 Harness 上同样存在。

**② 所有写入都在 `session.commit()` 里**

```ts
commit((tx) => tx.createConversation({ … }), context);
```

- 回调拿到 `tx`，它写的一切在回调返回时一起落盘；回调抛错就全部丢弃。
- 回调**返回值**就是这个 commit 的返回值——所以能直接拿到新建的会话记录。
- 提交里只能通过 `tx` 读写（`snapshot()` 之类的会话级读取在回调里会排队死等）。

**③ 会话 id 1 是保留的**

新会话拿到 `id: 2`，因为根会话固定占用 `ROOT_CONVERSATION_ID = 1`（即使你还没调 `root()`）。所以看到 id 2、3、4 别奇怪，1 是给根的。

`ownership: { kind: "ownerless" }` 表示没有任务拥有它（03/21 讲了另一种）。

## 这一篇在整组里的位置

| 示例 | 关注 Session 的哪一面 |
|---|---|
| 00（本篇） | 最小：建会话、提交、关闭 |
| 01 | 文档 |
| 02 | 分叉 |
| 04 | watch |
| 07 | 会话句柄、`defineEntry`、`createConversation`/`fork` |
| 11 | 任务 |
| 12 | 恢复 |

## 类型与语法

- `createSession(storage)` 同步返回 Session（不像 `Harness.open` 要 await 读存储）。
- `commit(change, context)` 的 `change` 是 `(tx) => T | Promise<T>`，`context` 必传。
- `createConversation({ ownership })` 返回 `ConversationRecord`（含 `id`、`owner`、`parent`、创建时间等）。
- `close(context)` 等运行中的代码返回、刷存储。
