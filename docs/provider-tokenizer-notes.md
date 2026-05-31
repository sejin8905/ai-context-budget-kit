# Provider Tokenizer Notes

This kit intentionally avoids provider-specific tokenizer dependencies.

That keeps the starter small and runnable without API keys, but it also means counts are approximate.

## Use This Kit For

- local fixture checks
- obvious over-budget detection
- prompt section accounting
- CI checks around prompt assembly
- early RAG context packing

## Add Provider-Specific Counting When

- you are close to the context limit
- your prompts contain lots of code or symbols
- your prompts contain many languages
- your app has strict failure requirements
- provider billing accuracy matters

## Safe Wording

Use "approximate budget check" rather than "exact token counter" unless you add and verify provider-specific tokenizer logic.
