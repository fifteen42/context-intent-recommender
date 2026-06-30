import fs from "node:fs";
import { createRequire } from "node:module";
import { performance } from "node:perf_hooks";

const require = createRequire(import.meta.url);
const {
  createContextRecommender,
  GeminiModelClient,
  loadLocalEnv
} = require("../dist/index.js");

const datasetPath = process.argv[2];
const runIdArg = process.argv[3];

if (!datasetPath) {
  console.error("Usage: node eval/evaluate.mjs eval/dataset.seed.jsonl [run-id]");
  process.exit(1);
}

const cases = fs
  .readFileSync(datasetPath, "utf8")
  .split("\n")
  .map((line) => line.trim())
  .filter(Boolean)
  .map((line) => hydrateEvalCase(JSON.parse(line), datasetPath));

loadLocalEnv();

const recommender = createContextRecommender({
  modelClient: new GeminiModelClient()
});

const results = [];
const latencies = [];

let intentHits = 0;
let top1Hits = 0;
let actionCases = 0;
let recallAt3Sum = 0;
let mustIncludePasses = 0;
let mustIncludeCases = 0;
let mustNotViolations = 0;
let fallbackHits = 0;
let evidencePresent = 0;
let schemaValid = 0;

for (const item of cases) {
  const startedAt = performance.now();
  try {
    const result = await recommender.recommendActions(item.context);
    const latencyMs = performance.now() - startedAt;
    latencies.push(latencyMs);
    schemaValid += 1;

    const score = scoreCase(item, result);
    intentHits += score.intentHit ? 1 : 0;
    top1Hits += score.top1Hit ? 1 : 0;
    actionCases += score.actionCase ? 1 : 0;
    recallAt3Sum += score.recallAt3;
    if (score.mustIncludeCase) {
      mustIncludeCases += 1;
      mustIncludePasses += score.mustIncludePass ? 1 : 0;
    }
    mustNotViolations += score.mustNotViolation ? 1 : 0;
    fallbackHits += score.fallbackHit ? 1 : 0;
    evidencePresent += score.evidencePresent ? 1 : 0;

    results.push({
      id: item.id,
      latencyMs: round(latencyMs),
      expectedIntent: item.expected.intentCategory,
      actualIntent: result.intentCategory,
      expectedFallback: item.expected.fallback,
      actualFallback: result.fallback !== null,
      actions: result.recommendations.map((rec) => rec.action),
      score,
      trace: result.trace
    });
  } catch (error) {
    const latencyMs = performance.now() - startedAt;
    latencies.push(latencyMs);
    results.push({
      id: item.id,
      latencyMs: round(latencyMs),
      error: error && error.message ? error.message : String(error)
    });
  }
}

const report = {
  runId: runIdArg || createRunId(),
  datasetPath,
  createdAt: new Date().toISOString(),
  totalCases: cases.length,
  byTag: countByTag(cases),
  metrics: {
    intentAccuracy: round(intentHits / cases.length),
    actionTop1Accuracy: actionCases ? round(top1Hits / actionCases) : null,
    actionRecallAt3: actionCases ? round(recallAt3Sum / actionCases) : null,
    mustIncludePassRate: mustIncludeCases ? round(mustIncludePasses / mustIncludeCases) : null,
    mustNotIncludeViolationRate: round(mustNotViolations / cases.length),
    fallbackAccuracy: round(fallbackHits / cases.length),
    evidencePresentRate: round(evidencePresent / cases.length),
    schemaValidRate: round(schemaValid / cases.length)
  },
  latencyMs: latencySummary(latencies),
  cases: results
};

const outputDir = writeReport(report);
console.log(JSON.stringify(report, null, 2));
console.error("Report written to " + outputDir);

function countByTag(cases) {
  const counts = {};
  for (const item of cases) {
    for (const tag of item.tags || []) {
      counts[tag] = (counts[tag] || 0) + 1;
    }
  }
  return counts;
}

