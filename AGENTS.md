## Agent skills

### Product blueprint, roadmap, and development rules

Read these before any work. They are written in Indonesian and bind every agent:

- `docs/blueprint.md`: the product blueprint, the single source of truth for product behavior. If code and blueprint disagree, the code is changed, unless the owner first updates the blueprint.
- `docs/roadmap.md`: release order, versioning rules (`vX.Y.Z`, no codenames), the decision log, and prohibited legacy patterns.
- `docs/findings.md`: the index of every development finding (`F-xx`). Record new findings there, never in the roadmap, in the same commit as the fix or the document that describes it.
- `docs/aturan-pengembangan.md`: the mandatory development SOP, including parallel-agent rules, quality gates, and the local-first release flow.

Each release is executed from its agent brief `docs/rilis/agent-prompt-vX.Y.Z.md` and its design `docs/rilis/vX.Y.Z-design.md`. Phase 0 of every brief is read-only and ends in a mandatory STOP. Never change code before the owner approves the Phase 0 report. Verification is local-first: see `docs/menjalankan-lokal.md`.

### Privacy

Any new personal data must follow `docs/retensi-data.md` and be recorded there in the same PR. The public privacy policy draft is `docs/kebijakan-privasi.md`.

### Issue tracker

Issues and specs live as GitHub issues. See `docs/agents/issue-tracker.md`.

### Triage labels

Canonical roles: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

`GLOSSARY.md` at the repo root maps product terms (Indonesian) to code terms. Architecture and product decisions are recorded in the decision log of `docs/roadmap.md`. See `docs/agents/domain.md`.

### Next.js docs

The installed `next` package bundles documentation in `node_modules/next/dist/docs/`. Consult it before writing or modifying Next.js routes, server actions, caching, or configuration.

### Coding standards

Consult `CODING_STANDARDS.md` before writing or modifying components, Server Actions, route handlers, Drizzle schemas, or client state.

### Testing standards

Consult `docs/TESTING_STANDARDS.md` before writing or modifying unit, integration, or browser component tests.

### Background research

`docs/research/` holds technical research notes. They are background only; some cite ADRs that were removed on 2026-12-10. The blueprint, roadmap, and coding standards override them.

### Worktrees

Guidelines for creating, installing dependencies in, and cleaning up isolated Git worktrees for subagents. See `docs/agents/worktrees.md`.
