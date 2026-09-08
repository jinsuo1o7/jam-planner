# 기기 간 신원 이어받기 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 로그인 없이도 같은 사람이 다른 기기에서 자기 참여를 이어받게 하고, 이름·포지션으로 신원을 판정해 중복 참여자를 원천 차단한다.

**Architecture:** `Participant` 에 `position` 과 신원 키 두 개(`nameKey`/`positionKey`)를 두고 `@@unique([plannerId, nameKey, positionKey])` 로 중복을 DB 에서 막는다. 참여 흐름은 "이름 바꾸기 / 새로 참여 / 이어받기" 세 함수로 갈라지고, 중복 판정은 사전 조회가 아니라 유일 제약 위반(`P2002`)으로 한다. 다른 기기에서는 이름을 다시 입력하지 않고 이미 참여한 사람 칩을 탭해 이어받는다.

**Tech Stack:** Next.js 16.2.12 (App Router, Server Actions) · React 19 · Prisma + PostgreSQL 17 · Zod · Tailwind v4 + shadcn/ui · Vitest (이 계획에서 신규 도입, Task 1)

**설계 문서:** `docs/superpowers/specs/2026-07-30-cross-device-identity-design.md`

## 절대 규칙 — DB 는 로컬만 쓴다

**`.env` 의 `DATABASE_URL` 은 원격 Neon(실서비스) DB 를 가리킨다.** 이 계획의 마이그레이션은 행을
삭제하므로 Neon 에 닿으면 안 된다. 되돌릴 수 없다.

- 모든 Prisma·DB 명령에 로컬 오버라이드를 붙인다:
  `DATABASE_URL='postgresql://jam:jam_local_dev@localhost:5432/jam_planner?schema=public'`
- **`npm run build` 는 쓰지 않는다.** 그 스크립트는 `node scripts/migrate.mjs && next build` 이고
  `migrate.mjs` 는 `prisma migrate deploy` 다 — 빌드만 돌려도 마이그레이션이 적용된다.
  이 계획의 모든 빌드 검증은 `npx next build` 를 직접 부른다.
- **`next dev` 서버도 마찬가지다.** 이미 떠 있는 dev 서버를 재사용하지 말 것 — 오버라이드 없이
  시작된 서버는 Neon 에 붙어 있고, 화면에서 방을 하나 만들면 그대로 실서비스에 행이 생긴다.
  (실제로 이 계획을 진행하다 Task 3 에서 프로덕션에 테스트 방이 만들어졌다.)
  반드시 아래처럼 띄우고, **띄운 뒤 어느 DB 를 보는지 확인한다**:
  ```bash
  DATABASE_URL="$LOCAL_DB" npm run dev
  # 로컬에만 있는 시드 방이 보이면 로컬이다. 200 이어야 한다.
  curl -s -o /dev/null -w '%{http_code}\n' http://localhost:3001/planner/demo-jam01
  ```
  Next 는 이미 `process.env` 에 있는 값을 `.env` 로 덮지 않으므로 인라인 오버라이드가 이긴다.
  그래도 추측하지 말고 위 확인을 거친다.
- Neon 적용은 이 계획의 범위가 아니다. 로컬 검증이 끝난 뒤 백업을 뜨고 따로 결정한다.

## Global Constraints

- **Next.js 16 규칙** — `params`/`searchParams` 는 Promise 이므로 반드시 `await`. `AGENTS.md` 지시대로 애매하면 `node_modules/next/dist/docs/` 를 먼저 읽는다.
- **`server-only` 경계** — `lib/participant.ts`, `lib/guest.ts`, `lib/queries/*` 는 `import 'server-only'` 를 유지한다. 클라이언트 컴포넌트가 쓸 순수 헬퍼는 `lib/identity.ts`(server-only 없음)에 둔다.
- **정규화 규칙 일치** — 애플리케이션 `identityKeyOf` = `trim → 연속 공백 1칸 → 소문자화`. SQL 은 같은 결과를 내야 하는데, **`\s` 만으로는 어긋난다.** 실측 결과 Postgres 의 `\s` 는 U+3000(전각 공백)은 잡지만 **U+00A0(줄바꿈 없는 공백)은 잡지 않고**, JavaScript 의 `\s` 는 둘 다 잡는다. 그래서 SQL 은 반드시 `btrim(regexp_replace(translate(v, U&'\00A0', ' '), '\s+', ' ', 'g'))` 형태로 U+00A0 을 먼저 치환해야 한다. 이 처리를 빼면 U+00A0 이 섞인 기존 이름의 신원 키가 JS 가 만드는 키와 달라져, 그 사람은 다른 기기에서 자기 참여를 영원히 찾을 수 없다.
- **주석 톤은 기존 코드베이스를 따른다** — 주석과 JSDoc 은 평서형 한다체다(`정리한다`, `쓸 수 없다`). 아래 "한국어 UI 문구" 제약은 **화면에 보이는 문자열에만** 적용된다.
- **별칭 표는 게이트 전용** — 괄호 분해 여부만 판단한다. 저장 값은 괄호 안 원문을 유지한다. `"일렉기타"` 를 `"기타"` 로 접으면 서로 다른 두 사람이 합쳐진다.
- **포지션 미입력** = `position` 이 `NULL`, `positionKey` 가 `''`. 방마다 하나만 존재할 수 있다.
- **한국어 UI 문구** — 기존 톤을 따른다: 반말 아님, "~해요/~예요", 오류는 다음 행동을 알려준다.
- **커밋 메시지** 는 한국어, `feat:`/`fix:`/`docs:`/`refactor:` 접두어. 본문에 "왜"를 적는다.
- **검증 명령** — `npm run typecheck`, `npm run lint`, `npx next build`, `npx vitest run`.

## File Structure

**신규**

| 파일 | 책임 |
| --- | --- |
| `lib/identity.ts` | 순수 규칙 — `normalizeName`, `identityKeyOf`, `participantLabel`, `POSITION_CHIPS`, `splitLegacyName`. server-only 아님 |
| `lib/identity.test.ts` | 위 규칙의 단위 테스트 |
| `prisma/migrations/<ts>_add_participant_position/migration.sql` | 컬럼 추가 → 괄호 분해 → 키 계산 → 중복 삭제 → 유일 제약 |
| `components/planner/PositionPicker.tsx` | 포지션 칩 + 직접 입력. `JoinForm` 이 커지는 것을 막는다 |
| ~~`components/planner/ClaimList.tsx`~~ | ~~이어받기 칩 목록~~ — **Task 5 폐기로 만들지 않는다** |
| `vitest.config.ts` | `@/` 별칭만 설정 |

**수정**

| 파일 | 변경 |
| --- | --- |
| `prisma/schema.prisma` | `Participant.position`/`nameKey`/`positionKey` + `@@unique`, 신원 주석 갱신 |
| `lib/participant.ts` | `ensureParticipation` → `renameParticipation`/`startParticipation`/`adoptParticipation`. `normalizeName` 은 `lib/identity.ts` 로 이동 |
| `lib/actions/participant.ts` | `JoinResult` 를 `status` 3갈래로, `claimParticipation` 액션 추가 |
| `lib/validation/participant.ts` | `position` 필드, `claimParticipationSchema` |
| `lib/queries/planner.ts` | ~~`listParticipantNames` → `listParticipants`(+position)~~ — Task 5 폐기로 개명하지 않는다. 관리 화면 전용이 되었고 호출부가 권한을 먼저 판정한다. 죽은 `findParticipant` 삭제는 유효 |
| `lib/queries/availability.ts` | `ResultData.participants` 에 `position` |
| `lib/queries/song.ts` / `message.ts` | `proposer`/`author` 를 `participantLabel` 로 |
| `components/planner/JoinForm.tsx` | 포지션 입력, `needs-claim` 되묻기, 이름 칸 설명 수정 |
| `components/planner/ParticipationPanel.tsx` | ~~`ClaimList` 배치~~(Task 5 폐기), position 전달 |
| `components/planner/ManagePanel.tsx` | 명단에 포지션 |
| `components/schedule/SlotDetail.tsx` | 결과 칩에 포지션 |
| `app/planner/[id]/(board)/page.tsx` | 이어받기 목록 조회, position 전달 |
| `app/planner/[id]/manage/page.tsx` | 권한을 먼저 판정하고 관리자일 때만 명단을 조회한다 (비관리자에게도 명단이 RSC 페이로드로 나가던 것을 막음) |
| `prisma/seed.mts` | 포지션 부여 + 마이그레이션 검증용 레거시 이름 |
| `package.json` | `vitest` devDependency, `test` 스크립트 |

**왜 `lib/identity.ts` 인가 (설계 문서와 다른 점).** 설계 문서는 `POSITION_CHIPS`/`splitLegacyName` 을 `lib/position.ts` 에, `identityKeyOf`/`participantLabel` 을 `lib/participant.ts` 에 두는 것으로 적었다. 그대로 하면 `splitLegacyName` 이 `identityKeyOf` 를 필요로 하므로 `position.ts` 가 server-only 인 `participant.ts` 를 import 하게 되고, 클라이언트 폼에서 `POSITION_CHIPS` 를 쓸 수 없다. 세 헬퍼는 모두 "표시와 판정 규칙"이라는 한 책임이므로 server-only 없는 한 파일로 모은다.

---

### Task 1: 신원·포지션 규칙 (`lib/identity.ts`) + Vitest 도입

이 프로젝트에는 테스트 러너가 없다. 여기서만 도입한다. **마이그레이션이 `splitLegacyName`/`identityKeyOf` 의 정확성에 근거해 행을 삭제**하기 때문이다. 정규식이 한 글자 틀리면 엉뚱한 행이 지워지고, 그 위험은 브라우저 확인으로 덮을 수 없다. UI·DB 동작은 계속 브라우저로 검증한다.

**Files:**
- Create: `lib/identity.ts`
- Create: `lib/identity.test.ts`
- Create: `vitest.config.ts`
- Modify: `package.json`

**Interfaces:**
- Consumes: 없음 (순수 함수)
- Produces:
  - `normalizeName(name: string): string`
  - `identityKeyOf(value: string | null | undefined): string`
  - `participantLabel(p: { name: string; position: string | null }): string`
  - `POSITION_CHIPS: readonly ['보컬','기타','베이스','드럼','키보드']`
  - `splitLegacyName(raw: string): { name: string; position: string | null }`

- [ ] **Step 1: Vitest 설치와 스크립트 추가**

```bash
npm install -D vitest
```

`package.json` 의 `scripts` 에 추가 (기존 항목은 그대로):

```json
    "test": "vitest run",
```

- [ ] **Step 2: `vitest.config.ts` 작성**

`@/` 별칭만 맞춘다. `lib/identity.ts` 는 순수 함수라 DOM 환경이 필요 없다.

```ts
import { defineConfig } from 'vitest/config'
import { fileURLToPath } from 'node:url'

export default defineConfig({
  resolve: {
    alias: { '@': fileURLToPath(new URL('.', import.meta.url)) },
  },
  test: {
    include: ['lib/**/*.test.ts'],
  },
})
```

- [ ] **Step 3: 실패하는 테스트 작성**

