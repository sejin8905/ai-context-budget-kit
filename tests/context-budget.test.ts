import { describe, expect, it } from "vitest";
import {
  analyzeContextBudget,
  createSafePreview,
  estimateApproxTokens,
  formatMarkdownBudgetReport,
  getBudgetCliExitCode,
  packPromptSections,
  type ModelContextProfile,
  type PromptSection
} from "../src/index.js";

const smallModel: ModelContextProfile = {
  id: "test-small",
  displayName: "Test Small",
  contextWindowTokens: 256,
  defaultReservedOutputTokens: 64
};

function section(id: string, content: string, overrides: Partial<PromptSection> = {}): PromptSection {
  return {
    id,
    role: "user",
    content,
    priority: "medium",
    ...overrides
  };
}

describe("estimateApproxTokens", () => {
  it("returns 0 for empty text", () => {
    expect(estimateApproxTokens("   ")).toBe(0);
  });

  it("counts normal English text with a conservative floor", () => {
    expect(estimateApproxTokens("Summarize this customer support ticket.")).toBeGreaterThanOrEqual(5);
  });

  it("handles Korean and CJK-like text without returning 0", () => {
    expect(estimateApproxTokens("고객 문의 내용을 요약하고 다음 액션을 추천해줘")).toBeGreaterThan(5);
  });

  it("counts emoji-heavy text more conservatively than empty text", () => {
    expect(estimateApproxTokens("🔥🔥🔥 urgent launch blocker")).toBeGreaterThan(3);
  });

  it("rejects invalid estimator settings", () => {
    expect(() => estimateApproxTokens("text", 0)).toThrow(/charsPerToken/);
  });
});

describe("analyzeContextBudget", () => {
  it("passes a prompt that fits inside the usable context budget", () => {
    const result = analyzeContextBudget(smallModel, [
      section("system", "You are a careful assistant.", { role: "system", required: true }),
      section("task", "Summarize this short note.")
    ]);

    expect(result.status).toBe("pass");
    expect(result.remainingInputTokens).toBeGreaterThan(0);
    expect(getBudgetCliExitCode(result)).toBe(0);
  });

  it("warns when estimated input is near the limit", () => {
    const result = analyzeContextBudget(
      smallModel,
      [section("context", "word ".repeat(120), { canTruncate: true })],
      { warningRatio: 0.2 }
    );

    expect(result.status).toBe("warn");
    expect(result.findings.some((finding) => finding.code === "input_budget_near_limit")).toBe(true);
  });

  it("fails when estimated input exceeds usable input budget", () => {
    const result = analyzeContextBudget(smallModel, [section("huge", "token ".repeat(400))]);

    expect(result.status).toBe("fail");
    expect(result.findings.some((finding) => finding.code === "input_budget_exceeded")).toBe(true);
    expect(getBudgetCliExitCode(result)).toBe(1);
  });

  it("fails when required sections alone exceed budget", () => {
    const result = analyzeContextBudget(smallModel, [
      section("system", "required ".repeat(400), { role: "system", required: true })
    ]);

    expect(result.findings.some((finding) => finding.code === "required_sections_exceed_budget")).toBe(true);
  });

  it("fails when reserved output leaves no room for input", () => {
    const result = analyzeContextBudget(
      { id: "tiny", contextWindowTokens: 100 },
      [section("task", "hello")],
      { reservedOutputTokens: 100 }
    );

    expect(result.status).toBe("fail");
    expect(result.findings.some((finding) => finding.code === "output_reserve_exceeds_context")).toBe(true);
  });

  it("flags empty required content as a blocker", () => {
    const result = analyzeContextBudget(smallModel, [
      section("system", " ", { role: "system", required: true })
    ]);

    expect(result.status).toBe("fail");
    expect(result.findings.some((finding) => finding.code === "empty_section_content")).toBe(true);
  });

  it("warns on empty optional content", () => {
    const result = analyzeContextBudget(smallModel, [section("notes", " ")]);

    expect(result.status).toBe("warn");
  });

  it("fails when a required section exceeds its declared max", () => {
    const result = analyzeContextBudget(smallModel, [
      section("policy", "policy ".repeat(50), { required: true, maxTokens: 10 })
    ]);

    expect(result.findings.some((finding) => finding.code === "section_exceeds_declared_max")).toBe(true);
    expect(result.status).toBe("fail");
  });

  it("uses safe previews instead of exposing long raw content in the report", () => {
    const content = "secret customer context ".repeat(40);
    const result = analyzeContextBudget(smallModel, [section("private", content)]);
    const preview = result.sections[0]?.safePreview ?? "";

    expect(preview.length).toBeLessThan(content.length);
    expect(preview.endsWith("…")).toBe(true);
  });

  it("creates markdown reports without raw full content", () => {
    const content = "private content ".repeat(50);
    const result = analyzeContextBudget(smallModel, [section("private", content)]);
    const report = formatMarkdownBudgetReport(result);

    expect(report).toContain("AI Context Budget Report");
    expect(report).toContain("private");
    expect(report).not.toContain(content);
  });
});

