# Domain Docs

How the engineering skills should consume this repo's domain documentation when exploring the codebase.

## Before exploring, read these

- **`docs/blueprint.md`**: the product blueprint (Indonesian). It defines required product behavior and overrides everything else except owner decisions.
- **`GLOSSARY.md`** at the repo root: product terms (Indonesian) mapped to the code terms used in `src/`.
- **`docs/roadmap.md` §4 (Log keputusan)**: every product and architecture decision. This repo does not use a `docs/adr/` folder; ADRs were retired on 2026-12-10.

## File structure

Single-context repo:

```
/
├── GLOSSARY.md
├── docs/
│   ├── blueprint.md
│   ├── roadmap.md          ← includes the decision log
│   └── rilis/              ← one design document per release
└── src/
```

## Use the glossary's vocabulary

When your output names a domain concept (in an issue title, a refactor proposal, a hypothesis, a test name), use the term as defined in `GLOSSARY.md`: the code term in code and tests, the product term in Indonesian documents and UI copy. Don't drift to synonyms the glossary explicitly avoids.

If the concept you need isn't in the glossary yet, that's a signal: either you're inventing language the project doesn't use (reconsider) or there's a real gap. Add the term to `GLOSSARY.md` before using it in code.

## Flag blueprint and decision conflicts

If your output contradicts the blueprint or a decision in the roadmap's decision log, surface it explicitly rather than silently overriding:

> _Contradicts blueprint §5.5 (no permanent deletion), but worth reopening because…_

Only the owner can change the blueprint or a recorded decision.
