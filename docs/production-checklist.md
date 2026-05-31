# Production Checklist

- Replace demo model profiles with real model limits.
- Compare approximate estimates with provider usage metadata.
- Decide how much output space to reserve per workflow.
- Mark system/developer instructions as required.
- Mark retrieved context as truncatable only when safe.
- Keep user-specific and private data boundaries in your own code.
- Do not treat safe previews as full redaction.
- Add provider-specific tokenizer checks if exact limits matter.
- Add monitoring for rejected or truncated requests.
- Review packed prompts before sending them to real users.
- Do not use this kit as a compliance or privacy guarantee.