`lib/identity.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import {
  identityKeyOf,
  normalizeName,
  participantLabel,
  splitLegacyName,
} from '@/lib/identity'

describe('normalizeName', () => {
  it('앞뒤 공백과 연속 공백을 정리한다', () => {
    expect(normalizeName('  진수   기타 ')).toBe('진수 기타')
  })
})

describe('identityKeyOf', () => {
  it('공백만 다른 이름은 같은 키가 된다', () => {
    expect(identityKeyOf('진수 ')).toBe(identityKeyOf('진수'))
  })

  it('대소문자만 다른 이름은 같은 키가 된다', () => {
    expect(identityKeyOf('Jinsu')).toBe(identityKeyOf('jinsu'))
  })

  it('null 과 빈 문자열은 빈 키가 된다 — 포지션 미입력의 표현', () => {
    expect(identityKeyOf(null)).toBe('')
    expect(identityKeyOf('   ')).toBe('')
  })
})

describe('participantLabel', () => {
  it('포지션이 있으면 가운뎃점으로 잇는다', () => {
    expect(participantLabel({ name: '진수', position: '기타' })).toBe('진수 · 기타')
  })

  it('포지션이 없으면 이름만 낸다', () => {
    expect(participantLabel({ name: '진수', position: null })).toBe('진수')
  })
})

describe('splitLegacyName', () => {
  it('알려진 포지션이면 분해한다', () => {
    expect(splitLegacyName('진수(기타)')).toEqual({ name: '진수', position: '기타' })
  })

  it('괄호 앞 공백과 전각 괄호도 받는다', () => {
    expect(splitLegacyName('진수 （베이스）')).toEqual({ name: '진수', position: '베이스' })
  })

  it('별칭도 분해하되 원문을 유지한다 — 표준 라벨로 접지 않는다', () => {
    expect(splitLegacyName('진수(일렉기타)')).toEqual({ name: '진수', position: '일렉기타' })
  })

  it('알려지지 않은 괄호는 그대로 둔다', () => {
    expect(splitLegacyName('민호(대타)')).toEqual({ name: '민호(대타)', position: null })
  })

  it('괄호를 떼면 이름이 비는 경우는 분해하지 않는다', () => {
    expect(splitLegacyName('(기타)')).toEqual({ name: '(기타)', position: null })
  })

  it('괄호가 여러 개면 마지막 것만 본다', () => {
    expect(splitLegacyName('진수(기타)(리더)')).toEqual({
      name: '진수(기타)(리더)',
      position: null,
    })
  })

  it('괄호가 없으면 그대로 둔다', () => {
    expect(splitLegacyName('영은')).toEqual({ name: '영은', position: null })
  })

  it('별칭 판정은 대소문자를 무시한다', () => {
    expect(splitLegacyName('Sujin(Bass)')).toEqual({ name: 'Sujin', position: 'Bass' })
  })
})
```

- [ ] **Step 4: 테스트가 실패하는 것을 확인**

Run: `npx vitest run`
Expected: FAIL — `Failed to resolve import "@/lib/identity"`

- [ ] **Step 5: `lib/identity.ts` 구현**

```ts
/**
 * 표시 이름과 신원 키의 규칙.
 *
 * `server-only` 를 붙이지 않는다 — 포지션 칩 목록과 라벨 조합은 클라이언트 폼에서도 쓴다.
 * 그래서 이 파일에는 DB 접근을 두지 않는다.
 *
 * 여기서 정한 정규화 규칙은 마이그레이션 SQL 의
 * `lower(btrim(regexp_replace(v, '\s+', ' ', 'g')))` 와 일치해야 한다. 어긋나면
 * 마이그레이션 직후부터 신원 키가 맞지 않는다.
 */

/** 화면에 보여줄 이름. 앞뒤 공백과 연속 공백만 정리한다. */
export function normalizeName(name: string): string {
  return name.trim().replace(/\s+/g, ' ')
}

/**
 * 신원 키. 이름과 포지션에 같은 규칙을 쓰기 때문에 `nameKeyOf` 가 아니라 이 이름이다.
 * 미입력(null·공백)은 빈 문자열이 된다 — 포지션 없음을 NULL 로 두면 Postgres 의
 * 유일 제약이 중복을 걸러내지 못한다.
 */
export function identityKeyOf(value: string | null | undefined): string {
  return normalizeName(value ?? '').toLowerCase()
}

/** 참여 폼에서 한 번 탭으로 고를 수 있는 포지션. 이 목록에 없으면 직접 입력한다. */
export const POSITION_CHIPS = ['보컬', '기타', '베이스', '드럼', '키보드'] as const

/**
 * 한 줄 텍스트로 쓸 표시 이름. 곡 제안자, 메시지 작성자처럼 스타일을 나눌 필요가
 * 없는 자리에서 쓴다. 포지션을 흐리게 보여줄 자리에서는 구조를 그대로 받아서 쓴다.
 */
export function participantLabel(p: { name: string; position: string | null }): string {
  return p.position ? `${p.name} · ${p.position}` : p.name
}

/**
 * 괄호 분해를 허용할 값.
 *
 * **게이트로만 쓴다.** 여기 있는 값을 표준 라벨로 접으면(`"일렉기타"` → `"기타"`)
 * positionKey 가 같아져 서로 다른 두 사람이 한 사람으로 합쳐진다.
 */
const LEGACY_POSITIONS = new Set([
  '보컬', '보칼', 'vocal', 'vox', '노래',
  '기타', '일렉', '일렉기타', '어쿠스틱', 'guitar', 'gt',
  '베이스', 'bass',
  '드럼', '드럼즈', 'drum', 'drums',
  '키보드', '건반', '피아노', 'keyboard', 'key',
])

/**
 * 이름 끝의 괄호를 포지션으로 떼어낸다. `"진수(기타)"` → `{ '진수', '기타' }`
 *
 * `.*` 가 탐욕적이라 괄호가 여러 개면 마지막 것만 후보가 된다. 마지막 괄호가 알려진
 * 포지션이 아니면 이름 전체를 그대로 둔다 — 규칙을 넓히면 `"민호(대타)"` 의 "대타"가
 * 포지션이 되어버린다.
 */
export function splitLegacyName(raw: string): { name: string; position: string | null } {
  const name = normalizeName(raw)
  const matched = /^(.*)[(（]([^()（）]+)[)）]$/.exec(name)
  if (!matched) return { name, position: null }

  const head = normalizeName(matched[1])
  const inner = normalizeName(matched[2])
  // 괄호를 떼면 이름이 없어지는 경우는 분해하지 않는다.
  if (head === '') return { name, position: null }
  if (!LEGACY_POSITIONS.has(identityKeyOf(inner))) return { name, position: null }

  return { name: head, position: inner }
}
```

- [ ] **Step 6: 테스트 통과 확인**

Run: `npx vitest run`
Expected: PASS — 13 tests

`Sujin(Bass)` 케이스가 실패하면 `identityKeyOf(inner)` 로 소문자화해 판정하는지 확인한다.
`진수 （베이스）` 가 실패하면 `normalizeName(name)` 이 전각 괄호 앞 공백을 정리한 뒤 정규식을
적용하는 순서인지 확인한다.

- [ ] **Step 7: 타입·린트 확인**

Run: `npm run typecheck && npm run lint`
Expected: 둘 다 에러 없음

- [ ] **Step 8: 커밋**

```bash
git add lib/identity.ts lib/identity.test.ts vitest.config.ts package.json package-lock.json
git commit -m "feat(identity): 이름·포지션 규칙과 레거시 괄호 분해

마이그레이션이 이 함수들의 정확성에 근거해 행을 삭제하므로 테스트 러너를 도입했다.
정규식이 틀리면 엉뚱한 행이 지워지고 그 위험은 브라우저 확인으로 덮을 수 없다.

별칭 표는 분해 여부를 판단하는 게이트로만 쓰고 저장 값은 원문을 유지한다.
표준 라벨로 접으면 positionKey 가 같아져 다른 두 사람이 합쳐진다."
```

---

### Task 2: 스키마와 마이그레이션

**Files:**
- Modify: `prisma/schema.prisma` (`Participant` 모델, 파일 상단 신원 주석)
- Create: `prisma/migrations/<timestamp>_add_participant_position/migration.sql`
- Modify: `prisma/seed.mts`

**Interfaces:**
- Consumes: Task 1 의 별칭 목록 (SQL 에 스냅샷으로 복사한다)
- Produces: `Participant.position: string | null`, `Participant.nameKey: string`, `Participant.positionKey: string`, 유일 제약 `plannerId_nameKey_positionKey` (Prisma 복합 unique 입력 이름)

- [ ] **Step 1: 스키마 수정**

`prisma/schema.prisma` 의 `Participant` 모델에서 `name` 필드 주석을 바꾸고 세 필드를 추가한다:

```prisma
  /// 화면에 보여줄 이름. **이름만** 담는다 — 꾸밈은 position 이 담당한다. "진수"
  name String

  /// 포지션/악기. 칩 선택 또는 직접 입력. 비워둘 수 있다. "기타"
  position String?

  /// 신원 키. identityKeyOf(name). 애플리케이션에서만 채운다.
  nameKey String

  /// 신원 키. identityKeyOf(position). 미입력은 NULL 이 아니라 빈 문자열이다 —
  /// Postgres 의 unique 는 NULL 을 중복으로 보지 않아 NULL 이면 제약이 무력해진다.
  positionKey String
```

그리고 모델 하단의 `@@unique([plannerId, userId])` **아래에** 추가한다 (기존 제약은 남긴다):

```prisma
  /// 이 방에서 같은 이름·포지션은 한 사람이다. 다른 기기에서 같은 이름을 입력해도
  /// 참여자가 하나 더 생기지 않는다.
  @@unique([plannerId, nameKey, positionKey])
```

파일 상단 주석의 "신원 모델 (소셜 로그인 도입 후)" 블록을 현재 상태로 바꾼다:

```prisma
// 신원 모델 (노로그인 버전)
// - 권한용 신원 = 서버가 심는 httpOnly 쿠키의 participantId (lib/guest.ts)
// - 판정용 신원 = (plannerId, nameKey, positionKey) — 다른 기기에서도 같은 사람으로 찾는 근거
// - 표시용 신원 = name + position ("진수 · 기타")
//
// User / Account / Session 모델과 Participant.userId / Planner.ownerId 는 로그인 버전과
// 스키마를 공유하기 위해 남겨 둔다. 노로그인 버전에서는 채우지 않는다.
```

- [ ] **Step 2: 빈 마이그레이션 생성**

```bash
npm run db:up
export LOCAL_DB='postgresql://jam:jam_local_dev@localhost:5432/jam_planner?schema=public'
DATABASE_URL="$LOCAL_DB" npx prisma migrate dev --create-only --name add_participant_position
```

**`--create-only` 는 비대화식으로 돌지 않는다.** 데이터 손실 경고에 확인을 요구하고 이를 우회하는
플래그가 없다. 대화식 입력이 불가능한 환경이면 마이그레이션 디렉터리를 손으로 만든다 —
`prisma/migrations/<YYYYMMDDHHMMSS>_add_participant_position/migration.sql` (Prisma 형식의 UTC
타임스탬프). 결과는 같고, 적용 후 `migrate status` 가 드리프트 없음을 확인해 준다.

Prisma 가 만든 `migration.sql` 은 기존 행 때문에 그대로는 실패한다(`nameKey` 가 NOT NULL). 다음 단계에서 전부 교체한다.

- [ ] **Step 3: `migration.sql` 을 손으로 작성한 SQL 로 교체**

다섯 단계를 **한 파일**에 담는다. `scripts/migrate.mjs` 는 `prisma migrate deploy` 를 한 번 실행하는 래퍼이고 `deploy` 는 대기 중 마이그레이션을 전부 적용하므로, JS 백필을 중간에 끼우면 유일 제약이 백필보다 먼저 걸려 실패한다.

