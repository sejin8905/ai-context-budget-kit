import { analyzeContextBudget, packPromptSections, type PromptSection } from "../src/index.js";

export async function POST(request: Request) {
  const body = (await request.json()) as { sections: PromptSection[] };
  const model = {
    id: "example-model-32k",
    contextWindowTokens: 32000,
    defaultReservedOutputTokens: 2000
  };

  const budget = analyzeContextBudget(model, body.sections, {
    warningRatio: 0.85
  });

  if (budget.status === "fail") {
    return Response.json({ ok: false, budget }, { status: 422 });
  }

  const packed = packPromptSections(model, body.sections, {
    warningRatio: 0.85
  });

  return Response.json({ ok: true, budget, packed });
}
