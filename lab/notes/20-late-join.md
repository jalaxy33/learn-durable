# late join：中途接入的客户端看到什么

一个客户端在 run 进行到一半时接进来。它不会收到重放的历史，而是：**先拿到当前快照，然后只收之后的变化**。这条规则决定 UI 怎么实现“打开就能看到正在跑的东西”。

## 接入那一刻已经有东西

```ts
const submission = await root.submit({ type: "input", content: "Count to ten, then tell me." }, context);
await pause(500);                       // 等工具跑到一半

const view = await root.watch(context); // 此刻接入
const live = view.value.docs["pi.live"] as LiveState;
```

实测接入时的状态：

```
view entries:  [ 'pi.user', 'pi.system', 'pi.assistant' ]
view tool slot: running "1\n2\n3\n4\n5\n"
```

- `entries` 是**窗口**（03.3 节讲过的规则）：到此刻已提交的条目——用户输入、系统提示词、带工具调用的 assistant 消息。
- `pi.live.tools[0]` 是**正在跑的调用**：`status: "running"`，`output` 已经有前五行。
- 工具结果还没有**条目**（要等它结束才提交），所以“过程”只能从 `pi.live` 读。

## 之后只有增量

```
view output now: "1\n…\n6\n"        ← 工具输出按节流窗口增长
…
view output now: "1\n…\n10\n"
view answer now: "Counted to t"     ← 答案的流式部分
view answer now: "Counted to ten, and this ans"
view answer now: "Counted to ten, and this answer streams slow"
view entries: [ 'pi.user', 'pi.system', 'pi.assistant', 'pi.tool-result', 'pi.assistant' ]
```

三种数据源、三种节奏：

| 看什么 | 从哪读 | 节奏 |
|---|---|---|
| 工具输出 | `pi.live.tools[i].output` | 节流提交（默认约 100ms，可 `settings.progress` 调） |
| 流式答案 | `pi.live.generation.message` | 同上（`partialIntervalMs`） |
| 已完成的条目 | `view.entries` | 每个提交一次 |

`state.run === undefined` 就是“这一轮结束了”——此时 `entries` 里才出现 `pi.tool-result` 和最终的 `pi.assistant`。

## 为什么是“快照 + 增量”而不是重放

- 客户端不需要重放历史就能画出当前状态：`value` 就是完整快照（窗口 + 文档）。
- 之后每帧只带变化（ops 被折叠过，04 讲过）。
- 断线重连的正确做法在 31：用 `transcript.resume` 接着要“错过的部分”，错太多就留一个 gap。

## `api.output` 是工具的“过程”

```ts
execute: async (_args, api) => {
  for (let n = 1; n <= 10; n++) { api.output(`${n}\n`); await pause(100); }
  return {};
}
```

- 追加的是**给模型的最终输出**（结果里省略 `output` 时，累积的过程就是结果）。
- 有界：超过限制会截断（默认 50KB / 2000 行），截断信息进诊断。
- 想“只给 UI 看、不进结果”，用 `api.details(...)`。

## 客户端实现的要点

1. **先读快照再 start**：`view.value` 在 `start()` 之前就能读，别等到第一帧才开始画。
2. **去重**：`pi.live` 里的是累积值（`partial`、`output`），要自己记“已经显示到哪”——示例用 `shown` 变量；15 的 `printText` 用的是前缀比较。
3. **结束判断**：`state.run === undefined` 表示这轮结束，可以停止“正在输入”指示器。
4. **别把 `pi.live` 当历史**：它只保留当前值；历史在 `entries`/`transcript`。

## 类型与语法

- `view.value.docs["pi.live"] as LiveState`：视图里的文档是 JSON，读的时候断言。
- `live.generation?.message?.content.find((b) => b.type === "text")?.text`：部分答案的形状。
- `fauxProvider({ tokensPerSecond: 40, tokenSize: { min: 1, max: 1 } })`：控制流式粒度，用来演示“逐词到达”。
- `await pause(0)`：让出一次事件循环，把最后几帧刷出来再 `stop()`。