```sql
-- 기기 간 신원 이어받기: 포지션 분리와 신원 키 도입
--
-- 순서가 중요하다. 괄호 분해가 새 중복을 만들 수 있고(같은 "진수(기타)" 두 행),
-- 반대로 기존 중복을 해소하기도 한다("진수" 와 "진수(기타)"). 어느 쪽이든
-- 분해를 먼저 하고 그 결과 위에서 중복을 따져야 한다.

-- 1. 컬럼 추가. 기존 행이 있으므로 기본값을 주고 마지막에 떼어낸다.
ALTER TABLE "Participant"
  ADD COLUMN "position" TEXT,
  ADD COLUMN "nameKey" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "positionKey" TEXT NOT NULL DEFAULT '';

-- 1.5 이름을 먼저 정규화한다. 뒤의 모든 단계가 깨끗한 값 위에서 돌게 되어
--     translate/regexp 를 반복하지 않아도 된다.
--
--     translate 로 U+00A0 을 먼저 공백으로 바꾸는 것이 핵심이다. 실측하면
--     Postgres 의 '\s' 는 U+3000(전각 공백)은 잡지만 U+00A0 은 잡지 않는데,
--     JavaScript 의 '\s' 는 둘 다 잡는다. 이 줄이 없으면 U+00A0 이 섞인 이름의
--     신원 키가 lib/identity.ts 가 만드는 키와 달라져, 그 사람은 다른 기기에서
--     자기 참여를 영원히 찾을 수 없다.
UPDATE "Participant"
SET "name" = btrim(regexp_replace(translate("name", U&'\00A0', ' '), '\s+', ' ', 'g'));

-- 2. 괄호 분해. 아래 목록은 lib/identity.ts 의 LEGACY_POSITIONS 스냅샷이다.
--    나중에 lib 쪽 목록을 늘려도 이 마이그레이션은 바뀌지 않는다 — 정상이다.
--    과거 마이그레이션이 현재 코드를 따라 움직이면 환경마다 결과가 달라진다.
--    1.5 에서 name 이 이미 정규화되어 있으므로 btrim 만 남긴다 (괄호 앞 공백 제거용).
WITH split AS (
  SELECT
    id,
    btrim(substring("name" from '^(.*)[(（][^()（）]+[)）]$')) AS head,
    btrim(substring("name" from '[(（]([^()（）]+)[)）]$'))   AS inner_value
  FROM "Participant"
  WHERE "name" ~ '[(（][^()（）]+[)）]$'
)
UPDATE "Participant" p
SET "name" = s.head, "position" = s.inner_value
FROM split s
WHERE p.id = s.id
  AND s.head <> ''
  AND lower(s.inner_value) IN (
    '보컬', '보칼', 'vocal', 'vox', '노래',
    '기타', '일렉', '일렉기타', '어쿠스틱', 'guitar', 'gt',
    '베이스', 'bass',
    '드럼', '드럼즈', 'drum', 'drums',
    '키보드', '건반', '피아노', 'keyboard', 'key'
  );

-- 3. 키 계산. name·position 은 1.5 와 2 를 거쳐 이미 정규화되어 있으므로
--    남은 일은 소문자화뿐이다 — lib/identity.ts 의 identityKeyOf 와 같은 결과가 된다.

-- 빈 포지션은 NULL 로 통일한다 (표시용). 키는 빈 문자열을 쓴다.
UPDATE "Participant" SET "position" = NULL WHERE "position" = '';

UPDATE "Participant" SET
  "nameKey" = lower("name"),
  "positionKey" = lower(coalesce("position", ''));

-- 4. 남은 중복 삭제. 가능 시간을 가장 많이 고른 행을 남긴다 —
--    늦게 만들어진 쪽을 지우면 폰으로 먼저 참여했다 PC에서 제대로 칠한 경우에
--    응답이 더 많은 행을 지운다.
--    딸린 데이터는 스키마의 onDelete 가 처리한다:
--    Availability·SongVote 는 Cascade 로 사라지고,
--    SongSuggestion·Message 는 SetNull 로 작성자만 비워진다.
WITH ranked AS (
  SELECT
    p.id,
    row_number() OVER (
      PARTITION BY p."plannerId", p."nameKey", p."positionKey"
      ORDER BY
        (SELECT count(*) FROM "Availability" a WHERE a."participantId" = p.id) DESC,
        p."createdAt" ASC,
        p.id ASC
    ) AS rn
  FROM "Participant" p
)
DELETE FROM "Participant"
WHERE id IN (SELECT id FROM ranked WHERE rn > 1);

-- 5. 기본값을 떼고 유일 제약을 건다. 기본값을 남기면 schema.prisma 와 어긋난다.
ALTER TABLE "Participant" ALTER COLUMN "nameKey" DROP DEFAULT;
ALTER TABLE "Participant" ALTER COLUMN "positionKey" DROP DEFAULT;

CREATE UNIQUE INDEX "Participant_plannerId_nameKey_positionKey_key"
  ON "Participant"("plannerId", "nameKey", "positionKey");
```

인덱스 이름은 `@@unique([plannerId, nameKey, positionKey])` 에 대해 Prisma 가 기대하는 이름이다. 다르게 쓰면 다음 `migrate dev` 가 드리프트로 잡는다.

- [ ] **Step 4: 마이그레이션 검증용 시드 작성**

`prisma/seed.mts` 를 수정해 **분해·삭제 두 경로를 모두 덮는** 참여자를 만든다. 기존 `availabilityByName` 루프를 아래로 바꾼다 (슬롯 생성 로직은 그대로 두고 이름만 레거시 형태로 바꾸는 것이 핵심):

시드의 참여자는 `지수`, `민호`, `하늘`, `도윤` 네 명이다(`availabilityByName`). 기존
`prisma.participant.create` 의 `data` 만 바꾼다:

```ts
/**
 * 마이그레이션 검증을 위해 레거시 이름 형태를 일부러 섞는다.
 * - "지수(기타)"  → 별칭 목록에 있으니 분해된다
 * - "민호(대타)"  → 알려지지 않은 괄호라 그대로 남는다
 * - "하늘", "도윤" → 괄호 없음
 */
const legacyNames: Record<string, string> = {
  지수: '지수(기타)',
  민호: '민호(대타)',
}
```

```ts
  const p = await prisma.participant.create({
    data: {
      plannerId: planner.id,
      userId: demoUsers.get(name),
      name: legacyNames[name] ?? name,
      nameKey: identityKeyOf(legacyNames[name] ?? name),
      positionKey: '',
    },
  })
```

`prisma/seed.mts` 상단에 `import { identityKeyOf } from '../lib/identity'` 를 추가한다 — 기존
`import { slotStartAt, type GridSpec } from '../lib/slots'` 와 같이 확장자를 붙이지 않는다
(시드는 `tsx prisma/seed.mts` 로 돈다).

시드는 **마이그레이션 이후** 상태의 DB 에 쓰므로 `nameKey`/`positionKey` 를 직접 채워야 한다
(제약이 이미 걸려 있다). `availability`/`song`/`vote` 생성 코드는 그대로 둔다.

- [ ] **Step 5: 로컬 DB 를 최신 마이그레이션까지 맞춘다**

**`.env` 의 `DATABASE_URL` 은 원격 Neon(실서비스) DB 를 가리킨다. 이 마이그레이션은 행을 삭제하므로
Neon 에 닿으면 안 된다 — 되돌릴 수 없다.** 모든 Prisma·DB 명령에 아래 로컬 오버라이드를 붙인다.
`npm run build` 도 쓰지 않는다(`migrate.mjs` 가 `prisma migrate deploy` 를 부른다) — 빌드 검증은
`npx next build` 를 직접 부른다.

로컬 Docker 는 `add_room_messages` 가 아직 적용되지 않은 상태다:

```bash
npm run db:up
export LOCAL_DB='postgresql://jam:jam_local_dev@localhost:5432/jam_planner?schema=public'
DATABASE_URL="$LOCAL_DB" npx prisma migrate deploy
DATABASE_URL="$LOCAL_DB" npx prisma migrate status
```

Expected: `add_room_messages` 까지 적용되고, 새로 만든 `add_participant_position` 만 pending 으로 남는다.

- [ ] **Step 6: 악조건 데이터를 심고 마이그레이션을 실제로 돌린다**

**이 단계가 이 태스크의 핵심 검증이다.** 로컬 DB 에는 괄호 이름도 중복 행도 없어서, 그냥 적용하면
SQL 문법만 확인되고 분해·삭제 경로는 한 줄도 실행되지 않는다. 마이그레이션 **전에** 두 경로를
자극하는 행을 직접 심는다.

`Participant` 는 아직 `nameKey` 컬럼이 없는 상태(마이그레이션 pending)이므로 이름만 넣으면 된다.
실행 중인 방 하나의 `plannerId` 를 잡아 쓴다:

```bash
DATABASE_URL="$LOCAL_DB" npx prisma migrate deploy   # 아직 돌리지 않는다 — 아래 fixture 먼저
```

```sql
-- fixture: 분해 경로와 삭제 경로를 모두 자극한다
-- (psql 로 접속: docker compose exec -T db psql -U jam -d jam_planner)
WITH p AS (SELECT id FROM "Planner" LIMIT 1)
INSERT INTO "Participant" (id, "plannerId", name, "createdAt", "updatedAt")
SELECT v.id, p.id, v.name, v.created, v.created
FROM p, (VALUES
  -- 분해된다
  ('fx-split-1',  '레거시(기타)',   TIMESTAMPTZ '2026-07-01 10:00+09'),
  -- 분해되지 않는다 (별칭 아님)
  ('fx-keep-1',   '레거시(대타)',   TIMESTAMPTZ '2026-07-01 10:01+09'),
  -- 분해 후 (레거시2, 기타) 로 충돌하는 두 행 → 하나만 남아야 한다
  ('fx-dup-few',  '레거시2(기타)',  TIMESTAMPTZ '2026-07-01 10:02+09'),
  ('fx-dup-many', '레거시2 (기타)', TIMESTAMPTZ '2026-07-01 10:03+09'),
  -- U+00A0 이 섞인 이름 → translate 없이는 키가 어긋난다
  ('fx-nbsp',     E'레거시3 기타',  TIMESTAMPTZ '2026-07-01 10:04+09')
) AS v(id, name, created);

-- fx-dup-many 에 응답을 더 많이 준다. 나중에 만들어졌지만 이 행이 살아남아야 한다.
INSERT INTO "Availability" (id, "participantId", "plannerId", "slotStart")
SELECT 'av-many-' || g, 'fx-dup-many', (SELECT "plannerId" FROM "Participant" WHERE id='fx-dup-many'),
       TIMESTAMPTZ '2026-08-03 18:00+09' + (g || ' hours')::interval
FROM generate_series(1, 5) g;

INSERT INTO "Availability" (id, "participantId", "plannerId", "slotStart")
SELECT 'av-few-1', 'fx-dup-few', (SELECT "plannerId" FROM "Participant" WHERE id='fx-dup-few'),
       TIMESTAMPTZ '2026-08-04 18:00+09';
```

이제 마이그레이션을 적용한다:

```bash
DATABASE_URL="$LOCAL_DB" npx prisma migrate dev
```

결과를 확인한다:

```sql
SELECT id, name, "position", "nameKey", "positionKey",
       (SELECT count(*) FROM "Availability" a WHERE a."participantId" = p.id) AS slots
FROM "Participant" p WHERE id LIKE 'fx-%' ORDER BY id;
```

Expected — 정확히 4행이 남는다:

| id | name | position | nameKey | positionKey | slots |
| --- | --- | --- | --- | --- | --- |
| `fx-dup-many` | `레거시2` | `기타` | `레거시2` | `기타` | 5 |
| `fx-keep-1` | `레거시(대타)` | `NULL` | `레거시(대타)` | `` | 0 |
| `fx-nbsp` | `레거시3 기타` | `NULL` | `레거시3 기타` | `` | 0 |
| `fx-split-1` | `레거시` | `기타` | `레거시` | `기타` | 0 |

확인 포인트 네 가지. 하나라도 어긋나면 **멈추고 보고한다**:
1. `fx-dup-few` 가 **사라졌다**. 응답이 1개뿐이라 5개인 `fx-dup-many` 에게 밀렸다 —
   나중에 만들어진 행이 살아남았다는 것이 `ORDER BY` 가 `createdAt` 이 아니라 응답 수를
   먼저 본다는 증거다
