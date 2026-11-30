# print 模式：跑一次、打印答案、退出

`pi -p` 那种“一次性问答”的最小宿主：提交一条输入，**等它自己结算**，打印答案，退出。关键在于它等的是**自己的 submission**，不是全局空闲。

## 全部逻辑

```ts
const submission = await root.submit({ type: "input", content: prompt }, context);
const settled = await submission.wait(context);
if (settled.status === "done" && settled.type === "input") {
  const entry = await root.commit((tx) => tx.entry(AssistantEntry, settled.answer), context);
  const answer = entry?.model?.[0] as AssistantMessage;
  console.log(answer.content.flatMap((c) => (c.type === "text" ? [c.text] : [])).join(""));
} else {
  console.error(`unanswered: ${settled.status === "unanswered" ? settled.reason : settled.status}`);
  process.exitCode = 1;
}
await harness.close(context);
```

实测（faux 路径）：

```
This directory holds the durable package sources, tests, and docs.
```

## “自己的 submission” vs “全局空闲”

| 等什么 | 什么时候返回 | 适合 |
|---|---|---|
| `submission.wait(ctx)` | **这条输入被回答**就返回 | CLI/一次性请求 |
| `harness.waitForIdle(ctx)` | 整个会话静默（含 afterRun、后台任务、排队输入） | 测试、批处理、要完整结果的脚本 |

差别很实际：如果那个 agent 配了 `afterRun`（32 的跑测试），print 模式会在**测试还没跑完**时就打印答案并退出——这通常正是 CLI 想要的（“回答完就返回”），但如果测试失败会触发修复 run，那部分就被丢掉了。

需要“等全部收尾”就把 `wait` 换成 `waitForIdle`，代价是进程活得更久。

## 取答案：还是按条目 id

```ts
settled.answer                 // EntryId
root.commit((tx) => tx.entry(AssistantEntry, settled.answer))
```

`answer` 是**条目 id**，不是文本（13 起的惯例）。用 `AssistantEntry` token 读回来可以拿到带 `usage`、`stopReason` 的完整消息——想打印 token 成本就顺手能取。

## 退出码

```ts
process.exitCode = 1;
```

`unanswered` 的几种原因（`model_error`、`turn_limit`、`aborted`…）都走这个分支，写进 stderr、置 1。CLI 里区分“答了”和“没答成”很重要——不要静默退出 0。

## 典型宿主结构

```
解析参数 → 选 provider（有 key 用真模型，否则 faux）→ 装扩展/环境
→ Harness.open → root(...) → submit → wait → 读答案 → print → close
```

真正上线时把 `MemoryStorage` 换成 JSONL/SQLite，就能“同一个会话继续问”（下次启动 `root(context)` 拿回同一个根会话，历史还在）。

## 与相邻示例的差别

| 示例 | 差别 |
|---|---|
| 13-chat | 打 transcript，不打印最终答案文本 |
| 15-real-model | 流式打印过程；这个只打印结果 |
| 18-json | 输出协议帧，给客户端消费 |
| 31-transcript | 客户端分页/缺口，给 UI |

## 类型与语法

- `process.argv[2]`：第一个位置参数；`?? "…"` 给默认值。
- `settled.status === "done" && settled.type === "input"` 收窄后才可读 `answer`。
- `entry?.model?.[0] as AssistantMessage`：条目里的模型消息，取具体形状要断言。
- `flatMap` 拼文本块（跳过 `toolCall`/`thinking`）。
- `process.exitCode = 1`：不立即退出，让 `finally`/`close` 正常跑完。
