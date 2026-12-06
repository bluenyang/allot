// Risk areas of the review skill (authentication and permissions, secrets, migrations, money and figures,
// anything irreversible) in this repository: a fix that touches one is reviewed again, never cleared by a proof.
export const RISK_PATHS = [
  /^apps\/api\/drizzle\//,
  /^apps\/api\/src\/db\//,
  /^apps\/api\/src\/auth[^/]*(?:\/.+)?$/,
  /^apps\/api\/src\/crypto\//,
  /^apps\/api\/src\/oauth[^/]*$/,
  /^apps\/api\/src\/app-login\.ts$/,
  // spec 024 plan 2: a module split into a folder of the same name (e.g. admin-routes/) stays a risk path
  /^apps\/api\/src\/(?:account-password|password-[^/]+|api-key-policy|keys|admin[^/]*|token-crypto)(?:\.ts|\/.+\.ts)$/,
  /^apps\/api\/src\/(?:outgo|fx-[^/]+)\.ts$/,
  // the session gate of /api, every write's rules and records, input validation, deletion; the MCP endpoint (review 1 F-4)
  /^apps\/api\/src\/(?:app|routes|ops|changes|proposals|validation|retention|state)(?:\.ts|\/.+\.ts)$/,
  /^apps\/api\/src\/mcp\//,
  // the start-up gate (master key, migrations, admin, key policy, RLS check), OIDC token checks, the figures a
  // proposal shows before it is confirmed, and the shell parser both guards depend on (review 2 R2-1, R2-2)
  /^apps\/api\/src\/(?:index|providers|preview)\.ts$/,
  /^scripts\/shell-words\.mjs$/,
  // the pure domain: every calculation of money, dates and figures (calc.ts was split by domain in spec 024 plan 2)
  /^packages\/core\/src\//,
  /^\.github\//,
  /^Dockerfile$/,
  /^docker\//,
  /^scripts\/(?:guard-|test-server\/)/,
  /^\.claude\//,
  /^\.agents\/harness\//,
  /^lefthook\.yml$/,
  /(?:^|\/)\.env/,
  // dependency pins, allowed build scripts, the gate and mark scripts (review 1 F-5)
  /^package\.json$/,
  // the workspace packages' manifests (spec 024): their dependencies and build scripts, e.g. the API bundle the image runs
  /^(?:apps|packages)\/[^/]+\/package\.json$/,
  /^pnpm-lock\.yaml$/,
  /^pnpm-workspace\.yaml$/,
]
// The default branch (AGENTS.md: master), local and on origin.
export const DEFAULT_REFS = ['refs/heads/master', 'refs/remotes/origin/master']
export const riskFiles = (files) => files.filter((f) => RISK_PATHS.some((r) => r.test(f)))