describe("packPromptSections", () => {
  it("keeps required and high priority sections before lower priority sections", () => {
    const result = packPromptSections(smallModel, [
      section("low", "low ".repeat(120), { priority: "low", canTruncate: true }),
      section("system", "Rules: answer carefully.", { role: "system", required: true }),
      section("task", "Summarize the customer note.", { priority: "high" })
    ]);

    expect(result.packedSections[0]?.id).toBe("system");
    expect(result.packedSections[1]?.id).toBe("task");
  });

  it("truncates optional truncatable sections when possible", () => {
    const result = packPromptSections(smallModel, [
      section("system", "Rules.", { role: "system", required: true }),
      section("retrieved", "retrieved ".repeat(200), {
        role: "retrieved_context",
        priority: "medium",
        canTruncate: true
      })
    ]);

    expect(result.packedSections.some((item) => item.action === "truncate")).toBe(true);
    expect(result.findings.some((finding) => finding.code === "section_truncated")).toBe(true);
  });

  it("drops optional sections that cannot fit and cannot be truncated", () => {
    const result = packPromptSections(smallModel, [
      section("system", "Rules.", { role: "system", required: true }),
      section("large-optional", "optional ".repeat(500), { priority: "low", canTruncate: false })
    ]);

    expect(result.packedSections.some((item) => item.action === "drop")).toBe(true);
    expect(result.findings.some((finding) => finding.code === "section_dropped")).toBe(true);
  });

  it("fails when required content cannot fit", () => {
    const result = packPromptSections(smallModel, [
      section("required", "required ".repeat(500), { required: true })
    ]);

    expect(result.status).toBe("fail");
    expect(result.findings.some((finding) => finding.code === "required_section_cannot_fit")).toBe(true);
  });

  it("never truncates required sections", () => {
    const result = packPromptSections(smallModel, [
      section("required", "required ".repeat(500), { required: true, canTruncate: true })
    ]);

    expect(result.packedSections[0]?.action).toBe("include");
  });

  it("returns packed content that can be reanalyzed", () => {
    const packed = packPromptSections(smallModel, [
      section("system", "Rules.", { role: "system", required: true }),
      section("retrieved", "retrieved ".repeat(200), { canTruncate: true })
    ]);
    const reanalyzed = analyzeContextBudget(
      smallModel,
      packed.packedSections
        .filter((item) => item.action !== "drop")
        .map((item) => section(item.id, item.content, { role: item.role }))
    );

    expect(reanalyzed.estimatedInputTokens).toBeLessThanOrEqual(smallModel.contextWindowTokens);
  });
});

describe("helpers", () => {
  it("creates safe short previews unchanged", () => {
    expect(createSafePreview("short text")).toBe("short text");
  });

  it("throws on invalid model window", () => {
    expect(() => analyzeContextBudget({ id: "bad", contextWindowTokens: 0 }, [])).toThrow(/contextWindowTokens/);
  });
});
