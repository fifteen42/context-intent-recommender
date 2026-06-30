# 离线测评设计

“离线”表示使用提前准备好的固定样例集进行评测，不依赖真实线上用户流量。

测评集每一行是一个 JSON 对象：

```json
{
  "id": "github-pr-basic",
  "tags": ["positive", "github"],
  "context": {
    "app": "Chrome",
    "pageTitle": "Add auth middleware · Pull Request #123",
    "url": "https://github.com/acme/api/pull/123"
  },
  "expected": {
    "intentCategory": "github_pr",
    "acceptableActions": ["summarize_pr", "review_changes", "identify_risks"],
    "mustIncludeAny": ["summarize_pr"],
    "mustNotInclude": ["summarize_video", "reply_email"],
    "fallback": false,
    "evidenceKeywords": ["github", "pull"]
  }
}
```

## 样例类型

- `positive`：明确应该推荐动作；
- `low_signal`：上下文不足，应该 fallback；
- `confusing`：容易误判的样例，例如 issue vs PR、视频页 vs 搜索页；
- `multimodal`：需要截图辅助判断的样例。

## 第一阶段指标

- `intentAccuracy`
- `actionTop1Accuracy`
- `actionRecallAt3`
- `mustIncludePassRate`
- `mustNotIncludeViolationRate`
- `fallbackAccuracy`
- `evidencePresentRate`

## 输出位置

每次运行评测会生成一个目录：

```txt
eval/runs/<run-id>/
  summary.json    汇总指标
  report.json     完整报告
  cases.jsonl     每条样例的结果
  failures.jsonl  自动判定失败或需要复盘的样例
```

同时会更新：

```txt
eval/runs/latest-summary.json
```

自动化评判逻辑：

- intent 必须命中；
- fallback 判断必须正确；
- `mustIncludeAny` 至少命中一个；
- 不能出现 `mustNotInclude`；
- 非 fallback 推荐必须包含 evidence；
- 有动作期望的样例，Top-1 推荐最好命中 acceptableActions。

## 当前数据集

- `dataset.seed.jsonl`：6 条最小冒烟样例，用来快速验证链路。
- `dataset.extended.jsonl`：更丰富的扩展样例，覆盖正样本、低信号样本、混淆样本、编辑态、选区、多模态候选。
- `dataset.multimodal.jsonl`：真实截图样例，使用 `screenshotFile` 引用 `eval/assets/` 下的图片，评测脚本运行时自动转成 base64 传给 Gemini。

## 注意

测评集里不应该只有“容易题”。真正能判断模块质量的是 confusing 和 low_signal 样例。