2. `fx-dup-many` 의 `slots` 가 여전히 **5** 다 (살아남은 쪽의 응답이 보존됐다)
3. `fx-nbsp` 의 `name` 과 `nameKey` 에서 U+00A0 이 **일반 공백으로 바뀌었다.**
   `SELECT "nameKey" ~ E' ' FROM "Participant" WHERE id='fx-nbsp';` 가 `f` 여야 한다
4. `fx-keep-1` 은 손대지 않았다

검증이 끝나면 fixture 를 지운다: `DELETE FROM "Participant" WHERE id LIKE 'fx-%';`

- [ ] **Step 7: 표현식 단위 대조**

`lib/identity.ts` 와 판정이 같은지 값으로 한 번 더 본다. 테이블을 읽지 않는다.

```sql
-- 분해 규칙이 lib/identity.ts 와 같은 결과를 내는지
SELECT
  v,
  substring(v from '^(.*)[(（][^()（）]+[)）]$') AS head,
  substring(v from '[(（]([^()（）]+)[)）]$')   AS inner_value
FROM (VALUES ('지수(기타)'), ('민호(대타)'), ('(기타)'), ('지수(기타)(리더)'), ('하늘'))
  AS t(v);
```

그리고 **정규화가 JS 와 일치하는지** 확인한다. 이 쿼리가 1.5 단계의 핵심을 검증한다:

```sql
SELECT
  btrim(regexp_replace(translate(v, U&'\00A0', ' '), '\s+', ' ', 'g')) AS normalized,
  -- translate 를 뺐을 때 어떻게 어긋나는지 나란히 본다
  btrim(regexp_replace(v, '\s+', ' ', 'g')) AS without_translate
FROM (VALUES (E' 진수  기타 '), (E'지수　기타')) AS t(v);
```

Expected: `normalized` 는 두 행 모두 공백 하나로 접힌다(`진수 기타`, `지수 기타`).
`without_translate` 는 첫 행에서 U+00A0 이 그대로 남아 다른 값이 된다 — 이것이 `translate` 가
필요한 이유다. 두 값이 첫 행에서 같게 나오면 `translate` 가 빠진 것이므로 SQL 을 고친다.

Expected:

| v | head | inner_value |
| --- | --- | --- |
| `지수(기타)` | `지수` | `기타` |
| `민호(대타)` | `민호` | `대타` (별칭 목록에 없어 `IN` 조건에서 걸러진다) |
| `(기타)` | `` (빈 문자열) | `기타` (`head <> ''` 에서 걸러진다) |
| `지수(기타)(리더)` | `지수(기타)` | `리더` (별칭 아님 → 걸러진다) |
| `하늘` | `NULL` | `NULL` (`WHERE` 절 `~` 에서 애초에 제외된다) |

Task 1 의 `splitLegacyName` 테스트와 같은 판정이 나오는지 대조한다. 어긋나면 SQL 정규식을 고친다.

- [ ] **Step 8: `ensureParticipation` 에 상기보를 넣어 빌드를 초록으로 유지**

`npx prisma generate` 를 돌리면 `lib/participant.ts` 의 `participant.create` 가 `nameKey`/`positionKey`
를 채우지 않아 타입 에러가 난다. **이 태스크 안에서 막는다** — 태스크마다 빌드가 초록이어야 각
태스크를 독립적으로 리뷰할 수 있다. Task 3 이 이 함수를 통째로 걷어내므로 여기서는 최소 두 줄만
넣는다.

`lib/participant.ts` 의 `prisma.participant.create` 호출을 바꾼다 (`ensureParticipation` 안):

```ts
    const created = await prisma.participant.create({
      // Task 3 에서 이 함수는 startParticipation 으로 대체된다. 여기서는 새 컬럼을
      // 채워 빌드를 초록으로 유지하는 것만 한다.
      data: { plannerId, name, nameKey: identityKeyOf(name), positionKey: '' },
      select: { id: true, name: true },
    })
```

파일 상단에 `import { identityKeyOf } from '@/lib/identity'` 를 추가한다. `normalizeName` 은
아직 이 파일에 남겨 둔다 (Task 3 에서 `lib/identity.ts` 로 옮긴다).

Run: `npx prisma generate && npm run typecheck && npm run lint && npx next build`
Expected: 네 명령 모두 성공

- [ ] **Step 9: 커밋**

```bash
git add prisma/schema.prisma prisma/migrations prisma/seed.mts lib/participant.ts
git commit -m "feat(db): Participant 에 포지션과 신원 키 추가

(plannerId, nameKey, positionKey) 유일 제약으로 중복 참여자를 DB 에서 막는다.
positionKey 를 nullable 로 두지 않는 이유: Postgres 의 unique 는 NULL 을 중복으로
보지 않아 포지션 없는 동명이인이 여러 번 만들어진다.

마이그레이션 다섯 단계를 SQL 하나에 담았다. scripts/migrate.mjs 는 migrate deploy
한 번을 감싸는 래퍼이고 deploy 는 대기 중 마이그레이션을 전부 적용하므로, JS 백필을
중간에 끼우면 유일 제약이 백필보다 먼저 걸려 실패한다.

중복은 가능 시간을 가장 많이 고른 행을 남기고 지운다. 늦은 쪽을 지우면 폰으로 먼저
참여했다 PC에서 제대로 칠한 경우에 응답이 더 많은 행을 지운다.

ensureParticipation 에는 새 컬럼을 채우는 두 줄만 넣었다. Task 3 이 이 함수를 걷어내지만
태스크마다 빌드는 초록이어야 한다."
```

---

### Task 3: 서버 흐름 — 세 갈래로 나누기

**Files:**
- Modify: `lib/participant.ts` (전면 개편)
- Modify: `lib/actions/participant.ts`
- Modify: `lib/validation/participant.ts`

**Interfaces:**
- Consumes: `identityKeyOf`, `normalizeName` (Task 1), `Participant.position`/`nameKey`/`positionKey` (Task 2)
- Produces:
  - `MyParticipation = { participantId: string; name: string; position: string | null }`
  - `renameParticipation(participantId: string, name: string, position?: string | null): Promise<Guarded<MyParticipation>>`
  - `startParticipation(plannerId: string, name: string, position?: string | null): Promise<StartOutcome>`
  - `adoptParticipation(plannerId: string, participantId: string): Promise<Guarded<MyParticipation>>`
  - `StartOutcome = { kind: 'created'; value: MyParticipation } | { kind: 'taken'; existing: ClaimCandidate } | { kind: 'error'; error: string }`
  - `ClaimCandidate = { participantId: string; name: string; position: string | null; slotCount: number }`
  - `JoinResult = { status: 'joined'; participantId: string; name: string; position: string | null } | { status: 'needs-claim' } & ClaimCandidate | { status: 'error'; error: string }`
  - `claimParticipation(input: unknown): Promise<ClaimResult>`
  - `ClaimResult = { status: 'joined'; participantId: string; name: string; position: string | null } | { status: 'error'; error: string }`

설계 문서는 `renameParticipation(plannerId, name, position)` 으로 적었지만 여기서는 `plannerId` 를
받지 않는다. 호출 직전에 `getMyParticipation(plannerId)` 이 이미 "이 쿠키가 이 방의 참여자인지"를
검증하고 `participantId` 는 그 자체로 유일하므로, `plannerId` 를 다시 받으면 검사에 쓰이지 않는
인자가 되어 읽는 사람을 오해시킨다.

- [ ] **Step 1: 검증 스키마 확장**

`lib/validation/participant.ts` 전체:

```ts
import { z } from 'zod'

/** Server Action 파일은 async 함수만 export 할 수 있으므로 스키마는 여기 둔다. */
export const joinPlannerSchema = z.object({
  plannerId: z.string().min(1),
  name: z
    .string()
    .trim()
    .min(1, '이름을 입력해 주세요')
    .max(20, '이름은 20자까지 쓸 수 있어요'),
  /** 비워둘 수 있다. 미입력은 positionKey '' 로 저장된다. */
  position: z
    .string()
    .trim()
    .max(12, '포지션은 12자까지 쓸 수 있어요')
    .optional(),
})

/**
 * 다른 기기에서 기존 참여를 이어받는다.
 *
 * 쿠키를 요구하지 않는다 — 그것이 이 기능의 목적이다. 근거는 "방 링크를 안다 +
 * 그 방의 참여자를 지목했다" 두 가지이고, 링크가 이미 유일한 문턱인 현재 구조와
 * 보안 수준이 같다.
 */
export const claimParticipationSchema = z.object({
  plannerId: z.string().min(1),
  participantId: z.string().min(1),
})
```

- [ ] **Step 2: `lib/participant.ts` 개편**

`normalizeName` 은 `lib/identity.ts` 로 옮겼으므로 이 파일에서 **삭제하고 import** 한다. 파일 전체:

