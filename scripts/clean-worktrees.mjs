#!/usr/bin/env node

import { execSync, spawn } from 'node:child_process'
import { existsSync, rmSync } from 'node:fs'
import { rm } from 'node:fs/promises'
import { basename, resolve } from 'node:path'

const pattern = process.argv[2] || 'wt-'

function run(cmd) {
  try {
    return execSync(cmd, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
  } catch {
    return null
  }
}

const listOutput = run('git worktree list --porcelain')
if (!listOutput) {
  console.log('No git worktrees found.')
  process.exit(0)
}

const worktrees = []
let currentWorktree = null

for (const line of listOutput.split('\n')) {
  if (line.startsWith('worktree ')) {
    currentWorktree = { path: line.replace('worktree ', '').trim() }
    worktrees.push(currentWorktree)
  } else if (line.startsWith('branch ') && currentWorktree) {
    currentWorktree.branch = line.replace('branch ', '').trim()
  }
}

const currentCwd = resolve(process.cwd()).toLowerCase()
const targets = worktrees.filter(wt => {
  const normPath = resolve(wt.path).toLowerCase()
  if (normPath === currentCwd) return false
  const name = basename(wt.path)
  return name.includes(pattern)
})

if (targets.length === 0) {
  console.log(`No worktrees matching "${pattern}" found to clean up.`)
  process.exit(0)
}

console.log(`Cleaning up ${targets.length} worktree(s) matching "${pattern}"...`)

const gitCommonDir = run('git rev-parse --git-common-dir') || '.git'
const worktreesMetadataDir = resolve(gitCommonDir, 'worktrees')

// 1. Remove tracking metadata synchronously before touching directories on disk
for (const target of targets) {
  const name = basename(target.path)
  const metadataPath = resolve(worktreesMetadataDir, name)
  if (existsSync(metadataPath)) {
    rmSync(metadataPath, { force: true, recursive: true })
  }
}
run('git worktree prune')

function removeOnWindows(winPath) {
  return new Promise((resolvePromise, rejectPromise) => {
    const child = spawn('cmd.exe', ['/c', 'rd', '/s', '/q', winPath], {
      stdio: 'ignore',
    })
    child.on('error', rejectPromise)
    child.on('close', code => {
      if (code === 0) {
        resolvePromise()
      } else {
        rejectPromise(new Error(`rd exited with code ${code}`))
      }
    })
  })
}

async function deleteTargetDirectory(target) {
  const name = basename(target.path)
  const nativePath = resolve(target.path)
  console.log(`- Removing ${name} (${nativePath})...`)

  if (!existsSync(nativePath)) {
    console.log(`  ✓ Worktree removed`)
    return
  }

  try {
    if (process.platform === 'win32') {
      try {
        await removeOnWindows(nativePath)
      } catch {
        // Fall back to Node's recursive rm when cmd.exe rd fails on locked handles
      }
    }

    if (existsSync(nativePath)) {
      await rm(nativePath, { force: true, maxRetries: 5, recursive: true, retryDelay: 500 })
    }

    if (existsSync(nativePath)) {
      console.warn(`  ! Could not fully remove directory: ${nativePath}`)
    } else {
      console.log(`  ✓ Directory deleted`)
    }
  } catch (err) {
    console.warn(`  ! Could not fully remove directory: ${err.message}`)
  }
}

// 2. Delete all target directories concurrently
await Promise.all(targets.map(target => deleteTargetDirectory(target)))

run('git worktree prune')
console.log('Worktree cleanup complete.')
