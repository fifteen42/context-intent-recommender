import { ACTIONS } from "./actions";
import { ModelClient, ModelRequest } from "./modelClient";
import { SCHEMA_VERSION } from "./prompt";
import { ActionId, IntentCategory, RecommendationResult } from "./types";

declare const fetch: any;
declare const process: {
  env: Record<string, string | undefined>;
};

export interface GeminiModelClientOptions {
  apiKey?: string;
  model?: string;
  endpoint?: string;
  temperature?: number;
}

interface GeminiGenerateResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{
        text?: string;
      }>;
    };
  }>;
  error?: {
    message?: string;
  };
}

export class GeminiModelClient implements ModelClient {
  private readonly apiKey: string;
  private readonly model: string;
  private readonly endpoint: string;
  private readonly temperature: number;

  constructor(options: GeminiModelClientOptions = {}) {
    this.apiKey = options.apiKey || process.env.GEMINI_API_KEY || "";
    this.model = options.model || process.env.GEMINI_MODEL || "gemini-flash-default";
    this.endpoint = options.endpoint || "https://generativelanguage.googleapis.com/v1beta";
    this.temperature = options.temperature === undefined ? 0 : options.temperature;

    if (!this.apiKey) {
      throw new Error("GEMINI_API_KEY is required.");
    }
  }

  async recommend(request: ModelRequest): Promise<RecommendationResult> {
    const url =
      this.endpoint +
      "/models/" +
      encodeURIComponent(this.model) +
      ":generateContent?key=" +
      encodeURIComponent(this.apiKey);

    const response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        contents: [
          {
            role: "user",
            parts: buildParts(request)
          }
        ],
        generationConfig: {
          temperature: this.temperature,
          maxOutputTokens: 2048,
          responseMimeType: "application/json",
          responseSchema: buildResponseSchema(request.allowedActions)
        }
      })
    });

    const payload = (await response.json()) as GeminiGenerateResponse;

    if (!response.ok) {
      const message = payload.error && payload.error.message ? payload.error.message : "Gemini request failed.";
      throw new Error(message);
    }

    const text =
      payload.candidates &&
      payload.candidates[0] &&
      payload.candidates[0].content &&
      payload.candidates[0].content.parts &&
      payload.candidates[0].content.parts[0] &&
      payload.candidates[0].content.parts[0].text;

    if (!text) {
      throw new Error("Gemini response did not contain text.");
    }

    const parsed = JSON.parse(text) as RecommendationResult;
    return normalizeResult(parsed, this.model, request.allowedActions);
  }
}

function buildParts(request: ModelRequest): Array<Record<string, unknown>> {
  const parts: Array<Record<string, unknown>> = [{ text: request.prompt }];

  if (request.context.screenshot) {
    parts.push({
      inlineData: {
        mimeType: request.context.screenshot.mimeType,
        data: request.context.screenshot.dataBase64
      }
    });
  }

  return parts;
}

function buildResponseSchema(allowedActions: string[]): Record<string, unknown> {
  return {
    type: "OBJECT",
    properties: {
      intentCategory: {
        type: "STRING",
        enum: [
          "github_pr",
          "github_issue",
          "video",
          "document",
          "email",
          "chat",
          "code",
          "web_article",
          "commerce",
          "form",
          "generic_web",
          "low_signal",
          "unknown"
        ]
      },
      recommendations: {
        type: "ARRAY",
        maxItems: 3,
        items: {
          type: "OBJECT",
          properties: {
            action: {
              type: "STRING",
              enum: allowedActions.length > 0 ? allowedActions : ["ask_user"]
            },
            label: { type: "STRING" },
            confidence: { type: "NUMBER" },
            rationale: { type: "STRING" },
            evidence: {
              type: "ARRAY",
              items: { type: "STRING" }
            },
            requiredInput: {
              type: "ARRAY",
              items: { type: "STRING" }
            }
          },
          required: ["action", "label", "confidence", "rationale", "evidence", "requiredInput"]
        }
      },
      fallback: {
        type: "OBJECT",
        nullable: true,
        properties: {
          type: { type: "STRING", enum: ["ask_user"] },
          prompt: { type: "STRING" }
        }
      }
    },
    required: ["intentCategory", "recommendations", "fallback"]
  };
}

function normalizeResult(result: RecommendationResult, model: string, allowedActions: string[]): RecommendationResult {
  const warnings: string[] = [];
  const allowed = allowedActions.length > 0 ? allowedActions : ["ask_user"];
  const normalizedRecommendations = (result.recommendations || [])
    .filter((item) => {
      const isAllowed = allowed.indexOf(item.action) >= 0;
      if (!isAllowed) warnings.push("removed_disallowed_action:" + item.action);
      return isAllowed;
    })
    .slice(0, 3)
    .map((item) => {
      const action = item.action as ActionId;
      return {
        action,
        label: item.label || (ACTIONS[action] ? ACTIONS[action].label : action),
        confidence: clamp(Number(item.confidence)),
        rationale: item.rationale || "",
        evidence: Array.isArray(item.evidence) ? item.evidence : [],
        requiredInput: Array.isArray(item.requiredInput) ? item.requiredInput : []
      };
    });

  const fallback =
    result.fallback ||
    (normalizedRecommendations.length === 0
      ? {
          type: "ask_user" as "ask_user",
          prompt: "当前上下文不足。你希望我帮你做什么？"
        }
      : null);

  return {
    intentCategory: result.intentCategory as IntentCategory,
    recommendations: fallback ? [] : normalizedRecommendations,
    fallback,
    trace: {
      promptVersion: "",
      schemaVersion: SCHEMA_VERSION,
      model,
      ruleHints: [],
      validationWarnings: warnings
    }
  };
}

function clamp(value: number): number {
  if (!isFinite(value)) return 0;
  if (value < 0) return 0;
  if (value > 1) return 1;
  return Math.round(value * 1000) / 1000;
}
