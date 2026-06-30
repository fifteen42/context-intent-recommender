# 上下文意图识别与操作推荐

这是一个上下文操作推荐模块。它接收用户当前上下文，例如所在应用、页面标题/URL、选中文本、编辑态、可见内容摘要和可选截图，判断此刻最适合推荐哪些 AI 操作。

模块对外以 **TypeScript SDK** 的形式提供：

```ts
const result = await recommender.recommendActions(context);
```

它不直接执行“总结、翻译、回复、写测试”等任务，只负责判断当前应该推荐什么操作，并给出置信度、解释和证据。

## 项目成果

当前已经完成：

- TypeScript SDK 骨架与输入输出类型定义；
- Gemini 模型接入，支持结构化 JSON 输出；
- 可选截图输入，支持多模态上下文判断；
- Action Registry，统一维护系统支持的推荐动作；
- 低信号场景本地 fallback，避免无意义模型调用；
- 离线测评框架，自动计算准确率、fallback、schema、evidence 和速度指标；
- Seed、Extended、多模态三组测评集；
- 每次评测自动落盘到 `eval/runs/`，方便复盘和对比。

## 设计方案

整体流程：

```txt
UserContext
  -> 低信号本地判断
  -> 构造 Gemini prompt
  -> Gemini 选择 intent 和 actions
  -> JSON schema 校验
  -> 输出 RecommendationResult
  -> 离线测评记录效果和速度
```

核心设计点：

- **模型主导判断**：除明显低信号场景外，其余上下文交给 Gemini 判断，不做复杂的强规则推荐。
- **固定动作空间**：模型只能从 `Action Registry` 中选择动作，不能临时编造能力。
- **低信号 fallback**：普通官网、空白页、信息不足页面不强行推荐，而是让用户补充需求。
- **可解释输出**：每个推荐必须包含 `rationale` 和 `evidence`，证据必须来自输入上下文。
- **可离线评测**：使用固定 JSONL 测评集，每次修改 prompt、模型或 action 后都能复跑比较。
- **速度可观测**：每条样例记录 latency，总报告输出 p50 / p95 / max。

## 多模态方案

输入类型支持可选截图：

```ts
screenshot?: {
  mimeType: "image/png" | "image/jpeg";
  dataBase64: string;
}
```

评测集中通过 `screenshotFile` 引用本地截图，运行时自动转成 base64 传给 Gemini。这样 JSONL 文件保持轻量，截图资产放在 `eval/assets/`。

当前多模态测评覆盖：

- YouTube 视频页
- YouTube 搜索页
- GitHub PR
- 邮件阅读页
- 聊天窗口
- 文档编辑页
- 代码编辑器
- 商品页
- 表单填写页
- 普通低信号官网

模型采用 Gemini Flash 系列，通过 `.env.local` 配置：

```txt
GEMINI_API_KEY=
GEMINI_MODEL=gemini-3.5-flash
```

## 性能表现

### Extended 文本测评集

测评集：`eval/dataset.extended.jsonl`  
样例数：51

最近一次结果：

```txt
intentAccuracy: 0.8431
actionTop1Accuracy: 0.9167
actionRecallAt3: 0.7894
fallbackAccuracy: 0.9804
evidencePresentRate: 1
schemaValidRate: 1

latency p50: 4927ms
latency p95: 7952ms
max: 17111ms
```

### 多模态截图测评集

测评集：`eval/dataset.multimodal.jsonl`  
样例数：10

最近一次结果：

```txt
intentAccuracy: 0.9
actionTop1Accuracy: 1
actionRecallAt3: 0.8229
fallbackAccuracy: 1
evidencePresentRate: 1
schemaValidRate: 1

latency p50: 6578ms
latency p95: 9191ms
max: 9191ms
```

低信号本地 fallback 可以做到毫秒级；需要调用 Gemini 的文本/截图判断通常在数秒级。

## 交付形式

项目以 SDK 形式交付，核心入口：

```ts
import { createContextRecommender, GeminiModelClient } from "./dist";

const recommender = createContextRecommender({
  modelClient: new GeminiModelClient(),
});

const result = await recommender.recommendActions({
  app: "Chrome",
  pageTitle: "Add auth middleware · Pull Request #123",
  url: "https://github.com/acme/api/pull/123",
  visibleTextSummary: "Files changed 8. Checks passing.",
});
```

评测命令：

```bash
npm run build
npm run eval
npm run eval:extended
npm run eval:multimodal
```

评测输出：

```txt
eval/runs/<run-id>/
  summary.json
  report.json
  cases.jsonl
  failures.jsonl
```

## 后续优化

- 扩充测评集，尤其是低信号和混淆样例；
- 细化 intent taxonomy，例如区分搜索页、详情页、文档、工单、合同等；
- 优化 prompt，减少错误推荐和不必要 action；
- 加强 evidence grounded 检查，验证证据是否真的来自输入；
- 引入缓存和并发评测，提升离线评测吞吐；
- 针对截图输入压缩尺寸和质量，降低多模态延迟；
- 比较不同 Gemini Flash 模型在准确率、速度和成本上的差异。
