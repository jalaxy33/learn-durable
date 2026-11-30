# tasks：一个状态机，检查点保存每一步

任务（task）是“有名字、有版本、有阶段、有结局”的可恢复状态机。它比工具调用更底层：工具调用本身就是一种任务（`pi.tool`），generation 也是（`pi.generation`）。

## 定义

```ts
const Payment = defineTask<{ amount: number }, PaymentState, { receipt: number }>({
  name: "example.payment",
  version: 1,
  initial: () => ({ phase: "prepare" }),
  phases: {
    prepare: async (task, runtime, ctx) => {
      await runtime.commit(() => ({ status: "running", checkpoint: { phase: "charge", key: `payment-${task.id}` } }), ctx);
    },
    charge: async (task, runtime, ctx) => {
      const key = task.state.checkpoint.key;
      if (!payments.has(key)) payments.set(key, task.input.amount * 100);
      const receipt = payments.get(key)!;
      await runtime.commit(() => ({ status: "terminal", outcome: { status: "completed", result: { receipt } } }), ctx);
    },
  },
  abort: async (_task, runtime, ctx) => {
    await runtime.commit(() => ({ status: "terminal", outcome: { status: "aborted" } }), ctx);
  },
});
```

- **每个阶段必须通过 `runtime.commit()` 保存进度**：要么返回下一个检查点（`status: "running"` + `checkpoint`），要么返回结局（`status: "terminal"` + `outcome`），还可以是等待/睡眠（`waiting` / `sleeping`，见 12/23）。
- 提交在**同一次 commit** 里保存“新检查点 + 该回调写下的其它东西”。
- `abort` 在 `abortTask()` 之后**代替阶段执行**，必须自己给出结局。

## 标准三段式：先存意图，再做，再存结果

```
prepare 阶段：把 `key` 存进检查点（意图）
charge 阶段：如果 key 没见过就扣款（做），然后保存结局（结果）
```

崩在“做”和“存结果”之间，`charge` 会重跑一次——所以这一步必须**可重复**。示例的假支付服务用 `key` 去重（同一个 key 只记一次），所以重跑不会扣两次。

这就是为什么“副作用”和“检查点”的顺序是硬规则：先存意图，重跑才知道自己做过什么。

## 状态一览

`inspect()` / 任务记录里的 `state.status`：

| 状态 | 含义 |
|---|---|
| `pending` | 可以跑（重启后所有原本 `running` 的也变成这个） |
| `running` | 正在跑 |
| `waiting` | 等别的任务（带 `on` 列表与 `policy`） |
| `sleeping` | 睡到时间或等信号（带 `until` / `signals`） |
| `completing` | 结局已定，但名下还有活没干完 |
| `blocked` | 没有能跑它的定义（`missing_task` / `task_too_old` / `migration_failed`） |
| `terminal` | 结束：`completed` / `failed` / `aborted` / `orphaned` |

## 什么时候才会跑

```ts
const paymentId = await root.commit((tx) => tx.createTask(Payment, { amount: 5 }, { ownership: { kind: "conversation" } }), context);
const paid = await harness.waitForTask(paymentId, context);
```

- 建任务只是写一条记录；**不 `resume()` 就不会跑**。
- `waitForTask()` 这类“要结果”的调用会顺手开启调度。
- 任务代码来自注册表扩展；进程里没装定义，任务就是 `blocked: missing_task`（09/30 的坑）。

## 实测

```
payment outcome: { status: 'completed', result: { receipt: 500 } }
payments (idempotent): [ [ 'payment-7', 500 ] ]
```

`payment-7` 里的 7 是任务 id，**跨重跑稳定**——所以它可以直接当幂等键。`amount: 5` 换算成 500 分，`payments` 里只有一条，说明重跑（如果有）没有重复扣款。

## 和前面示例的关系

| 示例 | 展示了任务的哪面 |
|---|---|
| 11（本篇） | 最小状态机：`initial` / `phases` / `abort` / `waitForTask` |
| 12-recovery | 关闭重开继续、`memo` 幂等、`sleepUntil` |
| 23-child-tasks | 父任务等子任务、`failFast`、abort 级联、任务图 |
| 16 | 工具调用就是 `pi.tool` 任务 |
| 05/06 | 任务定义从注册表来，选择存在会话里 |

## 类型与语法

- `defineTask<I, S, R>`：输入、状态联合（每个分支带 `phase` 字面量）、结果类型。
- `phases` 表必须穷尽 `S["phase"]` 的所有取值。
- `task.state.checkpoint` 被收窄成当前阶段的分支，所以 `charge` 里才能读 `.key`。
- `runtime.commit` 的回调返回 `NextTaskState` 或 `undefined`（不改）；`status: "terminal"` 时 `outcome` 必填。
- `waitForTask` 的返回值是 `SettledTask<R>`，`state.outcome` 已收窄成 `terminal`。
