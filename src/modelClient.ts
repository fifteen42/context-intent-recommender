import { RecommendationResult, UserContext } from "./types";

export interface ModelRequest {
  context: UserContext;
  prompt: string;
  allowedActions: string[];
  ruleHints: string[];
}

export interface ModelClient {
  recommend(request: ModelRequest): Promise<RecommendationResult>;
}

export class MissingModelClient implements ModelClient {
  async recommend(_request: ModelRequest): Promise<RecommendationResult> {
    throw new Error("No model client configured. Provide a Gemini-backed ModelClient.");
  }
}
