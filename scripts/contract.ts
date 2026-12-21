// Writes (or with --check, verifies) the published contract artifacts:
// - openapi/v1.json: the /v1 OpenAPI document
// - fixtures/*.json: conformance fixtures encoded through the contract
// CI runs --check, so a contract change without regenerated artifacts fails.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { v1ContractFixtures, v1OpenApi } from "../src/contract.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const check = process.argv.includes("--check");

const outputs: ReadonlyArray<readonly [string, unknown]> = [
  ...Object.entries(v1ContractFixtures()).map(
    ([name, body]) => [path.join(root, "fixtures", `${name}.json`), body] as const,
  ),
  [path.join(root, "openapi/v1.json"), v1OpenApi()],
];

const readOrEmpty = (file: string): string => {
  try {
    return readFileSync(file, "utf8");
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return "";
    throw error;
  }
};

const stale: Array<string> = [];
for (const [file, value] of outputs) {
  const text = `${JSON.stringify(value, null, 2)}\n`;
  if (check) {
    if (readOrEmpty(file) !== text) stale.push(path.relative(root, file));
  } else {
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, text);
  }
}

if (stale.length > 0) {
  process.stderr.write(
    `Contract artifacts are stale. Run \`pnpm contract\`:\n${stale.map((f) => `  ${f}`).join("\n")}\n`,
  );
  process.exit(1);
}
process.stdout.write(`contract: ${check ? "up to date" : "written"} (${outputs.length} files)\n`);
