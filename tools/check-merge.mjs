// Exercise the actual workflow body with in-memory event and API fixtures.
// This test runs only in unprivileged CI and never loads credentials.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const yaml = readFileSync(new URL('../.github/workflows/dependabot.yml', import.meta.url), 'utf8')
const script = yaml.split(/script: \|\r?\n/)[1]
assert(script && yaml.includes("workflow_run.conclusion == 'success'"))
const execute = new (async () => {}).constructor('context', 'github', 'core', 'setTimeout', script)
const checks = readFileSync(new URL('../.github/workflows/checks.yml', import.meta.url), 'utf8')
assert(checks.includes('types: [verified-dependency-merge]'))
async function test(change, expected, { remaining, refused = false } = {}) {
  const run = { id: 1, head_branch: 'dependabot/npm_and_yarn/web/a', head_sha: 'abc', path: '.github/workflows/checks.yml' }
  const repository = { id: 42, default_branch: 'main' }
  const pr = { number: 2, user: { login: 'dependabot[bot]' }, head: { repo: repository, ref: run.head_branch, sha: 'abc' } }
  const job = { name: 'Viewer CI', conclusion: 'success' }
  change(pr, job, run)
  let merged = false
  let dispatched = 0
  let warnings = 0
  let failures = 0
  const rest = {
    repos: {
      createDispatchEvent: async options => {
        assert(merged)
        assert.equal(options.event_type, 'verified-dependency-merge')
        dispatched++
      }
    },
    git: {
      getRef: async options => {
        assert.equal(options.ref, 'heads/' + pr.head.ref)
        assert.equal(dispatched, 1)
        if (!remaining) throw Object.assign(Error('gone'), { status: 404 })
        return { data: { object: { sha: remaining } } }
      }
    },
    actions: { listJobsForWorkflowRun: async () => ({ data: { jobs: [job] } }) },
    pulls: {
      list: async options => {
        assert.equal(options.base, 'main')
        assert.equal(options.state, 'open')
        return { data: [pr] }
      },
      merge: async options => {
        assert.equal(options.sha, 'abc')
        assert.equal(options.merge_method, 'squash')
        merged = !refused
        return { data: { merged } }
      }
    }
  }
  const core = { warning: () => warnings++, setFailed: () => failures++ }
  await execute({ repo: { owner: 'test' }, payload: { workflow_run: run, repository } }, { rest }, core, fn => fn())
  assert.equal(failures, Number(refused))
  assert.equal(dispatched, Number(expected))
  assert.equal(warnings, Number(remaining === 'abc'))
  assert.equal(merged, expected)
}
await test(() => {}, true)
await test(() => {}, true, { remaining: 'abc' })
await test(() => {}, true, { remaining: 'new-commit' })
await test(() => {}, false, { refused: true })
await test(pr => { pr.head.sha = 'changed' }, false)
await test(pr => { pr.head.repo = { id: 7 } }, false)
await test(pr => { pr.user.login = 'contributor' }, false)
await test(pr => { pr.draft = true }, false)
await test((pr, job) => { job.conclusion = 'failure' }, false)
await test((pr, job, run) => { run.path = 'other.yml' }, false)
console.log('Merge guard fixtures passed')
