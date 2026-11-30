# 被拥有的会话：一次提交建好“任务 + 子会话 + 登记表”

典型的多 agent 应用长这样：一个后台任务监督一个辅助会话，主会话用文档记录“哪个名字对应哪个会话”。这三样东西必须在**同一次提交**里建好——否则崩溃后会留下半套。

## 一次提交三件事

```ts
const setup = await session.commit(async (tx) => {
  const supervisorId = await tx.createTask(Supervisor, null, {
    ownership: { kind: "conversation" },
    conversationId: main.id,
    background: true,
  });
  const child = await tx.createConversation({ ownership: { kind: "task", taskId: supervisorId } });
  (await tx.doc(AgentRegistry, main.id)).agents.researcher = {
    conversationId: child.id,
    requestId: `researcher:first-message:${supervisorId}`,
  };
  return { supervisorId, child };
}, context);
```

- 任务和子会话在同一个提交里创建是**允许的**：`supervisorId` 直接拿来当 owner。
- 三样要么全在一起，要么全不存在。崩溃恢复时不会出现“有会话但没登记，或有登记但没会话”。

## `background: true` 是一条边界

```ts
ownership: { kind: "conversation" },  // 顶层任务：属于 main 会话
background: true,                     // 但是“边角工作”
```

两个维度要分开：

| 维度 | 值 | 含义 |
|---|---|---|
| `ownership` | `conversation` / `task` | 谁是父（决定取消级联与任务图） |
| `background` | `true` | 主会话的 `waitForIdle()` 和 Esc 越不过它；只有 `abort({ background: true })` 能 |

所以后台任务能在主对话空闲时继续跑，而主对话的“停下”不会把它带走——22 的常驻 subagent 用的就是这套。

## 子会话自己记着归属

```
child conversation: { id: 4, owner: { conversationId: 2, taskId: 3 } }
```

`ConversationRecord.owner` 同时给出父会话和拥有它的任务。按 `ownerTaskId` 查会话就是 21/22 的幂等手段：重跑时先 `scanConversations({ ownerTaskId })`，有就复用。

## 登记表里的 `requestId`

```ts
requestId: `researcher:first-message:${supervisorId}`
```

“子会话的第一条消息”用一个**固定名字**登记下来。之后发消息时带上它：

- 崩溃重试 → 返回原来那条 submission，不会给子 agent 发两遍；
- 因为 requestId 里含 task id，同一个监督任务重建也不会撞上旧名字。

这比“发之前先查有没有发过”可靠：检查和发送是同一次提交里的一个原子动作。

## `fork: "initial"` 的用意

```ts
const AgentRegistry = defineDoc({ scope: "conversation", history: "latest", fork: "initial", … });
```

登记表不继承。分叉主会话时，新会话得到**空**的 agents 表，而不是父会话那串指向别人子会话的 id——那些子会话属于父会话的任务，拿过来只会指向无关的东西。

## 注意：Session 不跑任务

这个示例是 `createSession(...)`，只**创建**任务记录，从不执行它（`Supervisor` 的 phase 是空的）。真正跑任务需要 `Harness` + `resume()`/`waitForTask()`——11/12/23 讲的就是那部分。

## 类型与语法

- `createTask(task, input, { ownership, conversationId?, background? })`：`conversationId` 指定任务挂在哪个会话（省略则用提交默认的）。
- `createConversation({ ownership: { kind: "task", taskId } })`：任务拥有的会话，agent 从 owner 会话复制（05 讲的三层里“选择”这一层）。
- `ConversationRecord.owner` 是 `{ conversationId, taskId }`，不是单个 id。
- `defineTask` 必须有 `abort`；本示例的两个处理器都是空的。
