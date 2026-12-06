import assert from 'node:assert/strict'
import { test } from 'node:test'

// @ts-expect-error plain .mjs without types
import { riskFiles } from '../../scripts/guard-review.mjs'

test('riskFiles: the session gate, the MCP endpoint, the write rules and the dependency files (review 1 F-4, F-5)', () => {
  const risky = [
    'apps/api/src/app.ts',
    'apps/api/src/mcp/index.ts',
    'apps/api/src/mcp/guard.ts',
    'apps/api/src/mcp/limiter.ts',
    'apps/api/src/routes.ts',
    'apps/api/src/ops.ts',
    'apps/api/src/validation.ts',
    'apps/api/src/auth.ts',
    // the auth.ts modules and the guard modules (area G of spec 024 plan 2)
    'apps/api/src/auth/origins.ts',
    'scripts/guard-review/hook.mjs',
    'scripts/guard-env/search-args.mjs',
    'apps/api/drizzle/0001.sql',
    'packages/core/src/calc.ts',
    // spec 024 plan 2: split modules and the core domain folders
    'packages/core/src/distribution/outgo-plan.ts',
    'packages/core/src/flow/mf-boxes.ts',
    'apps/api/src/ops/resources.ts',
    'apps/api/src/validation/income.ts',
    'apps/api/src/changes/revert.ts',
    'apps/api/src/proposals/decide.ts',
    'apps/api/src/admin-routes/users.ts',
    'package.json',
    'apps/api/package.json',
    'apps/web/package.json',
    'packages/core/package.json',
    'pnpm-lock.yaml',
    'pnpm-workspace.yaml',
    // review 2 R2-1, R2-2
    'apps/api/src/index.ts',
    'apps/api/src/providers.ts',
    'apps/api/src/preview.ts',
    'scripts/shell-words.mjs',
  ]
  const plain = [
    'apps/api/src/docs.ts',
    'apps/api/src/messages/ko.ts',
    'apps/web/src/features/flow/useFlow.ts',
    'src/pages/A.vue',
    'docs/ROADMAP.md',
    'tests/e2e/a.spec.ts',
  ]
  assert.deepEqual(riskFiles([...risky, ...plain]), risky)
})
