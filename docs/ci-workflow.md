# CI Workflow

This kit includes a GitHub Actions reference workflow:

```text
.github/workflows/context-budget.yml
```

It runs:

- install
- tests
- typecheck
- build
- passing CLI fixture
- intentionally failing CLI fixture

Use it as a starting point if you want prompt budget fixtures checked before merging prompt or RAG changes.
