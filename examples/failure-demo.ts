import fs from "node:fs";
import {
  analyzeContextBudget,
  formatMarkdownBudgetReport,
  type ContextBudgetPolicy,
  type ModelContextProfile,
  type PromptSection
} from "../src/index.js";

const fixture = JSON.parse(fs.readFileSync("examples/context-request.fail.json", "utf8")) as {
  model: ModelContextProfile;
  sections: PromptSection[];
  policy: ContextBudgetPolicy;
};

const result = analyzeContextBudget(fixture.model, fixture.sections, fixture.policy);

console.log(formatMarkdownBudgetReport(result));
