export type PromptRole = "system" | "developer" | "user" | "assistant" | "tool" | "retrieved_context";

export type PromptPriority = "required" | "high" | "medium" | "low";

export type FindingSeverity = "info" | "warn" | "blocker";

export type BudgetStatus = "pass" | "warn" | "fail";

export interface ModelContextProfile {
  id: string;
  displayName?: string;
  contextWindowTokens: number;
  defaultReservedOutputTokens?: number;
  maxInputTokens?: number;
  notes?: string;
}

export interface PromptSection {
  id: string;
  role: PromptRole;
  content: string;
  priority?: PromptPriority;
  required?: boolean;
  canTruncate?: boolean;
  minTokens?: number;
  maxTokens?: number;
  source?: string;
  metadata?: Record<string, string | number | boolean>;
}

export interface ContextBudgetPolicy {
  reservedOutputTokens?: number;
  warningRatio?: number;
  hardLimitRatio?: number;
  estimatorCharsPerToken?: number;
  includeRoleOverheadTokens?: number;
  maxSectionTokens?: number;
  failOnUnknownModelLimit?: boolean;
}

export interface SectionBudgetResult {
  id: string;
  role: PromptRole;
  priority: PromptPriority;
  required: boolean;
  canTruncate: boolean;
  estimatedTokens: number;
  maxTokens?: number;
  minTokens?: number;
  source?: string;
  safePreview: string;
  status: BudgetStatus;
  findings: BudgetFinding[];
}

export interface BudgetFinding {
  severity: FindingSeverity;
  code: string;
  message: string;
  sectionId?: string;
}

export interface ContextBudgetResult {
  status: BudgetStatus;
  modelId: string;
  contextWindowTokens: number;
  reservedOutputTokens: number;
  usableInputTokens: number;
  estimatedInputTokens: number;
  remainingInputTokens: number;
  usageRatio: number;
  sections: SectionBudgetResult[];
  findings: BudgetFinding[];
}

export interface PackedPromptSection {
  id: string;
  role: PromptRole;
  content: string;
  estimatedTokens: number;
  action: "include" | "truncate" | "drop";
  reason: string;
}

export interface ContextPackResult {
  status: BudgetStatus;
  modelId: string;
  usableInputTokens: number;
  estimatedInputTokens: number;
  packedSections: PackedPromptSection[];
  findings: BudgetFinding[];
}

const DEFAULT_CHARS_PER_TOKEN = 4;
const DEFAULT_ROLE_OVERHEAD_TOKENS = 4;
const DEFAULT_WARNING_RATIO = 0.85;
const DEFAULT_HARD_LIMIT_RATIO = 1;
const SAFE_PREVIEW_LENGTH = 96;