```ts
import 'server-only'

import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/db'
import { identityKeyOf, normalizeName } from '@/lib/identity'
import { readAdminKey, readGuestParticipantId, writeGuestParticipantId } from '@/lib/guest'

/**
 * 권한 확인과 참여 생성을 한곳에 모은다 (노로그인 버전).
 *
 * Server Action 은 UI 를 거치지 않고 직접 POST 로도 호출되므로, 모든 쓰기 경로가
 * 반드시 이 가드를 통과해야 한다.
 *
 * 신원은 두 층이다. **이 기기가 누구인지**는 서버가 심은 httpOnly 쿠키가 정하고,
 * **다른 기기에서 같은 사람을 찾는 근거**는 (plannerId, nameKey, positionKey) 다.
 * 후자가 있어서 쿠키가 없는 기기도 자기 참여를 이어받을 수 있다.
 */

export type Guarded<T> = { ok: true; value: T } | { ok: false; error: string }
export type MyParticipation = {
  participantId: string
  name: string
  position: string | null
}

/** 이어받기 후보. 무엇을 이어받는지 보여주기 위해 선택한 칸 수를 함께 싣는다. */
export type ClaimCandidate = MyParticipation & { slotCount: number }

const FALLBACK_NAME = '이름 없음'
const identitySelect = { id: true, name: true, position: true } as const

/** 표시 값과 신원 키를 한 번에 만든다. 저장 경로가 여기 하나뿐이어야 키가 어긋나지 않는다. */
function toStored(name: string, position: string | null | undefined) {
  const cleanName = normalizeName(name) || FALLBACK_NAME
  const cleanPosition = normalizeName(position ?? '') || null
  return {
    name: cleanName,
    position: cleanPosition,
    nameKey: identityKeyOf(cleanName),
    positionKey: identityKeyOf(cleanPosition),
  }
}

const toParticipation = (row: {
  id: string
  name: string
  position: string | null
}): MyParticipation => ({
  participantId: row.id,
  name: row.name,
  position: row.position,
})

const isUniqueViolation = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002'

/** 마감된 방에는 쓸 수 없다. */
export async function requireOpenPlanner(plannerId: string): Promise<Guarded<{ id: string }>> {
  const planner = await prisma.planner.findUnique({
    where: { id: plannerId },
    select: { id: true, closedAt: true },
  })
  if (!planner) return { ok: false, error: '방을 찾을 수 없어요' }
  if (planner.closedAt) return { ok: false, error: '마감된 방이에요' }
  return { ok: true, value: { id: planner.id } }
}

/** 이 기기가 이 방의 참여자인지 확인한다. 다른 방의 쿠키로는 통하지 않는다. */
export async function requireParticipation(
  plannerId: string
): Promise<Guarded<{ participation: MyParticipation }>> {
  const participantId = await readGuestParticipantId(plannerId)
  if (!participantId) return { ok: false, error: '먼저 이름을 입력하고 참여해 주세요' }

  const participant = await prisma.participant.findUnique({
    where: { id: participantId },
    select: { ...identitySelect, plannerId: true },
  })
  if (!participant || participant.plannerId !== plannerId) {
    return { ok: false, error: '참여 정보가 만료되었어요. 이름을 다시 입력해 주세요.' }
  }

  return { ok: true, value: { participation: toParticipation(participant) } }
}

/** 화면 렌더용. 참여 중이 아니면 null. */
export async function getMyParticipation(plannerId: string): Promise<MyParticipation | null> {
  const guard = await requireParticipation(plannerId)
  return guard.ok ? guard.value.participation : null
}

/**
 * 내 참여의 표시 정보를 바꾼다 (쿠키가 있는 기기에서만).
 *
 * 남의 이름·포지션과 겹치면 거부한다. 이어받기를 제안하지 않는 이유: 이미 참여
 * 중인 사람에게 이어받기란 두 참여를 합치는 일이고, 그것은 한쪽 응답을 버린다.
 */
export async function renameParticipation(
  participantId: string,
  name: string,
  position?: string | null
): Promise<Guarded<MyParticipation>> {
  try {
    const updated = await prisma.participant.update({
      where: { id: participantId },
      data: toStored(name, position),
      select: identitySelect,
    })
    return { ok: true, value: toParticipation(updated) }
  } catch (error) {
    if (isUniqueViolation(error)) {
      return { ok: false, error: '그 이름과 포지션은 이미 다른 분이 쓰고 있어요' }
    }
    console.error('renameParticipation failed', error)
    return { ok: false, error: '이름을 바꾸지 못했어요. 잠시 후 다시 시도해 주세요.' }
  }
}

export type StartOutcome =
  | { kind: 'created'; value: MyParticipation }
  | { kind: 'taken'; existing: ClaimCandidate }
  | { kind: 'error'; error: string }

/**
 * 새 참여를 만들고 이 기기에 신원 쿠키를 심는다.
 *
 * **생성 전에 조회하지 않는다.** 그냥 create 를 시도하고 P2002 가 나면 그때 기존
 * 참여를 찾는다. 조회 후 생성은 두 기기가 동시에 누를 때 둘 다 통과하지만, 이
 * 방식은 구조적으로 한쪽만 통과한다. 판정의 근거를 조회 결과에서 제약 위반으로
 * 옮기는 것이다.
 */
export async function startParticipation(
  plannerId: string,
  name: string,
  position?: string | null
): Promise<StartOutcome> {
  const stored = toStored(name, position)

  try {
    const created = await prisma.participant.create({
      data: { plannerId, ...stored },
      select: identitySelect,
    })
    await writeGuestParticipantId(plannerId, created.id)
    return { kind: 'created', value: toParticipation(created) }
  } catch (error) {
    if (!isUniqueViolation(error)) {
      console.error('startParticipation failed', error)
      return { kind: 'error', error: '참여하지 못했어요. 잠시 후 다시 시도해 주세요.' }
    }
  }

  const existing = await prisma.participant.findUnique({
    where: {
      plannerId_nameKey_positionKey: {
        plannerId,
        nameKey: stored.nameKey,
        positionKey: stored.positionKey,
      },
    },
    select: { ...identitySelect, _count: { select: { availability: true } } },
  })
  // 제약 위반 직후 사라졌다면(방장이 지웠다) 다시 시도하게 한다.
  if (!existing) return { kind: 'error', error: '참여하지 못했어요. 다시 시도해 주세요.' }

  return {
    kind: 'taken',
    existing: { ...toParticipation(existing), slotCount: existing._count.availability },
  }
}

/**
 * 기존 참여를 이 기기로 가져온다 (쿠키 없이 호출된다).
 *
 * 그 방의 참여자인지만 확인한다. 다른 방의 participantId 로는 통하지 않는다.
 */
export async function adoptParticipation(
  plannerId: string,
  participantId: string
): Promise<Guarded<MyParticipation>> {
  const participant = await prisma.participant.findUnique({
    where: { id: participantId },
    select: { ...identitySelect, plannerId: true },
  })
  if (!participant || participant.plannerId !== plannerId) {
    return { ok: false, error: '그 참여가 사라졌어요. 새로 참여해 주세요.' }
  }

  await writeGuestParticipantId(plannerId, participant.id)
  return { ok: true, value: toParticipation(participant) }
}

/**
 * 방 관리 권한.
 *
 * 계정이 없으므로 방을 만든 브라우저에 심어 둔 adminKey 가 유일한 근거다.
 * 그 기기를 잃으면 관리 권한도 잃는다 — 노로그인의 대가다.
 */
export async function requirePlannerAdmin(plannerId: string): Promise<Guarded<{ id: string }>> {
  const planner = await prisma.planner.findUnique({
    where: { id: plannerId },
    select: { id: true, adminKey: true },
  })
  if (!planner) return { ok: false, error: '방을 찾을 수 없어요' }

  const key = await readAdminKey(plannerId)
  if (!key || key !== planner.adminKey) {
    return { ok: false, error: '이 방을 관리할 권한이 없어요' }
  }
  return { ok: true, value: { id: planner.id } }
}

/** 화면에서 관리 UI 를 보여줄지 판단할 때 쓴다 (검증은 액션에서 다시 한다). */
export async function canManagePlanner(plannerId: string): Promise<boolean> {
  return (await requirePlannerAdmin(plannerId)).ok
}
```

- [ ] **Step 3: 액션 개편**

`lib/actions/participant.ts` 전체:

```ts
'use server'

import { revalidatePath } from 'next/cache'
import {
  adoptParticipation,
  getMyParticipation,
  renameParticipation,
  requireOpenPlanner,
  startParticipation,
  type ClaimCandidate,
  type MyParticipation,
} from '@/lib/participant'
import { claimParticipationSchema, joinPlannerSchema } from '@/lib/validation/participant'

/**
 * 결과가 세 갈래여서 기존 `{ ok: true } | { ok: false }` 형태를 버렸다.
 * "성공도 실패도 아닌 되묻는 상태"를 표현할 수 없기 때문이다.
 */
export type JoinResult =
  | ({ status: 'joined' } & MyParticipation)
  | ({ status: 'needs-claim' } & ClaimCandidate)
  | { status: 'error'; error: string }

export type ClaimResult = ({ status: 'joined' } & MyParticipation) | { status: 'error'; error: string }

/**
 * 이 방에 참여를 시작한다(또는 표시 정보를 바꾼다).
 *
 * 쿠키가 있으면 이름 바꾸기, 없으면 새 참여다. 새 참여가 이미 있는 이름·포지션과
 * 부딪히면 곧바로 이어받지 않고 되묻는다(`needs-claim`) — 조용히 이어받으면
 * "내가 안 칠했는데 칠해져 있다"는 혼란이 생기고, 진짜 동명이인은 서로의 응답을
 * 덮어쓴다.
 */
export async function joinPlanner(input: unknown): Promise<JoinResult> {
  const parsed = joinPlannerSchema.safeParse(input)
  if (!parsed.success) {
    return { status: 'error', error: parsed.error.issues[0]?.message ?? '이름을 확인해 주세요' }
  }
  const { plannerId, name, position } = parsed.data

  const open = await requireOpenPlanner(plannerId)
  if (!open.ok) return { status: 'error', error: open.error }

  const me = await getMyParticipation(plannerId)
  if (me) {
    const renamed = await renameParticipation(me.participantId, name, position)
    if (!renamed.ok) return { status: 'error', error: renamed.error }
    revalidatePath(`/planner/${plannerId}`)
    return { status: 'joined', ...renamed.value }
  }

  const started = await startParticipation(plannerId, name, position)
  if (started.kind === 'error') return { status: 'error', error: started.error }
  // 되묻는 단계에서는 아직 아무것도 바뀌지 않았으므로 revalidate 하지 않는다.
  if (started.kind === 'taken') return { status: 'needs-claim', ...started.existing }

  revalidatePath(`/planner/${plannerId}`)
  return { status: 'joined', ...started.value }
}

/**
 * 다른 기기에서 기존 참여를 이어받는다.
 *
 * 쿠키를 요구하지 않는다. 마감된 방에서는 거부한다 — 마감 후에는 새 참여도 막고
 * 있는데 이어받기만 열어 두면 앞뒤가 맞지 않고, 결과 화면은 참여 없이도 볼 수 있어
 * 잃는 것도 없다.
 */
export async function claimParticipation(input: unknown): Promise<ClaimResult> {
  const parsed = claimParticipationSchema.safeParse(input)
  if (!parsed.success) return { status: 'error', error: '참여 정보를 찾을 수 없어요' }
  const { plannerId, participantId } = parsed.data

  const open = await requireOpenPlanner(plannerId)
  if (!open.ok) return { status: 'error', error: open.error }

  const adopted = await adoptParticipation(plannerId, participantId)
  if (!adopted.ok) return { status: 'error', error: adopted.error }

  revalidatePath(`/planner/${plannerId}`)
  return { status: 'joined', ...adopted.value }
}
```

- [ ] **Step 4: `JoinForm` 을 새 결과 타입에 맞춘다 (최소 변경)**

`JoinForm` 이 `result.ok` 를 보고 있어 타입이 깨진다. **이 태스크 안에서 맞춘다** — 태스크마다
빌드가 초록이어야 한다. 포지션 입력 UI 와 되묻기 화면은 Task 4 가 담당하므로, 여기서는 `status`
분기만 바꾸고 `needs-claim` 은 안내 문구로 처리한다.

`submit` 안의 결과 처리만 교체한다 (나머지는 그대로):

```tsx
    startTransition(async () => {
      const result = await joinPlanner({ plannerId, name })
      if (result.status === 'error') {
        setError(result.error)
        return
      }
      if (result.status === 'needs-claim') {
        // 되묻기 화면은 Task 4 에서 붙인다. 그때까지는 이름을 바꾸도록 안내한다.
        setError('이미 있는 이름이에요. 다른 이름을 써 주세요.')
        return
      }
      rememberRoom(plannerId)
      router.refresh()
      onDone?.(result.name)
    })
```

- [ ] **Step 5: `ensureParticipation` 잔재가 없는지 확인**

```bash
grep -rn "ensureParticipation" --include=*.ts --include=*.tsx . --exclude-dir=node_modules
```
Expected: 아무것도 안 나온다.

- [ ] **Step 6: 타입·린트·빌드 확인**

Run: `npm run typecheck && npm run lint && npx next build`
Expected: 세 명령 모두 성공

- [ ] **Step 7: 브라우저로 회귀 확인**

포지션 UI 는 아직 없지만 기존 동작이 깨지지 않았는지 본다:

```bash
npm run db:reset && npm run dev
```

1. 새 방을 만들고 이름만으로 참여 → 칸 칠하기 → 새로고침에 복원된다
2. 이름 바꾸기가 동작한다
3. 시크릿 창에서 같은 이름으로 참여 시도 → "이미 있는 이름이에요. 다른 이름을 써 주세요."
   (Task 4 에서 되묻기 화면으로 바뀐다)

- [ ] **Step 8: 커밋**

```bash
git add lib/participant.ts lib/actions/participant.ts lib/validation/participant.ts components/planner/JoinForm.tsx
git commit -m "refactor(participant): 참여 흐름을 세 갈래로 나누고 포지션을 받는다

ensureParticipation 하나가 만들기·이름 바꾸기를 겸하고 있었다. 여기에 이어받기까지
넣으면 전제 조건이 다른 세 가지 일을 한 함수가 하게 된다.

- renameParticipation: 쿠키 있음. 남과 겹치면 거부하고 이어받기를 제안하지 않는다.
  이미 참여 중인 사람에게 이어받기란 두 참여를 합치는 일이고 한쪽 응답을 버린다.
- startParticipation: 쿠키 없음. 생성 전에 조회하지 않고 P2002 로 판정한다.
  조회 후 생성은 두 기기가 동시에 누를 때 둘 다 통과한다.
- adoptParticipation: 쿠키 없이 호출된다. 그 방의 참여자인지만 확인한다.

JoinResult 를 status 3갈래로 바꿨다. ok:boolean 으로는 되묻는 상태를 표현할 수 없다.

JoinForm 은 status 분기만 맞췄다. 되묻기 화면과 포지션 입력은 Task 4 가 붙인다."
```

