export type IntentCategory =
  | "github_pr"
  | "github_issue"
  | "video"
  | "document"
  | "email"
  | "chat"
  | "code"
  | "web_article"
  | "commerce"
  | "form"
  | "generic_web"
  | "low_signal"
  | "unknown";

export type ActionId =
  | "summarize_pr"
  | "review_changes"
  | "identify_risks"
  | "summarize_video"
  | "extract_timeline"
  | "list_key_points"
  | "continue_writing"
  | "polish_text"
  | "rewrite_text"
  | "reply_email"
  | "summarize_email"
  | "extract_todos"
  | "reply_chat"
  | "summarize_chat"
  | "translate"
  | "explain_code"
  | "write_tests"
  | "add_comments"
  | "summarize_article"
  | "compare_options"
  | "fill_form_help"
  | "ask_user";

export interface UserContext {
  app?: string;
  pageTitle?: string;
  url?: string;
  selectedText?: string;
  isEditing?: boolean;
  visibleTextSummary?: string;
  focusedElementType?: string;
  screenshot?: ScreenshotInput;
  metadata?: Record<string, unknown>;
}

export interface ScreenshotInput {
  mimeType: "image/png" | "image/jpeg";
  dataBase64: string;
}

export interface ActionRecommendation {
  action: ActionId;
  label: string;
  confidence: number;
  rationale: string;
  evidence: string[];
  requiredInput: string[];
}

export interface RecommendationResult {
  intentCategory: IntentCategory;
  recommendations: ActionRecommendation[];
  fallback: null | {
    type: "ask_user";
    prompt: string;
  };
  trace?: RecommendationTrace;
}

export interface RecommendationTrace {
  promptVersion: string;
  schemaVersion: string;
  model?: string;
  latencyMs?: number;
  ruleHints: string[];
  validationWarnings: string[];
}

export interface EvalCase {
  id: string;
  tags: string[];
  context: UserContext & {
    screenshotFile?: string;
  };
  expected: {
    intentCategory: IntentCategory;
    acceptableActions: ActionId[];
    mustIncludeAny?: ActionId[];
    mustNotInclude?: ActionId[];
    fallback: boolean;
    evidenceKeywords?: string[];
  };
}