export function estimateApproxTokens(text: string, charsPerToken = DEFAULT_CHARS_PER_TOKEN): number {
  if (!Number.isFinite(charsPerToken) || charsPerToken <= 0) {
    throw new Error("charsPerToken must be a positive number.");
  }

  const normalized = text.replace(/\s+/g, " ").trim();
  if (normalized.length === 0) return 0;

  const asciiWords = normalized.match(/[A-Za-z0-9_'-]+/g)?.length ?? 0;
  const cjkChars = normalized.match(/[\u3400-\u9fff\u3040-\u30ff\uac00-\ud7af]/g)?.length ?? 0;
  const emojiChars = normalized.match(/[\u{1f300}-\u{1faff}]/gu)?.length ?? 0;
  const punctuation = normalized.match(/[^\sA-Za-z0-9_'\-\u3400-\u9fff\u3040-\u30ff\uac00-\ud7af]/g)?.length ?? 0;
  const charEstimate = Math.ceil(normalized.length / charsPerToken);
  const wordEstimate = Math.ceil(asciiWords * 1.25 + cjkChars * 0.9 + emojiChars * 2 + punctuation * 0.3);

  return Math.max(1, charEstimate, wordEstimate);
}

export function createSafePreview(content: string, maxLength = SAFE_PREVIEW_LENGTH): string {
  const normalized = content.replace(/\s+/g, " ").trim();
  if (normalized.length <= maxLength) return normalized;
  return `${normalized.slice(0, Math.max(0, maxLength - 1)).trimEnd()}…`;
}

export function analyzeContextBudget(
  model: ModelContextProfile,
  sections: PromptSection[],
  policy: ContextBudgetPolicy = {}
): ContextBudgetResult {
  const findings: BudgetFinding[] = [];
  const contextWindowTokens = normalizePositiveInteger(model.contextWindowTokens, "contextWindowTokens");
  const reservedOutputTokens = normalizeNonNegativeInteger(
    policy.reservedOutputTokens ?? model.defaultReservedOutputTokens ?? 1024,
    "reservedOutputTokens"
  );
  const roleOverheadTokens = normalizeNonNegativeInteger(
    policy.includeRoleOverheadTokens ?? DEFAULT_ROLE_OVERHEAD_TOKENS,
    "includeRoleOverheadTokens"
  );
  const warningRatio = normalizeRatio(policy.warningRatio ?? DEFAULT_WARNING_RATIO, "warningRatio");
  const hardLimitRatio = normalizeRatio(policy.hardLimitRatio ?? DEFAULT_HARD_LIMIT_RATIO, "hardLimitRatio");

  if (reservedOutputTokens >= contextWindowTokens) {
    findings.push({
      severity: "blocker",
      code: "output_reserve_exceeds_context",
      message: `Reserved output tokens (${reservedOutputTokens}) leave no input room for model "${model.id}".`
    });
  }

  const profileInputLimit = model.maxInputTokens ?? contextWindowTokens - reservedOutputTokens;
  const usableInputTokens = Math.max(0, Math.min(profileInputLimit, contextWindowTokens - reservedOutputTokens));
  const sectionResults = sections.map((section) => analyzeSection(section, policy, roleOverheadTokens));
  const estimatedInputTokens = sectionResults.reduce((sum, section) => sum + section.estimatedTokens, 0);
  const remainingInputTokens = usableInputTokens - estimatedInputTokens;
  const usageRatio = usableInputTokens > 0 ? estimatedInputTokens / usableInputTokens : Number.POSITIVE_INFINITY;

  for (const section of sectionResults) {
    findings.push(...section.findings);
  }

  if (sections.length === 0) {
    findings.push({
      severity: "warn",
      code: "empty_prompt_sections",
      message: "No prompt sections were provided. Empty prompts usually indicate a wiring or fixture problem."
    });
  }

  if (estimatedInputTokens > usableInputTokens * hardLimitRatio) {
    findings.push({
      severity: "blocker",
      code: "input_budget_exceeded",
      message: `Estimated input (${estimatedInputTokens}) exceeds usable input budget (${usableInputTokens}).`
    });
  } else if (estimatedInputTokens > usableInputTokens * warningRatio) {
    findings.push({
      severity: "warn",
      code: "input_budget_near_limit",
      message: `Estimated input (${estimatedInputTokens}) is near the usable input budget (${usableInputTokens}).`
    });
  }

  const requiredTokens = sectionResults
    .filter((section) => section.required)
    .reduce((sum, section) => sum + section.estimatedTokens, 0);

  if (requiredTokens > usableInputTokens) {
    findings.push({
      severity: "blocker",
      code: "required_sections_exceed_budget",
      message: `Required sections alone are estimated at ${requiredTokens} tokens, above usable budget ${usableInputTokens}.`
    });
  }

  return {
    status: statusFromFindings(findings),
    modelId: model.id,
    contextWindowTokens,
    reservedOutputTokens,
    usableInputTokens,
    estimatedInputTokens,
    remainingInputTokens,
    usageRatio,
    sections: sectionResults,
    findings
  };
}

export function packPromptSections(
  model: ModelContextProfile,
  sections: PromptSection[],
  policy: ContextBudgetPolicy = {}
): ContextPackResult {
  const analysis = analyzeContextBudget(model, sections, policy);
  const budget = analysis.usableInputTokens;
  let used = 0;
  const sortedSections = [...sections].sort(comparePackOrder);
  const packedSections: PackedPromptSection[] = [];
  const findings: BudgetFinding[] = [...analysis.findings.filter((finding) => finding.code !== "input_budget_exceeded")];
  const charsPerToken = policy.estimatorCharsPerToken ?? DEFAULT_CHARS_PER_TOKEN;
  const roleOverheadTokens = policy.includeRoleOverheadTokens ?? DEFAULT_ROLE_OVERHEAD_TOKENS;

  for (const section of sortedSections) {
    const estimate = estimateSectionTokens(section, charsPerToken, roleOverheadTokens);
    const remaining = budget - used;
    const required = section.required === true || section.priority === "required";
    const canTruncate = section.canTruncate === true && !required;

    if (estimate <= remaining) {
      packedSections.push({
        id: section.id,
        role: section.role,
        content: section.content,
        estimatedTokens: estimate,
        action: "include",
        reason: "Section fits within remaining budget."
      });
      used += estimate;
      continue;
    }

    if (required) {
      packedSections.push({
        id: section.id,
        role: section.role,
        content: section.content,
        estimatedTokens: estimate,
        action: "include",
        reason: "Required section kept even though it exceeds remaining budget."
      });
      used += estimate;
      findings.push({
        severity: "blocker",
        code: "required_section_cannot_fit",
        sectionId: section.id,
        message: `Required section "${section.id}" does not fit within the remaining context budget.`
      });
      continue;
    }

    if (canTruncate && remaining > Math.max(16, section.minTokens ?? 0)) {
      const allowedContentTokens = Math.max(0, remaining - roleOverheadTokens);
      const truncated = truncateByApproxTokens(section.content, allowedContentTokens, charsPerToken);
      const truncatedEstimate = estimateSectionTokens({ ...section, content: truncated }, charsPerToken, roleOverheadTokens);
      packedSections.push({
        id: section.id,
        role: section.role,
        content: truncated,
        estimatedTokens: truncatedEstimate,
        action: "truncate",
        reason: "Section was optional and truncatable, so it was shortened to fit remaining budget."
      });
      used += truncatedEstimate;
      findings.push({
        severity: "warn",
        code: "section_truncated",
        sectionId: section.id,
        message: `Section "${section.id}" was truncated to fit the context budget.`
      });
      continue;
    }

    packedSections.push({
      id: section.id,
      role: section.role,
      content: "",
      estimatedTokens: 0,
      action: "drop",
      reason: "Optional section did not fit the remaining budget."
    });
    findings.push({
      severity: "warn",
      code: "section_dropped",
      sectionId: section.id,
      message: `Optional section "${section.id}" was dropped because it did not fit the context budget.`
    });
  }

  return {
    status: statusFromFindings(findings),
    modelId: model.id,
    usableInputTokens: budget,
    estimatedInputTokens: used,
    packedSections,
    findings
  };
}

export function formatMarkdownBudgetReport(result: ContextBudgetResult): string {
  const lines = [
    "# AI Context Budget Report",
    "",
    `Status: ${result.status}`,
    `Model: ${result.modelId}`,
    `Context window: ${result.contextWindowTokens}`,
    `Reserved output: ${result.reservedOutputTokens}`,
    `Usable input: ${result.usableInputTokens}`,
    `Estimated input: ${result.estimatedInputTokens}`,
    `Remaining input: ${result.remainingInputTokens}`,
    `Usage ratio: ${Number.isFinite(result.usageRatio) ? result.usageRatio.toFixed(3) : "infinite"}`,
    "",
    "## Sections",
    ""
  ];

  for (const section of result.sections) {
    lines.push(
      `- ${section.id} (${section.role}, ${section.priority}): ${section.estimatedTokens} tokens, ${section.status}`,
      `  Preview: ${section.safePreview || "(empty)"}`
    );
  }

  lines.push("", "## Findings", "");
  if (result.findings.length === 0) {
    lines.push("- No findings.");
  } else {
    for (const finding of result.findings) {
      const suffix = finding.sectionId ? ` (${finding.sectionId})` : "";
      lines.push(`- [${finding.severity}] ${finding.code}${suffix}: ${finding.message}`);
    }
  }

  return lines.join("\n");
}

export function createJsonBudgetReport(result: ContextBudgetResult): string {
  return JSON.stringify(result, null, 2);
}

export function getBudgetCliExitCode(result: ContextBudgetResult): number {
  return result.status === "fail" ? 1 : 0;
}

function analyzeSection(
  section: PromptSection,
  policy: ContextBudgetPolicy,
  roleOverheadTokens: number
): SectionBudgetResult {
  const findings: BudgetFinding[] = [];
  const priority = section.priority ?? (section.required ? "required" : "medium");
  const required = section.required === true || priority === "required";
  const canTruncate = section.canTruncate === true && !required;
  const estimatedTokens = estimateSectionTokens(
    section,
    policy.estimatorCharsPerToken ?? DEFAULT_CHARS_PER_TOKEN,
    roleOverheadTokens
  );

  if (!section.id.trim()) {
    findings.push({
      severity: "blocker",
      code: "missing_section_id",
      message: "A prompt section is missing an id."
    });
  }

  if (section.content.trim().length === 0) {
    findings.push({
      severity: required ? "blocker" : "warn",
      code: "empty_section_content",
      sectionId: section.id,
      message: `Section "${section.id}" is empty.`
    });
  }

  if (section.maxTokens !== undefined && estimatedTokens > section.maxTokens) {
    findings.push({
      severity: required ? "blocker" : "warn",
      code: "section_exceeds_declared_max",
      sectionId: section.id,
      message: `Section "${section.id}" is estimated at ${estimatedTokens} tokens, above declared max ${section.maxTokens}.`
    });
  }

  if (section.minTokens !== undefined && estimatedTokens < section.minTokens) {
    findings.push({
      severity: "warn",
      code: "section_below_declared_min",
      sectionId: section.id,
      message: `Section "${section.id}" is estimated at ${estimatedTokens} tokens, below declared min ${section.minTokens}.`
    });
  }

  if (policy.maxSectionTokens !== undefined && estimatedTokens > policy.maxSectionTokens) {
    findings.push({
      severity: required ? "blocker" : "warn",
      code: "section_exceeds_policy_max",
      sectionId: section.id,
      message: `Section "${section.id}" is estimated at ${estimatedTokens} tokens, above policy max ${policy.maxSectionTokens}.`
    });
  }

  return {
    id: section.id,
    role: section.role,
    priority,
    required,
    canTruncate,
    estimatedTokens,
    maxTokens: section.maxTokens,
    minTokens: section.minTokens,
    source: section.source,
    safePreview: createSafePreview(section.content),
    status: statusFromFindings(findings),
    findings
  };
}

function estimateSectionTokens(section: PromptSection, charsPerToken: number, roleOverheadTokens: number): number {
  return estimateApproxTokens(section.content, charsPerToken) + roleOverheadTokens;
}

function comparePackOrder(a: PromptSection, b: PromptSection): number {
  const priorityScore: Record<PromptPriority, number> = {
    required: 0,
    high: 1,
    medium: 2,
    low: 3
  };
  const aPriority = a.required ? "required" : a.priority ?? "medium";
  const bPriority = b.required ? "required" : b.priority ?? "medium";
  return priorityScore[aPriority] - priorityScore[bPriority];
}

function truncateByApproxTokens(text: string, maxTokens: number, charsPerToken: number): string {
  if (maxTokens <= 0) return "";
  const maxChars = Math.max(0, Math.floor(maxTokens * charsPerToken));
  if (text.length <= maxChars) return text;
  return `${text.slice(0, Math.max(0, maxChars - 1)).trimEnd()}…`;
}

function statusFromFindings(findings: BudgetFinding[]): BudgetStatus {
  if (findings.some((finding) => finding.severity === "blocker")) return "fail";
  if (findings.some((finding) => finding.severity === "warn")) return "warn";
  return "pass";
}

function normalizePositiveInteger(value: number, name: string): number {
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`${name} must be a positive number.`);
  }
  return Math.floor(value);
}

function normalizeNonNegativeInteger(value: number, name: string): number {
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`${name} must be a non-negative number.`);
  }
  return Math.floor(value);
}

function normalizeRatio(value: number, name: string): number {
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`${name} must be a positive number.`);
  }
  return value;
}
