import fs from "node:fs";
import { analyzeContextBudget, formatMarkdownBudgetReport, type ModelContextProfile, type PromptSection } from "../src/index.js";

const fixture = JSON.parse(fs.readFileSync("examples/context-request.pass.json", "utf8")) as {
  model: ModelContextProfile;
  sections: PromptSection[];
};

const result = analyzeContextBudget(fixture.model, fixture.sections);

console.log(formatMarkdownBudgetReport(result));
