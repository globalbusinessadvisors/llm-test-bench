# SDK provider model identifiers

The SDK benchmark and comparison validator accepts nonempty identifiers made of ASCII
letters, digits, underscore, hyphen and period, optionally separated by nonempty
namespace (`/`) or tag (`:`) segments.

Examples: `gpt-4`, `meta-llama/Llama-2-70b-chat-hf`, `llama3.2:3b`,
and `namespace/model:tag`. This matches the namespaced Together examples in
[PROVIDERS.md](../PROVIDERS.md). Empty identifiers or segments, whitespace and shell
metacharacters remain rejected. Validation does not prove a model exists, is enabled,
or is available from a provider; no API credentials or remote inference are used by
the regression suite.

Run `npm test -- tests/model-identifiers.test.ts`, `npm run build:all`, then
`node scripts/probe-model-identifiers.mjs .` for the exported built SDK probe.
The frozen probe has five compatibility cases and twelve preservation anchors.

The bounded evaluator is:
`node scripts/evaluate-model-identifiers.mjs ROOT BASELINE_SHA CANDIDATE_SHA TOOLS OUTPUT`.
Both revisions use identical lockfile, test and probe bytes, command budgets and unchanged
coverage/security gates. Nonzero checks, timeouts, lost passing assertions or altered
skips reject promotion. Signed replay and inverse parent source are retained. A successful
evaluator process may record a rejected candidate, not a successful promotion.

For isolated built checkouts, reproduce the five alternating 100000-call trials:
`node scripts/benchmark-model-identifiers.mjs BASELINE_ROOT CANDIDATE_ROOT OUTPUT`.
This is validator throughput only; not CLI, provider, model efficacy or production latency.
No LLM calls, deployment, package publishing, or new persistence layer is part of this fix.
