import { ActionId, IntentCategory } from "./types";

export interface ActionDefinition {
  id: ActionId;
  label: string;
  description: string;
}

export const ACTIONS: Record<ActionId, ActionDefinition> = {
  summarize_pr: {
    id: "summarize_pr",
    label: "总结改动",
    description: "总结 PR 的主要代码改动。",
  },
  review_changes: {
    id: "review_changes",
    label: "写 Review",
    description: "给出代码审查建议。",
  },
  identify_risks: {
    id: "identify_risks",
    label: "指出风险",
    description: "指出潜在风险、回归点和测试遗漏。",
  },
  summarize_video: {
    id: "summarize_video",
    label: "总结视频",
    description: "总结视频主要内容。",
  },
  extract_timeline: {
    id: "extract_timeline",
    label: "提取时间线",
    description: "按时间顺序整理视频内容。",
  },
  list_key_points: {
    id: "list_key_points",
    label: "列出要点",
    description: "提取关键观点或结论。",
  },
  continue_writing: {
    id: "continue_writing",
    label: "续写",
    description: "根据当前内容继续写作。",
  },
  polish_text: {
    id: "polish_text",
    label: "润色",
    description: "提升表达质量。",
  },
  rewrite_text: {
    id: "rewrite_text",
    label: "改写",
    description: "调整语气、结构或风格。",
  },
  reply_email: {
    id: "reply_email",
    label: "回复邮件",
    description: "起草邮件回复。",
  },
  summarize_email: {
    id: "summarize_email",
    label: "总结邮件",
    description: "总结邮件或邮件线程。",
  },
  extract_todos: {
    id: "extract_todos",
    label: "提取待办",
    description: "提取任务、时间点和责任人。",
  },
  reply_chat: {
    id: "reply_chat",
    label: "回复消息",
    description: "起草聊天回复。",
  },
  summarize_chat: {
    id: "summarize_chat",
    label: "总结对话",
    description: "总结聊天上下文。",
  },
  translate: { id: "translate", label: "翻译", description: "翻译当前文本。" },
  explain_code: {
    id: "explain_code",
    label: "解释代码",
    description: "解释代码逻辑。",
  },
  write_tests: {
    id: "write_tests",
    label: "写测试",
    description: "为代码补测试。",
  },
  add_comments: {
    id: "add_comments",
    label: "加注释",
    description: "为代码添加必要注释。",
  },
  summarize_article: {
    id: "summarize_article",
    label: "总结文章",
    description: "总结网页文章。",
  },
  compare_options: {
    id: "compare_options",
    label: "对比选项",
    description: "对比商品、方案或候选项。",
  },
  fill_form_help: {
    id: "fill_form_help",
    label: "辅助填写",
    description: "帮助填写表单。",
  },
  ask_user: {
    id: "ask_user",
    label: "询问需求",
    description: "上下文不足时询问用户。",
  },
};

export const ALLOWED_ACTIONS_BY_INTENT: Record<IntentCategory, ActionId[]> = {
  github_pr: ["summarize_pr", "review_changes", "identify_risks"],
  github_issue: ["summarize_article", "extract_todos"],
  video: ["summarize_video", "extract_timeline", "list_key_points"],
  document: ["continue_writing", "polish_text", "rewrite_text", "translate"],
  email: ["reply_email", "summarize_email", "extract_todos", "translate"],
  chat: ["reply_chat", "summarize_chat", "extract_todos", "translate"],
  code: ["explain_code", "write_tests", "add_comments"],
  web_article: ["summarize_article", "list_key_points", "translate"],
  commerce: ["compare_options", "summarize_article"],
  form: ["fill_form_help", "rewrite_text", "translate"],
  generic_web: ["summarize_article", "translate"],
  low_signal: ["ask_user"],
  unknown: ["ask_user"],
};

export const ALL_RECOMMENDABLE_ACTIONS: ActionId[] = [
  "summarize_pr",
  "review_changes",
  "identify_risks",
  "summarize_video",
  "extract_timeline",
  "list_key_points",
  "continue_writing",
  "polish_text",
  "rewrite_text",
  "reply_email",
  "summarize_email",
  "extract_todos",
  "reply_chat",
  "summarize_chat",
  "translate",
  "explain_code",
  "write_tests",
  "add_comments",
  "summarize_article",
  "compare_options",
  "fill_form_help",
  "ask_user",
];
