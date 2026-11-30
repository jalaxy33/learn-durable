// node examples/17-print.ts "What is in this directory?"
import { BACKGROUND_CONTEXT } from "@earendil-works/chord/context";
import type { AssistantMessage } from "@earendil-works/pi-ai";
import { createModels } from "@earendil-works/pi-ai/models";
import {
  fauxAssistantMessage,
  fauxProvider,
  fauxText,
  fauxToolCall,
} from "@earendil-works/pi-ai/providers/faux";
import { NodeExecutionEnv } from "@earendil-works/pi-durable/env/node";
import {
  AssistantEntry,
  createRegistry,
  defineExtension,
  Harness,
  MemoryStorage,
  section,
} from "@earendil-works/pi-durable";
import { createBashTool, createReadTool } from "@earendil-works/pi-durable/tools";
import { deepseekProvider } from "@earendil-works/pi-ai/providers/deepseek";

const context = BACKGROUND_CONTEXT;
const prompt = process.argv[2] ?? "What is in this directory?";

const models = createModels();
let model = { provider: "deepseek", modelId: "deepseek-flash" };
if (process.env.DEEPSEEK_API_KEY !== undefined) {
  models.setProvider(deepseekProvider());
} else {
  const faux = fauxProvider();
  models.setProvider(faux.provider);
  model = { provider: "faux", modelId: "faux-1" };
  faux.setResponses([
    fauxAssistantMessage([fauxToolCall("bash", { command: "ls" }, { id: "call-1" })], {
      stopReason: "toolUse",
    }),
    fauxAssistantMessage([
      fauxText("This directory holds the durable package sources, tests, and docs."),
    ]),
  ]);
}

const registry = createRegistry();
registry.install(
  defineExtension({
    name: "coding",
    tools: [createReadTool(), createBashTool()],
    sections: [
      section("preamble", () => "You are a concise coding assistant.", { tag: false }),
    ],
  }),
);
const env = new NodeExecutionEnv({ cwd: process.cwd() });
const harness = await Harness.open(
  new MemoryStorage(),
  { models, registry, env: () => env },
  context,
);
const root = await harness.root(context, { agent: { model } });

// 在这里传入命令行输入的 prompt
const submission = await root.submit({ type: "input", content: prompt }, context);
const settled = await submission.wait(context);
if (settled.status === "done" && settled.type === "input") {
  const entry = await root.commit(
    (tx) => tx.entry(AssistantEntry, settled.answer),
    context,
  );
  const answer = entry?.model?.[0] as AssistantMessage;
  console.log(
    answer.content
      .flatMap((content) => (content.type === "text" ? [content.text] : []))
      .join(""),
  );
} else {
  console.error(
    `unanswered: ${settled.status === "unanswered" ? settled.reason : settled.status}`,
  );
  process.exitCode = 1;
}
await harness.close(context);