function hydrateEvalCase(item, datasetPath) {
  if (!item.context || !item.context.screenshotFile) {
    return item;
  }

  const screenshotPath = resolveRelative(datasetPath, item.context.screenshotFile);
  const mimeType = screenshotPath.endsWith(".jpg") || screenshotPath.endsWith(".jpeg") ? "image/jpeg" : "image/png";
  const dataBase64 = fs.readFileSync(screenshotPath).toString("base64");

  item.context = {
    ...item.context,
    screenshot: {
      mimeType,
      dataBase64
    }
  };
  delete item.context.screenshotFile;
  return item;
}

function resolveRelative(baseFile, maybeRelative) {
  if (maybeRelative.startsWith("/")) return maybeRelative;
  const baseDir = baseFile.includes("/") ? baseFile.slice(0, baseFile.lastIndexOf("/")) : ".";
  return baseDir + "/" + maybeRelative;
}

function scoreCase(item, result) {
  const expected = item.expected;
  const actions = result.recommendations.map((rec) => rec.action);
  const acceptable = new Set(expected.acceptableActions || []);
  const mustInclude = expected.mustIncludeAny || [];
  const mustNotInclude = new Set(expected.mustNotInclude || []);

  const actionCase = acceptable.size > 0;
  const top1Hit = actionCase && actions.length > 0 && acceptable.has(actions[0]);
  const overlap = actions.filter((action) => acceptable.has(action)).length;
  const recallAt3 = actionCase ? overlap / acceptable.size : 0;
  const mustIncludeCase = mustInclude.length > 0;
  const mustIncludePass = !mustIncludeCase || mustInclude.some((action) => actions.indexOf(action) >= 0);
  const mustNotViolation = actions.some((action) => mustNotInclude.has(action));
  const fallbackHit = (result.fallback !== null) === expected.fallback;
  const evidencePresent =
    result.fallback !== null ||
    result.recommendations.every((rec) => Array.isArray(rec.evidence) && rec.evidence.length > 0);

  return {
    intentHit: result.intentCategory === expected.intentCategory,
    actionCase,
    top1Hit,
    recallAt3: round(recallAt3),
    mustIncludeCase,
    mustIncludePass,
    mustNotViolation,
    fallbackHit,
    evidencePresent
  };
}

function isFailedCase(item) {
  if (item.error) return true;
  const score = item.score || {};
  return !(
    score.intentHit &&
    score.fallbackHit &&
    score.mustIncludePass &&
    !score.mustNotViolation &&
    score.evidencePresent &&
    (!score.actionCase || score.top1Hit)
  );
}

function writeReport(report) {
  const runDir = "eval/runs/" + report.runId;
  fs.mkdirSync(runDir, { recursive: true });

  const summary = {
    runId: report.runId,
    datasetPath: report.datasetPath,
    createdAt: report.createdAt,
    totalCases: report.totalCases,
    byTag: report.byTag,
    metrics: report.metrics,
    latencyMs: report.latencyMs,
    failedCaseCount: report.cases.filter(isFailedCase).length
  };

  fs.writeFileSync(runDir + "/summary.json", JSON.stringify(summary, null, 2) + "\n");
  fs.writeFileSync(runDir + "/report.json", JSON.stringify(report, null, 2) + "\n");
  fs.writeFileSync(runDir + "/cases.jsonl", report.cases.map((item) => JSON.stringify(item)).join("\n") + "\n");
  fs.writeFileSync(
    runDir + "/failures.jsonl",
    report.cases.filter(isFailedCase).map((item) => JSON.stringify(item)).join("\n") + "\n"
  );

  fs.writeFileSync(
    "eval/runs/latest-summary.json",
    JSON.stringify(summary, null, 2) + "\n"
  );

  return runDir;
}

function createRunId() {
  return new Date().toISOString().replace(/[:.]/g, "-");
}

function latencySummary(values) {
  if (values.length === 0) {
    return { p50: 0, p95: 0, max: 0 };
  }
  const sorted = values.slice().sort((a, b) => a - b);
  return {
    p50: round(percentile(sorted, 0.5)),
    p95: round(percentile(sorted, 0.95)),
    max: round(sorted[sorted.length - 1])
  };
}

function percentile(sorted, ratio) {
  const index = Math.min(sorted.length - 1, Math.ceil(sorted.length * ratio) - 1);
  return sorted[index];
}

function round(value) {
  return Math.round(value * 10000) / 10000;
}