---

### Task 4: 포지션 입력과 되묻기 (`PositionPicker`, `JoinForm`)

**Files:**
- Create: `components/planner/PositionPicker.tsx`
- Modify: `components/planner/JoinForm.tsx`
- Modify: `components/planner/ParticipationPanel.tsx` (`JoinForm` 호출부만)

**Interfaces:**
- Consumes: `POSITION_CHIPS`, `participantLabel` (Task 1), `joinPlanner`/`claimParticipation`/`JoinResult` (Task 3)
- Produces:
  - `<PositionPicker value={string} onChange={(v: string) => void} disabled?={boolean} />`
  - `<JoinForm plannerId defaultName defaultPosition isEditing? onDone?={(saved?: { name: string; position: string | null }) => void} />`

- [ ] **Step 1: `PositionPicker` 작성**

```tsx
'use client'

import { useState } from 'react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'
import { POSITION_CHIPS } from '@/lib/identity'

type Props = {
  value: string
  onChange: (value: string) => void
  disabled?: boolean
}

/**
 * 포지션을 한 번 탭으로 고르게 한다.
 *
 * 자유 입력만 두면 "기타/일렉기타/일렉"이 제각각 생겨 같은 사람을 찾기 어려워진다.
 * 반대로 목록만 두면 카혼·하모니카를 적을 곳이 없다. 그래서 칩 + 직접 입력이다.
 */
export function PositionPicker({ value, onChange, disabled }: Props) {
  const isChip = (POSITION_CHIPS as readonly string[]).includes(value)
  const [custom, setCustom] = useState(!isChip && value !== '')

  return (
    <div className="space-y-2">
      <Label htmlFor={custom ? 'position-custom' : undefined}>
        포지션 <span className="font-normal text-muted-foreground">(선택)</span>
      </Label>

      <div className="flex flex-wrap gap-1.5">
        {POSITION_CHIPS.map((chip) => (
          <button
            key={chip}
            type="button"
            disabled={disabled}
            aria-pressed={!custom && value === chip}
            onClick={() => {
              setCustom(false)
              // 같은 칩을 다시 누르면 해제한다 — 포지션은 선택 항목이다.
              onChange(value === chip ? '' : chip)
            }}
            className={cn(
              'h-10 rounded-full border px-3.5 text-sm transition-colors',
              !custom && value === chip
                ? 'border-primary bg-primary text-primary-foreground'
                : 'text-muted-foreground'
            )}
          >
            {chip}
          </button>
        ))}
        <button
          type="button"
          disabled={disabled}
          aria-pressed={custom}
          onClick={() => {
            setCustom(true)
            // 칩으로 고른 값이 남아 있으면 지우고 시작한다.
            if (isChip) onChange('')
          }}
          className={cn(
            'h-10 rounded-full border px-3.5 text-sm transition-colors',
            custom ? 'border-primary bg-primary text-primary-foreground' : 'text-muted-foreground'
          )}
        >
          직접 입력
        </button>
      </div>

      {custom && (
        <Input
          id="position-custom"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder="예: 카혼"
          maxLength={12}
          autoComplete="off"
          disabled={disabled}
        />
      )}
    </div>
  )
}
```

- [ ] **Step 2: `JoinForm` 개편**

Task 3 이 `status` 분기만 맞춰 둔 상태다(`needs-claim` 을 오류 문구로 처리). 아래 코드가 그 상기보를
대체한다 — 파일 전체를 이 내용으로 교체한다.

```tsx
'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { LoaderCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { PositionPicker } from '@/components/planner/PositionPicker'
import { claimParticipation, joinPlanner } from '@/lib/actions/participant'
import { participantLabel } from '@/lib/identity'
import { rememberRoom } from '@/lib/storage'

type Saved = { name: string; position: string | null }

type Props = {
  plannerId: string
  /** 지금 쓰고 있는 이름 (수정 모드), 처음이면 빈 문자열 */
  defaultName: string
  defaultPosition?: string | null
  /** 이미 참여 중이면 표시 정보 바꾸기로 동작한다 */
  isEditing?: boolean
  onDone?: (saved?: Saved) => void
}

/** 되묻기 상태. 이름·포지션이 이미 있을 때 무엇을 이어받는지 보여준다. */
type PendingClaim = {
  participantId: string
  name: string
  position: string | null
  slotCount: number
}

/**
 * 이 방에서 쓸 이름과 포지션을 정하고 참여를 시작한다.
 *
 * 이름 칸에는 이름만 넣게 한다. 예전에는 "악기나 별명을 붙여도 좋아요"라고 권했는데,
 * 그러면 같은 사람이 폰에서 "진수", PC에서 "진수(기타)" 를 입력해 다른 사람이 된다.
 */
export function JoinForm({
  plannerId,
  defaultName,
  defaultPosition = null,
  isEditing = false,
  onDone,
}: Props) {
  const router = useRouter()
  const [name, setName] = useState(defaultName)
  const [position, setPosition] = useState(defaultPosition ?? '')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState<PendingClaim | null>(null)
  const [isPending, startTransition] = useTransition()

  /** 참여가 확정된 뒤 공통으로 하는 일. */
  function settle(saved: Saved) {
    // 다시 찾아올 수 있게 이 브라우저의 최근 방 목록에 남긴다.
    rememberRoom(plannerId)
    // 서버가 쿠키로 신원을 알기 때문에 새로 그리면 내 선택이 복원된다.
    router.refresh()
    onDone?.(saved)
  }

  function submit(event: React.FormEvent) {
    event.preventDefault()
    setError(null)

    startTransition(async () => {
      const result = await joinPlanner({ plannerId, name, position })
      if (result.status === 'error') {
        setError(result.error)
        return
      }
      if (result.status === 'needs-claim') {
        setPending(result)
        return
      }
      settle({ name: result.name, position: result.position })
    })
  }

  function claim(candidate: PendingClaim) {
    setError(null)
    startTransition(async () => {
      const result = await claimParticipation({
        plannerId,
        participantId: candidate.participantId,
      })
      if (result.status === 'error') {
        setPending(null)
        setError(result.error)
        return
      }
      settle({ name: result.name, position: result.position })
    })
  }

  if (pending) {
    return (
      <div className="mx-auto w-full max-w-sm rounded-2xl border bg-card p-5 shadow-sm">
        <h2 className="text-lg font-semibold tracking-tight">이미 있는 이름이에요</h2>
        <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
          <span className="font-medium text-foreground">{participantLabel(pending)}</span> 님이
          이미 참여 중이에요
          {pending.slotCount > 0 && ` (가능 시간 ${pending.slotCount}칸 선택됨)`}. 다른 기기에서
          이어서 하시는 건가요?
        </p>

        <div className="mt-5 flex gap-2">
          <Button
            type="button"
            variant="outline"
            size="lg"
            className="h-12 flex-1"
            disabled={isPending}
            onClick={() => setPending(null)}
          >
            다른 이름 쓰기
          </Button>
          <Button
            type="button"
            size="lg"
            className="h-12 flex-1"
            disabled={isPending}
            onClick={() => claim(pending)}
          >
            {isPending && <LoaderCircle className="animate-spin" />}
            이어서 하기
          </Button>
        </div>
      </div>
    )
  }

  return (
    <form
      onSubmit={submit}
      className="mx-auto w-full max-w-sm rounded-2xl border bg-card p-5 shadow-sm"
    >
      <h2 className="text-lg font-semibold tracking-tight">
        {isEditing ? '이름과 포지션 바꾸기' : '이 방에서 쓸 이름'}
      </h2>
      <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
        결과 화면에서 누가 언제 가능한지 보여줄 때 씁니다. 다른 기기에서 접속할 때 같은 사람인지
        알아보는 데도 이 두 가지를 씁니다.
      </p>

      <div className="mt-4 space-y-2">
        <Label htmlFor="display-name">이름</Label>
        <Input
          id="display-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="예: 진수"
          maxLength={20}
          autoComplete="off"
          enterKeyHint="done"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'display-name-error' : undefined}
        />
        {error && (
          <p id="display-name-error" role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </div>

      <div className="mt-4">
        <PositionPicker value={position} onChange={setPosition} disabled={isPending} />
      </div>

      <div className="mt-5 flex gap-2">
        {isEditing && (
          <Button
            type="button"
            variant="outline"
            size="lg"
            className="h-12 flex-1"
            disabled={isPending}
            onClick={() => onDone?.()}
          >
            취소
          </Button>
        )}
        <Button
          type="submit"
          size="lg"
          className="h-12 flex-1"
          disabled={isPending || name.trim() === ''}
        >
          {isPending && <LoaderCircle className="animate-spin" />}
          {isEditing ? '저장' : '참여 시작'}
        </Button>
      </div>
    </form>
  )
}
```

- [ ] **Step 3: `ParticipationPanel` 의 `JoinForm` 호출부와 표시 이름 맞추기**

`me` prop 에 `position` 을 추가하고, `nameOverride` 를 `Saved` 로 바꾼다. 세 곳을 수정한다.

Props 타입 (`components/planner/ParticipationPanel.tsx` 상단):

```tsx
  /** 이 방에서의 나. 아직 참여하지 않았으면 null */
  me: { participantId: string; name: string; position: string | null } | null
```

상태 선언 (`nameOverride` 를 교체):

```tsx
  /** RSC 갱신이 도착하기 전에 화면을 먼저 맞추는 데 쓴다. */
  const [savedOverride, setSavedOverride] = useState<{
    name: string
    position: string | null
  } | null>(null)

  /**
   * 방금 저장한 값이 있으면 그것을, 없으면 서버가 준 값을 쓴다.
   *
   * `savedOverride?.position ?? me.position` 로 쓰면 안 된다. 포지션을 **일부러 비운**
   * 경우 `savedOverride.position` 이 null 이라 `??` 가 서버의 옛 값으로 흘러가고,
   * 방금 지운 포지션이 화면에 되살아난다. 그 상태에서 연필을 누르면 지운 값이 폼에
   * 다시 채워져 저장 시 부활한다 — 객체 유무로 갈라야 한다.
   */
  const shown = savedOverride ?? { name: me.name, position: me.position }
```

수정 모드 분기:

```tsx
  if (editingName) {
    return (
      <div className="px-5 py-6">
        <JoinForm
          plannerId={plannerId}
          defaultName={savedOverride ? savedOverride.name : me.name}
          defaultPosition={savedOverride ? savedOverride.position : me.position}
          isEditing
          onDone={(saved) => {
            if (saved) setSavedOverride(saved)
            setEditingName(false)
          }}
        />
      </div>
    )
  }
```

"~ 님으로 참여 중" 버튼 안쪽:

```tsx
          <span className="truncate">
            <span className="font-medium">{shown.name}</span>
            {shown.position && (
              <span className="text-muted-foreground">
                {' · '}
                {shown.position}
              </span>
            )}
            <span className="text-muted-foreground"> 님으로 참여 중</span>
          </span>
```

미참여 분기의 `<JoinForm plannerId={plannerId} defaultName="" />` 는 그대로 둔다. (원래는 Task 5 에서 `ClaimList` 와 함께 다시 손댈 예정이었으나 Task 5 를 폐기했으므로 이 형태가 최종이다 — 다른 기기에서는 같은 이름·포지션을 입력해 되묻기를 통과한다.)

- [ ] **Step 4: 보드 페이지에서 position 전달**

`app/planner/[id]/(board)/page.tsx` 의 `me` prop:

```tsx
        me={me}
```

`getMyParticipation` 이 이미 `MyParticipation`(= `{ participantId, name, position }`)을 돌려주므로 필드를 다시 나열할 필요가 없다. 기존 `me ? { participantId: me.participantId, name: me.name } : null` 을 위처럼 줄인다.

