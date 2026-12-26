// Exercise the actual workflow body with in-memory event and API fixtures.
// This test runs only in unprivileged CI and never loads credentials.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const yaml = readFileSync(new URL('../.github/workflows/dependabot.yml', import.meta.url), 'utf8')
const script = yaml.split(/script: \|\r?\n/)[1]
assert(script && yaml.includes("workflow_run.conclusion == 'success'"))
const execute = new (async () => {}).constructor('context', 'github', 'core', script)
async function test(change, expected) {
  const run = { id: 1, head_branch: 'dependabot/npm_and_yarn/web/a', head_sha: 'abc', path: '.github/workflows/checks.yml' }
  const repository = { id: 42, default_branch: 'main' }
  const pr = { number: 2, user: { login: 'dependabot[bot]' }, head: { repo: repository, ref: run.head_branch, sha: 'abc' } }
  const job = { name: 'Viewer CI', conclusion: 'success' }
  change(pr, job, run)
  let merged = false
  const rest = {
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
        merged = true
        return { data: { merged: true } }
      }
    }
  }
  await execute({ repo: { owner: 'test' }, payload: { workflow_run: run, repository } }, { rest }, { setFailed: assert.fail })
  assert.equal(merged, expected)
}
await test(() => {}, true)
await test(pr => { pr.head.sha = 'changed' }, false)
await test(pr => { pr.head.repo = { id: 7 } }, false)
await test(pr => { pr.user.login = 'contributor' }, false)
await test(pr => { pr.draft = true }, false)
await test((pr, job) => { job.conclusion = 'failure' }, false)
await test((pr, job, run) => { run.path = 'other.yml' }, false)
console.log('Merge guard fixtures passed')
