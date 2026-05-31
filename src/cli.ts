#!/usr/bin/env node
import fs from "node:fs";
import {
  analyzeContextBudget,
  createJsonBudgetReport,
  formatMarkdownBudgetReport,
  getBudgetCliExitCode,
  type ContextBudgetPolicy,
  type ModelContextProfile,
  type PromptSection
} from "./index.js";

interface Fixture {
  model: ModelContextProfile;
  sections: PromptSection[];
  policy?: ContextBudgetPolicy;
}

function main(): void {
  const fixturePath = process.argv[2];
  const asJson = process.argv.includes("--json");

  if (!fixturePath) {
    console.error("Usage: ai-context-budget-check <fixture.json> [--json]");
    process.exit(2);
  }

  const fixture = JSON.parse(fs.readFileSync(fixturePath, "utf8")) as Fixture;
  const result = analyzeContextBudget(fixture.model, fixture.sections, fixture.policy ?? {});
  console.log(asJson ? createJsonBudgetReport(result) : formatMarkdownBudgetReport(result));
  process.exit(getBudgetCliExitCode(result));
}

main();
