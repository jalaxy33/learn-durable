# watches：一个串行监听器，和“折叠”

watch 是最底层的观察原语。会话视图、任务图、文档都建在它上面（18/31/21 用的是包装后的版本）。它只承诺三件事：**给一份基线、串行投递、中间的变化折叠**。

## 三个动作

```ts
const watch = await session.watchDoc(Notes, chat.id, context);  // ① 采集：拿到基线
watch.value;                                                    //    此刻的值（同步可读）
watch.start(async (call, ctx) => { … });                        // ② 装唯一监听器，串行
await watch.stop();                                             // ③ 停止，返回 WatchEnd
```

- `watchDoc` 不创建文档：不存在时返回 `undefined`。
- `start` 只能装一次；之后回调串行执行，**永不重叠**。
- `stop()` 幂等；会话关闭会让剩余 watch 以 `ended` 结束。

## 折叠是核心

实测：**四次提交，两次回调**。

```
watch baseline: { text: 'first' }
watch update: { text: 'observed' } [["s",["text"],"observed"]]
watch update: { text: 'observed asynchronously, folded!' } [["a",["text"]," asynchronously, folded!"]]
listener calls: 2
```

第一次回调故意卡住（模拟慢消费者），期间落了三次 `+=` 提交。它们**折叠成一次回调**，而且三个字符串追加合并成**一个** `["a", …]` 操作，不是三个。

规则：

- 回调运行期间落下的提交，在下一次回调里一起交付：**最新的值 + 从“上次交付的值”到它的操作**。
- 积压超过 10,000 个操作时，改成一个根替换 `[["r", value]]`（整份新值），避免无限增长。
- 所以“慢回调”不会丢数据，只是会看到更大的跳跃——UI 想逐帧动画就得自己兼容“一次来一大步”。

## ops 词汇表

| op | 含义 |
|---|---|
| `["s", path, value]` | 在某路径设值 |
| `["d", path]` | 删除 |
| `["a", path, text]` | 字符串追加（折叠时合并） |
| `["t", path, length]` | 字符串截断 |
| `["p", path, index, deleteCount, items]` | 数组 splice |
| `["m", path, permutation]` | 数组重排 |
| `["r", value]` | 整个值替换（也是积压兜底） |

## 回调的形状

```ts
notesWatch.start(async (call, _deliveryContext) => {
  if (call.kind !== "value") return;
  const { value, ops } = call;
});
```

- `call.kind === "value"`：正常的一帧（`value` + `ops` + `retired`）。
- `call.kind === "failed"`：某个源**可恢复**的失败。**durable 从不发这个**——它的失败是终态的，watch 直接以 `failed` 结束。检查留着是为了类型完整。
- `retired: true`：文档被退休（地址还在，值保留但不再变）。

## 结束原因

`stop()` / 会话结束 返回的 `WatchEnd.kind`：

| kind | 什么时候 |
|---|---|
| `stopped` | 你调了 `stop()` |
| `aborted` | 采集时的 context 被取消 |
| `ended` | 源关闭（会话关闭、任务结束） |
| `listener_error` | 回调抛错/拒绝（watch 会被自动摘掉） |
| `failed` | 源终态失败，带 `error` |

`listener_error` 这一条提醒：**回调里别抛错**，否则这个监听就没了。

## 谁在用 watch

| 用法 | 底层 |
|---|---|
| `conversation.watch(ctx, window)` | 会话视图的 watch（18/31） |
| `harness.watchTaskGraph(ctx)` | 任务图（23） |
| `harness.watchDoc(LiveDoc, id, ctx)` | 文档（15/19） |
| `observeConversation` / `observeTaskGraph` / `observeDoc` | 同步观察者，给适配器用（Chord 的 source 就建在它上面） |

## 类型与语法

- `Promise.withResolvers<T>()`：一次拿到 `{ promise, resolve, reject }`，示例用它做“第一次回调卡住 / 之后放行”的开关。
- `watch.value` 是同步属性，`start` 之前就能读。
- `watchDoc` 返回 `DocumentWatch<T> | undefined`（不存在时 undefined）。
- 回调签名 `(call, deliveryContext)`：第二个参数是这次投递的上下文（取消信号、telemetry），不是采集时的那个。
- `await session.close(ctx)` 会让仍开着的 watch 以 `ended` 结束。
