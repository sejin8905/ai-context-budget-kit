# AI Context Budget Kit

Free TypeScript starter kit for AI prompt context budgets, section packing, trim plans, and safe reports.

Use it before sending a prompt to a model when you want to check whether system instructions, user text, retrieved context, examples, and reserved output space can fit inside a model context window.

This is source code, not a hosted SaaS, exact tokenizer, or model provider gateway.

## What This Helps You Build

- Estimate prompt section size before model calls
- Reserve output tokens before filling the context window
- Warn when a prompt is close to the usable input budget
- Fail when required sections exceed the budget
- Prioritize required, high, medium, and low sections
- Truncate optional sections when possible
- Drop low-priority optional sections when needed
- Generate safe reports without dumping full prompt text
- Run local CLI checks against prompt budget fixtures

## What's Included

- Approximate token estimator
- Context budget analyzer
- Prompt section packer
- Required section checks
- Per-section min/max checks
- Reserved output budget checks
- Safe preview helper
- Markdown and JSON budget reports
- CLI checker
- Passing, packing, and failing demos
- Next.js route reference
- Vitest test suite
- GitHub Actions workflow reference
- Buyer checklist, package contents, MIT license, and free-product refund note

## What This Is Not

- Not an exact tokenizer
- Not a replacement for provider-native token counters
- Not a hosted prompt-management system
- Not a provider SDK wrapper
- Not a guarantee that a model call will fit every provider API
- Not a production compliance, privacy, or cost-control system

## Quickstart

```bash
npm install
npm test
npm run dev
```

Run the packing demo:

```bash
npm run demo:pack
```

Run CLI examples:

```bash
npm run cli:pass
npm run cli:fail
```

The failing CLI fixture should exit with code `1`.

## Basic Usage

```ts
import { analyzeContextBudget } from "ai-context-budget-kit";

const result = analyzeContextBudget(
  {
    id: "demo-32k",
    contextWindowTokens: 32000,
    defaultReservedOutputTokens: 2000
  },
  [
    {
      id: "system",
      role: "system",
      required: true,
      content: "Follow the output contract exactly."
    },
    {
      id: "retrieved-context",
      role: "retrieved_context",
      priority: "medium",
      canTruncate: true,
      content: "Long retrieved context..."
    }
  ]
);
```

## Token Estimate Warning

This kit uses an approximate local estimator. It is useful for app-side budget checks, fixture checks, and early prompt packing, but it is not a provider-specific tokenizer.

For production calls, compare this starter against the tokenizer or usage metadata from your chosen provider.

## Good For

- Summarization prompts
- Classification prompts
- Extraction prompts
- RAG context packing
- Repeated non-streaming AI tasks
- Local CI checks before prompt changes ship

## Be Careful With

- Streaming chat
- Long-lived personalized memory
- Agent loops
- Provider-specific tokenizer rules
- Compliance-sensitive data
- Prompts where exact provider token counts are required

## Created By

ArchiNode
