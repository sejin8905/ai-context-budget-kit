# Context Budget Design

AI prompts are usually assembled from multiple parts:

- system instructions
- developer rules
- user input
- retrieved context
- examples
- tool results
- prior assistant messages

If these parts are joined without a budget check, the request can exceed the model context window or leave too little room for output.

This kit uses three simple ideas:

1. Reserve output space first.
2. Estimate each section separately.
3. Keep required and high-priority sections before optional sections.

## Section Priority

- `required`: must be kept; failure if it cannot fit
- `high`: important task or instruction content
- `medium`: useful context
- `low`: nice-to-have context or examples

## Truncation

Only optional sections with `canTruncate: true` are truncated.

Required sections are never truncated by the packer because silently shortening instructions can be riskier than failing the check.

## Safe Reports

Reports use short safe previews rather than dumping full raw content. This is intentional because prompt sections can contain user data or private context.