- [ ] **Step 5: 타입·린트·빌드 확인**

Run: `npm run typecheck && npm run lint && npx next build`
Expected: 세 명령 모두 성공

- [ ] **Step 6: 브라우저로 확인**

```bash
npm run db:reset   # 마이그레이션 + 시드
npm run dev
```

1. 새 방을 만들고 참여 화면에서 이름 `진수`, 칩 `기타` 를 골라 참여 시작 → "진수 · 기타 님으로 참여 중"
2. 이름 옆 연필 → 포지션 칩 `베이스` 로 바꿔 저장 → "진수 · 베이스 님으로 참여 중"
3. "직접 입력" 칩 → `카혼` 입력 후 저장 → "진수 · 카혼 님으로 참여 중"
4. 같은 칩을 두 번 눌러 해제하고 저장 → "진수 님으로 참여 중" (포지션 없음)
5. **되묻기** — 시크릿 창에서 같은 방을 열고 `진수` + `카혼` 을 입력 → "이미 있는 이름이에요 / 진수 · 카혼 님이 이미 참여 중이에요" 확인 화면이 뜬다. "다른 이름 쓰기" → 폼으로 돌아온다. 다시 입력 후 "이어서 하기" → 원래 창에서 고른 칸이 그대로 보인다

- [ ] **Step 7: 커밋**

```bash
git add components/planner/PositionPicker.tsx components/planner/JoinForm.tsx components/planner/ParticipationPanel.tsx "app/planner/[id]/(board)/page.tsx"
git commit -m "feat(join): 포지션 입력과 중복 이름 되묻기

이름 칸 설명에서 '악기나 별명을 붙여도 좋아요' 를 뺐다. 그 문구가 이름과 꾸밈을
섞으라고 권해서, 같은 사람이 폰에서 '진수' PC에서 '진수(기타)' 를 입력하면 다른
사람이 되고 있었다.

포지션은 칩 + 직접 입력이다. 자유 입력만 두면 기타/일렉기타/일렉이 제각각 생기고,
목록만 두면 카혼을 적을 곳이 없다.

needs-claim 되묻기는 보안이 아니라 동명이인 사고 방지와 납득감을 위한 것이다.
조용히 이어받으면 '내가 안 칠했는데 칠해져 있다' 는 혼란이 생긴다."
```

---

### ~~Task 5: 이어받기 칩 목록 (`ClaimList`)~~ — 폐기

**이 태스크는 구현하지 않는다.** 신원 도용 경로라서 폐기했다.

Task 3 을 푸시한 뒤 드러난 사실: 신원 쿠키(`jam_guest`)의 값이 `participantId`
**그 자체**다. 그래서 participantId 가 화면으로 나가는 순간 그것은 표시용 식별자가
아니라 **자격 증명**이 된다. 아래 설계의 `listParticipants` 는 방문자 누구에게나
전원의 id 를 내려보내고, `ClaimList` 는 거기에 "그 사람이 되기" 버튼을 붙인다.

같은 구멍이 이미 세 곳에 있었고 `fix(security)` 커밋에서 모두 막았다:

1. `getResultData` → 결과 화면과 **인증 없는 공개 API** `/api/planners/[id]/summary`
2. `ManagePanel` 의 `participants` prop → 관리자가 아니어도 RSC 페이로드로 직렬화
   (그리지 않는 것과 보내지 않는 것은 다르다)
3. `claimParticipation` 이 클라이언트가 지정한 participantId 를 그대로 수용

그래서 지금 규칙은 이렇다:

- **participantId 는 참여하지 않은 사람에게 내보내지 않는다.** 표시에 필요한 것은
  이름과 포지션이고, 슬롯 참조는 명단 인덱스로 한다.
- **이어받기 대상은 클라이언트가 고르지 못한다.** 되묻기(`needs-claim`)를 통과한
  기기에만 서버가 `jam_claim` 쿠키(10분, 방 경로 스코프, httpOnly, 사용 즉시 삭제)를
  심고, `adoptParticipation` 은 그 쿠키만 근거로 쓴다.

**폐기 결정의 근거.** 위 규칙 아래에서는 "다른 기기에서는 이름을 다시 입력하지
않는다"는 이 태스크의 전제가 성립하지 않는다. 이름 없이 고를 수 있는 칩 목록은 곧
링크를 가진 누구나 한 번의 탭으로 남이 될 수 있다는 뜻이다 — id 대신 이름을 키로
삼아도 마찬가지다. 이름은 결과 화면에 이미 공개되어 있어 비밀이 아니다.

검토한 대안과 버린 이유:

- **(나) 이름만 보여주는 칩 + 되묻기 경유** — id 는 안 나가지만 탭 한 번으로 사칭이
  되므로, 막은 것을 UI 로 되돌리는 셈이다.
- **(다) 방 공유 링크와 별개인 비밀(방 암구호)** — 잔여 위험까지 없애는 유일한 안이나,
  노로그인 앱에 자격 증명 개념을 새로 들이는 설계·UI·저장 변경이 필요하다. 이
  계획의 범위를 넘는다. 필요해지면 별도 설계로 다룬다.

**대신 이어받기는 이렇게 동작한다.** 다른 기기에서 같은 이름·포지션을 입력하면
Task 4 의 되묻기 화면이 뜨고, 거기서 "이어서 하기"를 누르면 기존 참여를 가져온다.
Task 3·4 에서 이미 구현·검증했으므로 추가 작업이 없다.

**남는 위험(감수).** 이름과 포지션은 결과 화면에 공개되므로, 그것을 알고 입력하면
되묻기를 통과해 이어받을 수 있다. 없앤 것은 "주운 id 로 즉시 둔갑"이고 남은 것은
"이름·포지션을 알고 입력해야 함"이다. 링크를 아는 사람끼리 쓰는 조율 앱이라는 전제
아래 감수한다. 전제가 바뀌면 (다)를 꺼낸다.

<details>
<summary>폐기된 원래 설계 (참고용)</summary>

**Files:**
- Create: `components/planner/ClaimList.tsx`
- Modify: `lib/queries/planner.ts`
- Modify: `components/planner/ParticipationPanel.tsx` (미참여 분기)
- Modify: `app/planner/[id]/(board)/page.tsx`
- Modify: `app/planner/[id]/manage/page.tsx` (import 이름만)

**Interfaces:**
- Consumes: `claimParticipation` (Task 3)
- Produces:
  - `listParticipants(plannerId: string): Promise<{ id: string; name: string; position: string | null }[]>`
  - `<ClaimList plannerId={string} participants={{ id, name, position }[]} />`

- [ ] **Step 1: 쿼리 정리**

`lib/queries/planner.ts` 에서 `findParticipant` 를 **삭제한다.** 어디서도 쓰지 않고(주석도 "localStorage 토큰"이라 노로그인 개편 전 유물이다), 남겨두면 `position` 을 안 돌려주는 두 번째 조회 경로가 된다.

```bash
grep -rn "findParticipant" --include=*.ts --include=*.tsx . --exclude-dir=node_modules
```
Expected: `lib/queries/planner.ts` 의 정의 한 줄만 나온다 → 삭제해도 안전하다.

`listParticipantNames` 를 이름과 select 를 바꿔 교체한다:

```ts
/**
 * 방의 참여자 목록. 관리 화면 명단과 이어받기 칩이 함께 쓴다.
 *
 * 이름만 돌려주던 `listParticipantNames` 를 대신한다 — 포지션까지 필요해졌고,
 * 같은 모양을 두 번 조회할 이유가 없다.
 */
export async function listParticipants(plannerId: string) {
  return prisma.participant.findMany({
    where: { plannerId },
    select: { id: true, name: true, position: true },
    orderBy: { createdAt: 'asc' },
  })
}
```

`app/planner/[id]/manage/page.tsx` 의 import 와 호출을 바꾼다:

```tsx
import { getPlannerSummary, listParticipants } from '@/lib/queries/planner'
```
```tsx
  const [participants, canManage] = await Promise.all([listParticipants(id), canManagePlanner(id)])
```

- [ ] **Step 2: `ClaimList` 작성**

```tsx
'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { LoaderCircle, Smartphone } from 'lucide-react'
import { claimParticipation } from '@/lib/actions/participant'
import { rememberRoom } from '@/lib/storage'

type Claimable = { id: string; name: string; position: string | null }

type Props = {
  plannerId: string
  participants: Claimable[]
}

/**
 * 다른 기기에서 이미 참여한 사람이 자기 것을 이어받는다.
 *
 * 이름을 다시 입력하게 하지 않는 이유: 폰에서 "진수 · 기타" 로 참여한 사람이 PC에서
 * "일렉기타" 를 고르면 신원 키가 달라져 못 찾는다. 목록에서 탭하게 하면 재입력이
 * 없으니 그 실패 경로가 사라지고, 포지션이 함께 보여 동명이인은 사람이 구분한다.
 *
 * 이름 노출은 새로 생기는 문제가 아니다 — 결과 화면이 이미 참여 없이 열리고 거기에
 * 명단이 나온다.
 */
export function ClaimList({ plannerId, participants }: Props) {
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  const [claimingId, setClaimingId] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function claim(participantId: string) {
    setError(null)
    setClaimingId(participantId)
    startTransition(async () => {
      const result = await claimParticipation({ plannerId, participantId })
      if (result.status === 'error') {
        setClaimingId(null)
        setError(result.error)
        // 방장이 지웠을 수 있으므로 목록을 다시 읽는다.
        router.refresh()
        return
      }
      rememberRoom(plannerId)
      router.refresh()
    })
  }

  return (
    <div className="mx-auto w-full max-w-sm rounded-2xl border bg-card p-5 shadow-sm">
      <h2 className="text-lg font-semibold tracking-tight">이 방에 이미 참여했나요?</h2>
      <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
        내 이름을 누르면 다른 기기에서 고른 시간을 그대로 이어서 볼 수 있어요.
      </p>

      <ul className="mt-4 flex flex-wrap gap-1.5">
        {participants.map((participant) => (
          <li key={participant.id}>
            <button
              type="button"
              disabled={isPending}
              onClick={() => claim(participant.id)}
              className="flex h-10 items-center gap-1.5 rounded-full border px-3.5 text-sm transition-colors disabled:opacity-60"
            >
              {isPending && claimingId === participant.id ? (
                <LoaderCircle className="size-3.5 animate-spin" />
              ) : (
                <Smartphone className="size-3.5 shrink-0 text-muted-foreground" />
              )}
              <span className="font-medium">{participant.name}</span>
              {participant.position && (
                <span className="text-muted-foreground">· {participant.position}</span>
              )}
            </button>
          </li>
        ))}
      </ul>

      {error && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}
```

- [ ] **Step 3: `ParticipationPanel` 미참여 분기에 배치**

Props 에 추가:

```tsx
  /** 이어받기 후보. 아직 참여자가 없으면 빈 배열 */
  claimable: { id: string; name: string; position: string | null }[]
```

미참여 분기(`if (!me)`)의 `JoinForm` 자리를 바꾼다. **폼 위에** 목록을 두어, 다른 기기에서 온 사람은 거기서 끝나고 처음인 사람만 아래로 내려가게 한다:

```tsx
        {closed ? (
          <p className="mx-auto mb-4 flex max-w-sm items-center gap-2 rounded-xl bg-muted px-3.5 py-3 text-sm text-muted-foreground">
            <Lock className="size-4 shrink-0" />
            마감된 방이라 새로 참여할 수 없어요.
          </p>
        ) : (
          <>
            {/* 참여자가 없으면 의미가 없는 UI 다 — 첫 사람에게는 숨긴다. */}
            {claimable.length > 0 && (
              <>
                <ClaimList plannerId={plannerId} participants={claimable} />
                <p className="my-4 text-center text-sm text-muted-foreground">또는</p>
              </>
            )}
            <JoinForm plannerId={plannerId} defaultName="" />
          </>
        )}
```

