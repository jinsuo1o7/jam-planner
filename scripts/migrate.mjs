import { spawnSync } from 'node:child_process'

/**
 * 배포 마이그레이션 실행기.
 *
 * `prisma migrate deploy` 를 그냥 부르면 Neon/Supabase 같은 커넥션 풀러 뒤에서
 * advisory lock 획득에 실패한다 (PgBouncer transaction 모드에서는 세션 단위 락이
 * 유지되지 않는다):
 *
 *   Timed out trying to acquire a postgres advisory lock (SELECT pg_advisory_lock(...))
 *
 * 락은 여러 배포가 동시에 마이그레이션하는 것을 막기 위한 것이고, Vercel 빌드는
 * 순차적이라 없어도 안전하다. 그래서 껐다.
 *
 * 환경 변수로 빼지 않고 여기서 설정하는 이유: 변수를 하나 더 요구하면 배포마다
 * 잊혀지고, 잊히면 빌드가 깨진다 (이 프로젝트에서 이미 두 번 겪었다).
 * 플랫폼별 인라인 env 문법 차이(Windows cmd vs sh)도 이렇게 하면 신경 쓸 필요가 없다.
 */
const result = spawnSync('npx', ['prisma', 'migrate', 'deploy'], {
  stdio: 'inherit',
  shell: true,
  env: { ...process.env, PRISMA_SCHEMA_DISABLE_ADVISORY_LOCK: 'true' },
})

process.exit(result.status ?? 1)
