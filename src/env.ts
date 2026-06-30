declare const require: any;
declare const process: {
  cwd(): string;
  env: Record<string, string | undefined>;
};

export function loadLocalEnv(envPath: string = ".env.local"): void {
  const fs = require("fs");
  const path = require("path");
  const resolvedPath = path.resolve(process.cwd(), envPath);

  if (!fs.existsSync(resolvedPath)) {
    return;
  }

  const content = fs.readFileSync(resolvedPath, "utf8");
  const lines = content.split(/\r?\n/);

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;

    const separatorIndex = trimmed.indexOf("=");
    if (separatorIndex <= 0) continue;

    const key = trimmed.slice(0, separatorIndex).trim();
    const rawValue = trimmed.slice(separatorIndex + 1).trim();
    const value = unquote(rawValue);

    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

function unquote(value: string): string {
  if (
    (value.startsWith("\"") && value.endsWith("\"")) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    return value.slice(1, -1);
  }
  return value;
}
