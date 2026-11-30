# 会话句柄、带类型的条目、创建与分叉

这一篇把“会话”这一层的四个 API 放一起：句柄、`defineEntry`、`createConversation`、`fork`。

## 句柄是无状态的

```ts
const retry = await root.fork(hello.id, { ownership: { kind: "ownerless" } }, context);
(await harness.conversation(retry.id, context))?.id === retry.id;   // true
```

- `Conversation` 句柄不带自己的状态，**用 `id` 比较**，不要用对象引用。
- `harness.conversation(id, ctx)` 按 id 取回；不存在返回 `undefined`。
- 句柄的方法（`commit`/`submit`/`entries`/`watch`…）都绑定到那一个会话。

## 带类型的条目：`defineEntry`

```ts
const Message = defineEntry<{ from: string }>("message");
const hello = await root.commit(
  (tx) => tx.appendEntry(Message, root.id, {
    data: { from: "example" },
    model: [{ role: "user", content: "hello", timestamp: 1 }],
  }),
  context,
);
console.log(Message.is(hello), hello.data.from);   // true example
```

- `defineEntry<T>(kind)` 定义一个自己的条目种类，`T` 是 `data` 的形状。
- `tx.appendEntry(token, conversationId, draft)`：`token` 决定 `kind`，并且把 `draft.data` 的类型钉成 `T`。
- `Message.is(entry)` 是类型守卫：判 `kind` 并收窄 `data`，等同于 `entry.kind === "message"` 加类型断言，但不用手写。

`model` 是这条条目**贡献给模型上下文**的消息（08 讲的推导输入）；`data` 只给应用看。

## 创建：agent 和 init 在同一个提交

```ts
const helper = await harness.createConversation(
  { ownership: { kind: "ownerless" }, agent: { thinkingLevel: "minimal" } },
  context,
);
```

- `agent` 是**会话级选择**（06 那层），落盘为名字/选项。
- `init(tx, id)` 在同一次提交里跑（28 用来写沙箱路径，03 用来建登记表）。
- `ownership` 必填：`ownerless` 或 `{ kind: "task", taskId }`。

## 分叉：从某条条目接着走

```ts
const retry = await root.fork(hello.id, { ownership: { kind: "ownerless" } }, context);

helper thinking: minimal
fork thinking:   high
```

- 分叉的 transcript 是父会话**到那条条目为止**的可见条目（02 讲的数据结构）。
- 分叉的 **agent 是父会话在分叉条目那一刻的选择**：`root` 在追加 `hello` 之前 `configure({ thinkingLevel: "high" })`，所以 fork 拿到 `high`；而 `helper` 是独立创建的，用自己指定的 `minimal`。
- 想“从更早的状态重来”，就把分叉点往前挪；agent 也跟着回到那时。

## 这四个 API 的分工

| API | 用途 |
|---|---|
| `defineEntry` | 应用自己的条目种类（带 `data` 类型） |
| `createConversation` | 从零开一个新会话（独立配置 + `init`） |
| `conversation.fork(at)` | 从某个条目分叉（复用历史 + 那时的配置） |
| `harness.conversation(id)` | 按 id 取回句柄（跨进程/重启后） |

## 类型与语法

- `defineEntry<T extends JsonValue>(kind)` 返回的 token 同时是运行时值（带 `kind`）和类型载体（带 `T`）。
- `appendEntry(token, id, draft)` 里 `draft` 是 `{ data: T, model?, head?, edits?, kind? }`——`data` 由 token 定型。
- `fork(at, options, ctx)` 的 `options` 和 `createConversation` 同形（`ownership` 必填，`agent`/`init` 可选）。
- 句柄比较用 `id`；`===` 比较对象在跨进程/重开后必然为假。
