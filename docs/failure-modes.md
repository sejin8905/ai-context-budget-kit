# Failure Modes

## Approximate Tokens Are Not Exact

This kit does not use provider-specific tokenizers. Actual token usage can differ by model, language, punctuation, code, emoji, and provider implementation.

Use this kit as a local budget gate, then compare with provider usage metadata in production.

## Required Sections Can Still Be Too Large

The packer keeps required sections even when they exceed the remaining budget. It returns a blocker finding instead of silently dropping them.

## Optional Context Can Be Dropped

Low-priority optional context may be dropped. This is useful for keeping a request within budget, but it can change answer quality.

## Truncation Can Remove Important Details

Optional truncation is mechanical. Review your own prompts and retrieval chunks before relying on truncation for important workflows.

## Provider Limits Can Change

Model context windows, output limits, tokenizer behavior, and pricing can change over time. Keep your model profiles current.

## Safe Preview Is Not Redaction

Safe preview limits length, but it is not a privacy or DLP system. Do not log sensitive prompt content unless your own app policy allows it.
