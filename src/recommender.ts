import { ALL_RECOMMENDABLE_ACTIONS } from "./actions";
import { MissingModelClient, ModelClient } from "./modelClient";
import { buildGeminiPrompt, PROMPT_VERSION, SCHEMA_VERSION } from "./prompt";
import { RecommendationResult, UserContext } from "./types";

export interface ContextRecommender {
  recommendActions(context: UserContext): Promise<RecommendationResult>;
}

export interface ContextRecommenderOptions {
  modelClient?: ModelClient;
}

export function createContextRecommender(options: ContextRecommenderOptions = {}): ContextRecommender {
  const modelClient = options.modelClient || new MissingModelClient();

  return {
    async recommendActions(context: UserContext): Promise<RecommendationResult> {
      const startedAt = Date.now();
      const ruleHints = buildRuleHints(context);
      if (isLowSignalContext(context)) {
        return attachTrace(buildAskUserFallback(), {
          latencyMs: Date.now() - startedAt,
          ruleHints
        });
      }

      const allowedActions = ALL_RECOMMENDABLE_ACTIONS;
      const prompt = buildGeminiPrompt(context, allowedActions, ruleHints);

      const result = await modelClient.recommend({
        context,
        prompt,
        allowedActions,
        ruleHints
      });

      return attachTrace(result, {
        latencyMs: Date.now() - startedAt,
        ruleHints
      });
    }
  };
}

function buildRuleHints(context: UserContext): string[] {
  const hints: string[] = [];
  const url = lower(context.url);
  const app = lower(context.app);
  const title = lower(context.pageTitle);
  const focus = lower(context.focusedElementType);

  if (url.indexOf("github.com") >= 0 && /\/pull\/\d+/.test(url)) hints.push("url_like_github_pr");
  if (url.indexOf("github.com") >= 0 && /\/issues\/\d+/.test(url)) hints.push("url_like_github_issue");
  if (url.indexOf("youtube.com/watch") >= 0 || url.indexOf("youtu.be/") >= 0) hints.push("url_like_video");
  if (url.indexOf("docs.google.com/document") >= 0) hints.push("url_like_document");
  if (url.indexOf("mail.google.com") >= 0 || app.indexOf("mail") >= 0) hints.push("app_like_email");
  if (includesAny(app + " " + title, ["slack", "teams", "飞书", "lark"])) hints.push("app_like_chat");
  if (includesAny(app + " " + focus, ["vscode", "cursor", "code_editor", "code editor"])) hints.push("focus_like_code");
  if (context.selectedText) hints.push("has_selection");
  if (context.isEditing) hints.push("is_editing");
  if (context.screenshot) hints.push("has_screenshot");

  if (hints.length === 0) hints.push("no_strong_rule_hint");
  return hints;
}

function isLowSignalContext(context: UserContext): boolean {
  const textSignal = [
    context.pageTitle,
    context.url,
    context.selectedText,
    context.visibleTextSummary,
    context.focusedElementType
  ]
    .filter(Boolean)
    .join(" ")
    .trim();

  if (!textSignal && !context.screenshot) return true;

  const title = context.pageTitle || "";
  const visible = context.visibleTextSummary || "";
  const selected = context.selectedText || "";
  const hasOnlyTinyText = title.length <= 12 && visible.length <= 30 && selected.length === 0;
  const hasNoUsefulFocus = !context.focusedElementType && !context.isEditing;

  return hasOnlyTinyText && hasNoUsefulFocus && !context.screenshot;
}

function buildAskUserFallback(): RecommendationResult {
  return {
    intentCategory: "low_signal",
    recommendations: [],
    fallback: {
      type: "ask_user",
      prompt: "当前上下文不足。你希望我帮你总结、翻译、改写，还是处理其他任务？"
    }
  };
}

function attachTrace(
  result: RecommendationResult,
  extra: { latencyMs: number; ruleHints: string[] }
): RecommendationResult {
  return {
    intentCategory: result.intentCategory,
    recommendations: result.recommendations,
    fallback: result.fallback,
    trace: {
      promptVersion: PROMPT_VERSION,
      schemaVersion: SCHEMA_VERSION,
      model: result.trace && result.trace.model ? result.trace.model : undefined,
      latencyMs: extra.latencyMs,
      ruleHints: extra.ruleHints,
      validationWarnings: result.trace ? result.trace.validationWarnings : []
    }
  };
}

function lower(value: string | undefined): string {
  return value ? value.toLowerCase() : "";
}

function includesAny(source: string, needles: string[]): boolean {
  return needles.some((needle) => source.indexOf(needle) >= 0);
}