`import { ClaimList } from '@/components/planner/ClaimList'` 를 파일 상단에 추가한다.

- [ ] **Step 4: 보드 페이지에서 목록 조회**

`app/planner/[id]/(board)/page.tsx` 의 데이터 조회부:

```tsx
  /* 서버가 쿠키로 신원을 알기 때문에 내 선택을 첫 렌더에 복원한다. */
  const me = await getMyParticipation(id)
  /* 참여 중이면 이어받기 목록이 필요 없다 — 그때는 조회하지 않는다. */
  const [mySlots, claimable] = await Promise.all([
    me ? getMyAvailability(id, me.participantId) : Promise.resolve([]),
    me ? Promise.resolve([]) : listParticipants(id),
  ])
```

`ParticipationPanel` 에 `claimable={claimable}` 를 넘기고, import 에 `listParticipants` 를 추가한다:

```tsx
import { getMyAvailability, getPlannerSummary, listParticipants } from '@/lib/queries/planner'
```

- [ ] **Step 5: 타입·린트·빌드 확인**

Run: `npm run typecheck && npm run lint && npx next build`
Expected: 세 명령 모두 성공

- [ ] **Step 6: 핵심 경로를 브라우저로 확인**

```bash
npm run dev
```

1. **이어받기** — 창 A 에서 방을 만들고 `진수` + `기타` 로 참여 → 6칸 칠하기 → 시크릿 창 B 에서 같은 링크 열기 → `[진수 · 기타]` 칩이 보인다 → 탭 → **6칸이 그대로 보인다** → B 에서 2칸 추가 → A 새로고침에 8칸
2. **첫 참여자** — 새 방을 만들고 참여 화면을 열면 `ClaimList` 가 보이지 않는다
3. **동명이인** — 창 B 에서 "또는" 아래 폼으로 `진수` + `베이스` 참여 → 두 참여가 공존하고 칩 목록에 `[진수 · 기타] [진수 · 베이스]` 둘 다 나온다
4. **사라진 참여** — 창 B 에서 칩 목록을 띄워둔 채, 관리 화면에서 그 참여자를 지우고 B 에서 칩 탭 → "그 참여가 사라졌어요. 새로 참여해 주세요." 가 뜨고 목록이 갱신된다
5. **마감** — 방을 마감하면 참여 화면에 "마감된 방이라 새로 참여할 수 없어요" 만 보이고 칩 목록이 사라진다

- [ ] **Step 7: 커밋**

```bash
git add components/planner/ClaimList.tsx components/planner/ParticipationPanel.tsx lib/queries/planner.ts "app/planner/[id]/(board)/page.tsx" "app/planner/[id]/manage/page.tsx"
git commit -m "feat(claim): 다른 기기에서 칩을 탭해 참여를 이어받는다

이름을 다시 입력하게 하지 않는 이유: 폰에서 '진수 · 기타' 로 참여한 사람이 PC에서
'일렉기타' 를 고르면 신원 키가 달라져 못 찾는다. 목록에서 탭하면 재입력이 없으니
그 실패 경로가 사라지고, 포지션이 함께 보여 동명이인은 사람이 구분한다.

칩 목록은 참여자가 있을 때만 보인다 — 첫 사람에게는 의미가 없다.
이름 노출은 새로 생기는 문제가 아니다. 결과 화면이 이미 참여 없이 열린다.

listParticipantNames 를 listParticipants 로 바꿨다(포지션 포함). 쓰이지 않는
findParticipant 는 지웠다 — 포지션을 안 돌려주는 두 번째 조회 경로가 된다."
```

</details>

> 위 원문의 "이름 노출은 새로 생기는 문제가 아니다"는 맞지만, 문제는 이름 노출이
> 아니라 **id 노출**이었다. 이름은 표시용이고 id 는 자격 증명이라 성질이 다르다.
> 그 구분을 놓친 것이 이 설계의 결함이다.

---

### Task 6: 표시 지점 — 명단·결과·곡·메시지

**Files:**
- Modify: `lib/queries/availability.ts`
- Modify: `lib/queries/song.ts`
- Modify: `lib/queries/message.ts`
- Modify: `components/planner/ManagePanel.tsx`
- Modify: `components/schedule/SlotDetail.tsx`

**Interfaces:**
- Consumes: `participantLabel` (Task 1), `Participant.position` (Task 2)
- Produces: `ResultData.participants: { id: string; name: string; position: string | null }[]`

- [ ] **Step 1: 결과 데이터에 포지션 싣기**

`lib/queries/availability.ts` 의 타입과 select:

```ts
export type ResultData = {
  participants: { id: string; name: string; position: string | null }[]
  /** slotKey → participants 배열의 인덱스 목록 */
  bySlot: Record<string, number[]>
}
```
```ts
    prisma.participant.findMany({
      where: { plannerId },
      select: { id: true, name: true, position: true },
      orderBy: { createdAt: 'asc' },
    }),
```

`app/api/planners/[id]/summary/route.ts` 는 `getResultData` 결과를 그대로 펴서 보내므로 수정할 것이 없다.

- [ ] **Step 2: 곡 제안자와 메시지 작성자를 라벨로**

`lib/queries/song.ts` — select 에 `position` 을 넣고 `proposer` 조합을 바꾼다:

```ts
        participant: { select: { name: true, position: true } },
```
```ts
      proposer: song.participant ? participantLabel(song.participant) : null,
```

상단에 `import { participantLabel } from '@/lib/identity'` 를 추가한다. `SongItem.proposer` 주석도 갱신한다:

```ts
  /** 제안자 표시 이름 ("진수 · 기타"). 참여자가 삭제되면 null */
  proposer: string | null
```

`lib/queries/message.ts` — 같은 방식:

```ts
      participant: { select: { name: true, position: true } },
```
```ts
    author: row.participant ? participantLabel(row.participant) : null,
```
```ts
  /** 보낸 사람 표시 이름 ("진수 · 기타"). 참여자가 삭제되면 null */
  author: string | null
```

한 줄 텍스트로 충분한 자리이므로 구조를 넘기지 않고 문자열로 접는다. `SongsPanel`/`RoomPanel` 은 수정할 것이 없다.

- [ ] **Step 3: 관리 화면 명단**

`components/planner/ManagePanel.tsx` — Props 타입:

```tsx
  participants: { id: string; name: string; position: string | null }[]
```

명단 `<li>` 안쪽을 바꾼다. 이름은 그대로, 포지션은 흐리게 붙인다:

```tsx
                <span className="min-w-0 truncate text-sm">
                  {participant.name}
                  {participant.position && (
                    <span className="text-muted-foreground"> · {participant.position}</span>
                  )}
                </span>
```

`aria-label` 과 토스트 문구는 라벨을 쓴다 — 동명이인이 있을 때 어느 쪽을 지우는지 읽혀야 한다:

```tsx
                  aria-label={`${participantLabel(participant)} 참여 취소`}
```
```tsx
                      `${participantLabel(participant)} 님을 지웠어요`
```

상단에 `import { participantLabel } from '@/lib/identity'` 를 추가한다.

- [ ] **Step 4: 결과 화면 슬롯 상세**

`components/schedule/SlotDetail.tsx` — Props 타입:

```tsx
  participants: { id: string; name: string; position: string | null }[]
```

가능한 사람 칩과 안 되는 사람 칩 양쪽에 포지션을 붙인다. 기존 클래스는 그대로 두고 내용만 바꾼다:

```tsx
            >
              {p.name}
              {p.position && <span className="font-normal opacity-70"> · {p.position}</span>}
            </li>
```

안 되는 사람 칩(`line-through` 쪽)도 같게 바꾼다:

```tsx
              >
                {p.name}
                {p.position && <span className="opacity-70"> · {p.position}</span>}
              </li>
```

- [ ] **Step 5: 시드에 포지션 부여**

`prisma/seed.mts` 의 `legacyNames` 아래에 포지션을 붙인다. 레거시 이름을 가진 `지수`·`민호` 는
Task 2 의 마이그레이션 검증용이므로 `position` 을 주지 않고, `하늘`·`도윤` 에만 준다:

```ts
/** 레거시 이름이 아닌 참여자에게 줄 포지션. 화면에서 포지션 표시를 확인하는 용도다. */
const positions: Record<string, string> = {
  하늘: '보컬',
  도윤: '베이스',
}
```

`prisma.participant.create` 의 `data` 를 바꾼다:

```ts
    data: {
      plannerId: planner.id,
      userId: demoUsers.get(name),
      name: legacyNames[name] ?? name,
      position: positions[name] ?? null,
      nameKey: identityKeyOf(legacyNames[name] ?? name),
      positionKey: identityKeyOf(positions[name] ?? null),
    },
```

- [ ] **Step 6: 타입·린트·빌드·테스트 확인**

Run: `npm run typecheck && npm run lint && npx vitest run && npx next build`
Expected: 모두 성공

- [ ] **Step 7: 브라우저로 표시 확인**

```bash
npm run db:reset
npm run dev
```

1. 결과 화면에서 칸을 탭 → 가능한 사람 칩에 `하늘 · 보컬` 처럼 포지션이 흐리게 붙고, 포지션이 없는 `지수(기타)`·`민호(대타)` 는 이름만 나온다
2. 관리 화면 명단에 포지션이 보이고, 지우기 버튼 토스트가 "하늘 · 보컬 님을 지웠어요" 로 나온다
3. 곡 목록의 제안자와 회의실 메시지 작성자가 `도윤 · 베이스` 로 보인다 (시드의 곡 제안자는 지수·민호·하늘·도윤 네 명이다)
4. **시드의 레거시 이름은 분해되지 않는다** — 시드가 심은 `지수(기타)` 는 이름에 그대로 남는다. 시드가 마이그레이션 **후에** 돌기 때문이다. 이는 정상이며, 분해 SQL 자체는 Task 2 Step 6 에서 검증했다

- [ ] **Step 8: 커밋**

```bash
git add lib/queries/availability.ts lib/queries/song.ts lib/queries/message.ts components/planner/ManagePanel.tsx components/schedule/SlotDetail.tsx prisma/seed.mts
git commit -m "feat(display): 명단·결과·곡·메시지에 포지션 표시

UI 가 신경 쓰는 곳에는 구조를, 신경 쓰지 않는 곳에는 문자열을 넘긴다.
명단과 결과 칩은 포지션을 흐리게 보여주려고 { name, position } 을 그대로 받고,
곡 제안자와 메시지 작성자는 한 줄 텍스트라 participantLabel 로 접는다.

관리 화면의 지우기 aria-label 과 토스트도 라벨을 쓴다 — 동명이인이 있을 때
어느 쪽을 지우는지 읽혀야 한다."
```

---

## 마지막 확인 (모든 태스크 후)

- [ ] `npm run typecheck && npm run lint && npx vitest run && npx next build` 전부 통과
- [ ] `git log --oneline` 에 Task 1~6 커밋 6개가 있다
- [ ] 설계 문서 8절의 시나리오 9개를 순서대로 확인한다. Task 별 확인에서 빠진 것:
  - **이름 충돌** — 참여 중에 이름·포지션을 방의 다른 사람과 같게 바꾸면 "그 이름과 포지션은 이미 다른 분이 쓰고 있어요"
  - **마감된 방에서 칩 탭** — 칩 목록 자체가 숨지만, 마감 후에도 열려 있던 탭에서 칩을 누르면 "마감된 방이에요"
- [ ] `docs/superpowers/specs/2026-07-30-cross-device-identity-design.md` 와 어긋난 구현이 있으면 설계 문서를 고쳐 실제와 맞춘다 (`lib/identity.ts` 파일 배치는 이미 이 계획의 File Structure 에 근거를 적어 두었다)
