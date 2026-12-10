# Agent worktree conventions

Guidelines for multi-agent workflows using isolated Git worktrees.

## Creation and setup

When creating an isolated worktree for an implementer subagent:

1. Create the worktree from the base integration branch:

   ```bash
   git worktree add -b feat/ticket-<N> ../wt-ticket-<N> <base-branch>
   ```

2. Install dependencies inside the worktree:

   ```bash
   pnpm install
   ```

   Standard `pnpm install` executes the `prepare` lifecycle hook (`simple-git-hooks`) only. Agent skills are **not** synchronized on install (decision D-29): run `pnpm skills:sync` deliberately when a worktree needs the skills in `.agents/skills` (such as `tdd`, `code-review`, `drizzle`, `diagnosing-bugs`).

   `pnpm skills:sync` may move `skills-lock.json` to newer upstream commits. Review that diff like any third-party code before committing it; otherwise restore it with `git restore skills-lock.json`.

   Do not use `--ignore-scripts`: it also skips the Git hooks.

3. Follow isolated worktree path and shell quoting rules:

   - **Use absolute paths for file tools.** File tools (`read`, `edit`, `write`, `grep`, `glob`) resolve relative paths against the parent session working directory, not a bash subshell `cd` directory. Isolated worktree subagents must pass `<worktree-abs-path>/...` to every file tool call.
   - **Quote Next.js route group paths in bash.** Single-quote paths that contain `(group)` segments, such as `'src/app/(marketing)'`, so the shell does not interpret parentheses as subshell syntax.
   - **Resolve installed packages through `node_modules/.pnpm/`.** pnpm stores actual installed packages under `node_modules/.pnpm/<pkg>@*/node_modules/...`, so inspecting installed dependencies with file tools requires resolving through `node_modules/.pnpm/` or running `node -e "console.log(require.resolve('<pkg>'))"`.

## Teardown and cleanup

On Windows and environments with nested `node_modules`, synchronous directory removal (`git worktree remove --force ../wt-ticket-<N>`) can time out when file handles are held by background watchers or language servers.

Use the repo cleanup script:

```bash
pnpm run worktrees:clean [pattern]
```

Or manually decouple git tracking removal from disk deletion:

1. Prune git references first (instantaneous):

   ```bash
   rm -rf .git/worktrees/wt-*
   git worktree prune
   ```

2. Delete the on-disk directory:
   ```bash
   # Windows (CMD)
   cmd.exe /c "rd /s /q ..\wt-ticket-<N>"

   # Unix
   rm -rf ../wt-ticket-<N>
   ```
