# 上下文意图识别与操作推荐模块设计

## 1. 模块定位

这个系统的产物是一个可以被桌面助手、浏览器插件、Coding Agent 或后台服务调用的 **Agent 模块**。

它内部会调用 Gemini 做语义判断，但对外呈现为一个稳定的 TypeScript SDK：

```ts
const result = await recommender.recommendActions(context);
```

模块职责：

- 读取用户当前上下文；
- 判断当前场景和可能意图；
- 推荐最多 3 个合适的操作；
- 在上下文不足时返回 fallback，不强行推荐；
- 输出可解释证据；
- 支持离线测评。

模块不负责：

- 真正执行总结、翻译、回复、写代码等动作；
- 长期记忆或用户画像；
- 直接控制浏览器或编辑器。

## 2. 系统输入

输入是用户当前上下文，来自宿主应用采集。

```ts
interface UserContext {
  app?: string; // Chrome, VS Code, Slack, Gmail, 飞书等
  pageTitle?: string; // 当前页面或窗口标题
  url?: string; // 当前页面 URL
  selectedText?: string; // 当前选中文本
  isEditing?: boolean; // 是否正在输入/编辑
  visibleTextSummary?: string; // 可见内容的短摘要或截断文本
  focusedElementType?: string; // textarea, editor, code_editor, email_body 等
  screenshot?: {
    mimeType: "image/png" | "image/jpeg";
    dataBase64: string;
  };
  metadata?: Record<string, unknown>;
}
```

说明：

- `screenshot` 是可选项。第一阶段可以主要依赖文本上下文；后续接入 Gemini 多模态能力后，可以用截图辅助判断低 DOM 信号页面。
- 输入应尽量短，避免把整页内容都传给模型。这个模块判断“推荐什么动作”，不是直接完成任务。
- 进入模型前应做脱敏、截断和字段归一化。

## 3. 系统输出

输出是结构化推荐结果。

```ts
interface RecommendationResult {
  intentCategory: IntentCategory;
  recommendations: ActionRecommendation[];
  fallback: null | {
    type: "ask_user";
    prompt: string;
  };
  trace?: {
    promptVersion: string;
    schemaVersion: string;
    model?: string;
    latencyMs?: number;
    ruleHints: string[];
    validationWarnings: string[];
  };
}

interface ActionRecommendation {
  action: ActionId;
  label: string;
  confidence: number; // 0 到 1
  rationale: string; // 简短解释
  evidence: string[]; // 必须来自输入上下文
  requiredInput: string[]; // 执行动作还需要什么
}
```

如果上下文不足，输出应类似：

```json
{
  "intentCategory": "low_signal",
  "recommendations": [],
  "fallback": {
    "type": "ask_user",
    "prompt": "当前上下文不足。你希望我帮你总结、翻译、改写，还是处理其他任务？"
  }
}
```

## 4. 模块流程

```txt
UserContext
  -> normalize / redact / truncate
  -> low-signal guard
  -> build evidence packet
  -> Gemini structured recommendation
  -> schema validation
  -> evidence / confidence / fallback guard
  -> RecommendationResult
```

这里不是让 Gemini 开放式猜测，而是让它在固定 schema 和固定 action 集合内做判断。

工程侧只保留一个本地分支：明显低信号时直接 fallback，让用户补充需求。除此之外，不做“强规则本地推荐”或“按场景限制候选动作”，而是交给 Gemini 判断。

## 5. Gemini 的角色

Gemini 负责：

- 理解 `visibleTextSummary`、选中文本和截图中的语义；
- 区分相似但不同的场景；
- 根据内容语义排序推荐动作；
- 给出基于输入证据的解释。

代码侧负责：

- 定义输入输出 schema；
- 定义允许的 intent 和 action；
- 构造 prompt；
- 校验 Gemini 输出；
- 在明显低信号时本地 fallback；
- 在模型输出证据不足时 fallback；
- 记录 trace，支持离线测评。

## 6. 呈现形态

第一阶段建议做成 TypeScript SDK：

```ts
const recommender = createContextRecommender({
  modelClient: geminiClient,
});

const result = await recommender.recommendActions(context);
```

后续可以加一个 HTTP 包装层：

```http
POST /recommend-actions
```

SDK 是核心产物，HTTP 服务只是部署形态。

本地开发时，Gemini key 放在 `.env.local`：

```txt
GEMINI_API_KEY=你的 key
GEMINI_MODEL=使用的 Gemini 模型
```

`.env.local` 已加入 `.gitignore`，不要提交真实 key。

## 7. 测评集设计

离线测评的核心是：提前构造一批固定样例，每个样例包含输入上下文和人工标注的期望结果。每次改 prompt、改模型、改规则，都跑同一批样例，看指标是否变好。

单条测评样例格式：

```ts
interface EvalCase {
  id: string;
  tags: string[];
  context: UserContext;
  expected: {
    intentCategory: IntentCategory;
    acceptableActions: ActionId[];
    mustIncludeAny?: ActionId[];
    mustNotInclude?: ActionId[];
    fallback: boolean;
    evidenceKeywords?: string[];
  };
}
```

样例应覆盖三类：

- 正样本：明显应该推荐动作，例如 GitHub PR、邮件、聊天、代码选区、视频页；
- 低信号样本：应该 fallback，例如普通官网首页、空白页、只有短标题的页面；
- 混淆样本：最关键，例如 GitHub Issue vs PR、YouTube 搜索页 vs 视频页、代码博客 vs 代码编辑器。

## 8. 测评指标

第一阶段重点看：

- `intentAccuracy`：场景分类是否正确；
- `actionTop1Accuracy`：第一推荐是否在可接受动作中；
- `actionRecallAt3`：前三个推荐覆盖了多少可接受动作；
- `mustIncludePassRate`：必须出现的动作是否出现；
- `mustNotIncludeViolationRate`：不该出现的动作是否被推荐；
- `fallbackAccuracy`：该 fallback 和不该 fallback 是否判断正确；
- `schemaValidRate`：模型输出是否符合 schema；
- `evidencePresentRate`：推荐是否带证据；
- `latencyP50 / latencyP95`：延迟。

速度记录方式：

- eval 每条样例记录 `latencyMs`；
- 总报告输出 `p50 / p95 / max`；
- 后续可以记录模型名、prompt 版本、schema 版本，比较不同模型或 prompt 的速度和准确率。

后续速度优化方向：

- 强低信号场景本地直接 fallback，不调用模型；
- 截断输入，只传判断推荐所需的上下文；
- 使用 Flash 级别模型；
- 对相同 context hash 做短期缓存；
- eval 支持并发，但线上默认限制并发，避免抖动和限流。

## 9. 当前工程骨架

```txt
src/
  types.ts          输入输出类型
  actions.ts        intent/action taxonomy
  recommender.ts    主模块流程
  modelClient.ts    模型客户端接口
  prompt.ts         Gemini prompt 构造
eval/
  dataset.seed.jsonl
  evaluate.mjs
  README.md
```

第一步先把契约和测评集搭好，再接 Gemini 实现。
