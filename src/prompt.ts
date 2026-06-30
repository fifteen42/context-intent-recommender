import { ActionId, UserContext } from "./types";

export const PROMPT_VERSION = "context-recommender.zh.v0";
export const SCHEMA_VERSION = "recommendation-result.v0";

export function buildGeminiPrompt(context: UserContext, allowedActions: ActionId[], ruleHints: string[]): string {
  return [
    "你是一个上下文意图识别与操作推荐模块。",
    "根据输入上下文，从允许的动作中选择最多 3 个推荐。",
    "你需要直接判断最合适的 intentCategory 和 action，不要依赖规则替你决定。",
    "如果证据不足，必须返回 fallback，不要猜测。",
    "如果 fallback 不为 null，则 recommendations 必须为空数组。",
    "每个推荐必须包含 confidence、rationale 和 evidence。",
    "evidence 只能来自输入上下文，不得编造。",
    "intentCategory 必须是最贴近上下文的场景；普通低信号官网、空白页、短标题页应选择 low_signal 并 fallback。",
    "",
    "允许动作:",
    JSON.stringify(allowedActions),
    "",
    "规则提示:",
    JSON.stringify(ruleHints),
    "",
    "用户上下文:",
    JSON.stringify(redactContextForPrompt(context), null, 2)
  ].join("\n");
}

function redactContextForPrompt(context: UserContext): UserContext {
  return {
    app: context.app,
    pageTitle: context.pageTitle,
    url: context.url,
    selectedText: truncate(context.selectedText, 2000),
    isEditing: context.isEditing,
    visibleTextSummary: truncate(context.visibleTextSummary, 2000),
    focusedElementType: context.focusedElementType,
    screenshot: context.screenshot
      ? { mimeType: context.screenshot.mimeType, dataBase64: "[base64 omitted in text prompt]" }
      : undefined,
    metadata: context.metadata
  };
}

function truncate(value: string | undefined, maxLength: number): string | undefined {
  if (!value || value.length <= maxLength) return value;
  return value.slice(0, maxLength) + "...[truncated]";
}
