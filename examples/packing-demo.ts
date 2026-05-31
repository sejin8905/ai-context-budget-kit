import { packPromptSections } from "../src/index.js";

const packed = packPromptSections(
  {
    id: "demo-compact",
    contextWindowTokens: 700,
    defaultReservedOutputTokens: 160
  },
  [
    {
      id: "system",
      role: "system",
      required: true,
      priority: "required",
      content: "Follow the output contract and cite only provided notes."
    },
    {
      id: "task",
      role: "user",
      priority: "high",
      content: "Create a concise customer support summary."
    },
    {
      id: "retrieved-long",
      role: "retrieved_context",
      priority: "medium",
      canTruncate: true,
      content: "Long retrieved note. ".repeat(300)
    },
    {
      id: "nice-to-have",
      role: "retrieved_context",
      priority: "low",
      content: "Optional examples. ".repeat(100)
    }
  ]
);

console.log(JSON.stringify(packed, null, 2));
