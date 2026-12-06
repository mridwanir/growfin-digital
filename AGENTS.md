## Agent skills

### Roadmap, development rules, and release briefs

Product direction, numeric versioning (`vX.Y.Z`, no codenames), quality gates, and the release flow live in `docs/versioning.md`. The mandatory development SOP lives in `docs/aturan-pengembangan.md`. Both are written in Indonesian and bind every agent. Each release is executed from its brief `docs/v<MAJOR>.<MINOR>/agent-prompt-vX.Y.Z.md` against its design `docs/v<MAJOR>.<MINOR>/vX.Y.Z-design.md`. The current family is `v1.1` (`docs/v1.1/blueprint.md`). Verification is local-first: see `docs/menjalankan-lokal.md`. Never start a release whose design is not marked approved by the owner.

### Issue tracker

Issues and specs live as GitHub issues. See `docs/agents/issue-tracker.md`.

### Triage labels

Canonical roles: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context layout (`GLOSSARY.md` + `docs/adr/` at the repo root). See `docs/agents/domain.md`.

### Next.js docs

The installed `next` package bundles documentation in `node_modules/next/dist/docs/`. Consult it before writing or modifying Next.js routes, server actions, caching, or configuration.

### Coding standards

Consult `CODING_STANDARDS.md` before writing or modifying components, Server Actions, route handlers, Drizzle schemas, or client state.

### Testing standards

Consult `docs/TESTING_STANDARDS.md` before writing or modifying unit, integration, or browser component tests.

### Worktrees

Guidelines for creating, installing dependencies in, and cleaning up isolated Git worktrees for subagents. See `docs/agents/worktrees.md`.
