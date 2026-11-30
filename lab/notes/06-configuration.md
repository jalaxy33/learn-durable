# 配置：宿主级设置与会话级选择

durable 的配置分两层，混着用最容易出错：

| 层 | 类型 | 存吗 | 怎么改 |
|---|---|---|---|
| 宿主级运行策略 | `HarnessSettings` | **不存**，每次使用重新读 | 改宿主对象/文件 |
| 会话级 agent 选择 | `AgentState`（`pi.agent` 文档） | 存，按会话 | `configure()` |

## 宿主级：不落盘，每次读

```ts
let timeoutMs = 60_000;
const settings: HarnessSettings = {
  get stream() { return { timeoutMs }; },
  retry: { maxRetries: 5 },
  toolExecution: "sequential",
};
```

- 字段在**每次使用时**读取，所以 getter 能让值“活”起来（`timeoutMs = 120_000` 立刻生效，不需要任何提交）。
- 它影响所有会话：重试策略、并发/串行、流式超时、压缩默认值等。
- 进程重启后要重新给——因为它从来没被存过。

## 会话级：存储的选择，按名字

```
default tools: [ 'read', 'write', 'grep' ]
stored: { model: { provider: 'anthropic', modelId: 'claude-sonnet-4-5' },
          thinkingLevel: 'high',
          tools: [ 'write', 'read' ] }
resolved: model=anthropic/claude-sonnet-4-5 thinking=high tools=[ 'write', 'read' ]
```

三条规则：

1. **没有选择的会话跟随宿主**：装的扩展全选中、工具全给（`read, write, grep`）。
2. **`configure()` 存的是名字**：`tools: [write, read]` 落盘成 `['write','read']`，顺序也保留（工具顺序会影响提示词）。
3. **`null` 表示清回宿主默认**：`tools: null` 让工具回到“全部”；`extensions: null` 回到默认选择。

传对象、存名字的好处：写错名字不可能（编译期就报），运行时再按名字解析。

## 存的名字活得比代码久

```
without search:     [ 'read', 'write' ]
files uninstalled:  [ 'grep' ]          ← "files" 还在会话的选择里，但代码没了
files reinstalled:  [ 'read', 'write', 'grep' ]
```

`configure({ extensions: [Files, Search] })` 把两个名字写进会话；`registry.uninstall(Files)` 只影响本进程的代码。于是会话仍然“选中 files”，但解析为空——工具静默消失（30 的同一个坑）。装回来立刻恢复，不需要动会话。

这就是“配置存在存储里、代码存在进程里”的直接后果：**升级/部署时扩展名是契约**。

## 给工具挂应用自己的元数据

```ts
type AppTool = ToolRegistration & { readonly snippet?: string };
const registry = createRegistry<AppTool>();
…
section("tool_snippets", (input) => input.agent.tools.map((tool) => tool.snippet).join("\n"))
```

`createRegistry<AppTool>()` / `defineExtension<AppTool>` 让整个管道认识你的工具子类型，于是段落里 `input.agent.tools` 带 `snippet`。这是“给工具加注释、加分类、加提示片段”的标准做法——不用改框架类型。

## 实测里值得注意的两点

- `model` 存的是 `{ provider, modelId }`，`agent.model` 解析出来是**模型对象**（带 api/baseUrl/cost 等）。
- 设置 `tools: [write, read]` 后 `agent.tools` 的顺序就是 `write, read`，不是字母序——**顺序可控**，这对提示词缓存和 `codemode` 的声明顺序有意义。

## 类型与语法

- `HarnessSettings` 是部分可选对象；只写关心的字段，其余取默认。
- `get stream() { … }`：对象字面量里的 getter，每次读取都重新求值。
- `configure(change, ctx)` 的 `change` 与 `root()` 的 `agent` 参数同形。
- `AgentDoc` 是导出的会话文档 token，用来读原始选择。
- `defineExtension<AppTool>` / `createRegistry<AppTool>()`：泛型把工具子类型贯穿到 registry、agent、section 的 `input.agent.tools`。
