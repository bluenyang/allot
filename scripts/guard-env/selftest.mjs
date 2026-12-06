/** The self-test of guard-env.mjs (node scripts/guard-env.mjs --test): `refuse` is the guard's decision function. */
export function selfTest(refuse) {
  const cases = [
    ['docker compose -f docker/compose.dev.yaml up -d --build -V --wait', false],
    [
      'docker compose -f docker/compose.dev.yaml -f .loctx/reports/0.1.1/test/compose.rls.yaml up -d api',
      false,
    ],
    ['docker compose -f docker/compose.dev.yaml exec -T api pnpm db:seed', false],
    [
      'docker compose -f docker/compose.yaml --env-file docker/.env.example config --no-env-resolution',
      false,
    ],
    ['docker compose -f docker/compose.yaml up -d', true],
    ['docker compose up -d', true],
    ['docker compose -f docker/compose.yaml --env-file docker/.env.example config > out.log', true],
    ['docker-compose -f docker/compose.yaml config', true],
    ['cat docker/.env', true],
    ['grep SECRET docker/.env', true],
    ['set -a; . docker/.env; set +a', true],
    ['set -a; . docker/.env.dev; set +a', false],
    ['source .env', true],
    ['grep -E "^(ADMIN_EMAIL)=" docker/.env.dev', false],
    ['cat docker/.env.example', false],
    ['git status', false],
    ['pnpm typecheck', false],
    ['docker inspect -f "{{.State.Status}}" allot-rc', false],
    ['docker rm -f allot-rc', false],
    ['docker logs -f allot-rc', false],
    [
      'docker compose -f docker/compose.dev.yaml ps && docker inspect -f x c && docker rm -f c',
      false,
    ],
    ['docker compose -f docker/compose.dev.yaml up -d && docker compose up -d', true],
    ['docker rm -f c && docker compose -f docker/compose.yaml up -d', true],
    ['sudo docker compose up -d', true],
    ['sh -c "docker compose up -d"', true],
    ['docker compose logs -f api', true],
    // recursive searches over a folder that holds env files (audit rc.3 F-4); run from the repository root
    ['grep -rn SECRET docker/', true],
    ['grep -R SECRET docker', true],
    ['grep --recursive SECRET docker', true],
    ['grep -r SECRET .', true],
    ['grep -r SECRET', true],
    ['grep -rn -e SECRET docker', true],
    ['rg SECRET docker', false], // rg skips dotfiles by default (retro review T-4)
    ['rg -n SECRET', false],
    ['rg --hidden SECRET docker', true],
    ['rg -. SECRET docker', true],
    ['rg -uu SECRET docker', true],
    ['rg -u -u SECRET docker', true],
    ['rg -u SECRET docker', false],
    ['rg --hidden -g !.env* SECRET docker', false],
    ['grep -r SECRET src docker', true],
    ['cd x && grep -rl SECRET docker/ | head', true],
    ["grep -rn --include='*.yaml' SECRET docker", false],
    ["grep -rn --include='*' SECRET docker", true],
    ["grep -rn --exclude='.env*' SECRET docker/", false],
    ['grep -rn --exclude=.env* SECRET docker/', false],
    ["grep -rn --exclude '.env*' SECRET docker/", false],
    ["rg -g '!.env*' SECRET docker", false],
    ["rg --glob '!.env*' SECRET docker", false],
    ['rg --glob=!.env* SECRET docker', false],
    ['grep -rn "$X" docker --exclude=*.md', true],
    ['grep -rn SECRET "$DIR"', true],
    // a named non-env file, or folders without env files, stay allowed
    ['grep -n SECRET docker/compose.yaml', false],
    ['grep SECRET docker', false],
    ['grep -rn SECRET src/ server/ tests/', false],
    ['grep -r SECRET */', true], // the shell expands it (retro review T-1)
    ['grep -r SECRET {docker,src}', true],
    ['grep -r SECRET ~/x/docker', true],
    ['grep -r SECRET d?cker', true],
    ['grep -r --exclude=.env* SECRET */', false],
    ['rg -n SECRET src server', false],
    ['grep -rn docker src', false],
    ['grep -r -e docker -- src', false],
  ]
  let bad = 0
  for (const [c, want] of cases) {
    const got = refuse(c) !== null
    if (got !== want) bad++
    console.log(`${got === want ? 'ok  ' : 'FAIL'} ${want ? 'block' : 'allow'}  ${c}`)
  }
  console.log(bad ? `${bad} FAILED` : 'all ok')
  process.exit(bad ? 1 : 0)
}
