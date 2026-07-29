/**
 * localStorage 접근을 한곳으로 모은다.
 *
 * 키를 문자열로 흩뿌리면 Step 이 진행될수록 어긋나기 때문에 전부 여기서 만든다.
 * Safari 사생활 보호 모드처럼 저장소 접근 자체가 예외를 던지는 환경이 있으므로
 * 모든 접근을 감싼다. 저장이 안 되는 것은 이 앱에서 치명적이지 않다
 * (이름을 다시 입력하면 된다).
 */

export const storageKeys = {
  /** 해당 일정에서 나를 가리키는 participantId */
  participant: (plannerId: string) => `jam:p:${plannerId}`,
  /** 해당 일정의 관리자 키 */
  admin: (plannerId: string) => `jam:admin:${plannerId}`,
  /** 마지막으로 사용한 이름 — 다음 일정에서 기본값으로 제안한다 */
  recentName: 'jam:recent-name',
  /** 최근에 만들거나 참여한 일정 id 목록 (최신순) */
  plannerIndex: 'jam:planners',
} as const

export function readLocal(key: string): string | null {
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}

export function writeLocal(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value)
  } catch {
    // 저장소를 못 쓰는 환경 — 무시한다.
  }
}

export function removeLocal(key: string): void {
  try {
    window.localStorage.removeItem(key)
  } catch {
    // 무시
  }
}

/* ------------------------------------------------------------------ */
/* 최근 일정 목록                                                      */
/* ------------------------------------------------------------------ */

/**
 * 로그인이 없으므로 "내가 만든 일정"을 서버가 알 수 없다.
 * 그래서 만들거나 참여한 일정 id 를 브라우저에 순서대로 남겨두고,
 * 랜딩에서 그 목록으로 다시 들어갈 수 있게 한다.
 */
const MAX_REMEMBERED = 20

function parseIndex(raw: string | null): string[] {
  if (!raw) return []
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter((id): id is string => typeof id === 'string')
  } catch {
    return []
  }
}

/** 접두사로 저장된 키에서 일정 id 를 긁어온다 (순서 정보 없는 예전 데이터 대비). */
function scanPlannerIds(): string[] {
  const ids = new Set<string>()
  try {
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i)
      if (!key) continue
      if (key.startsWith('jam:p:')) ids.add(key.slice('jam:p:'.length))
      else if (key.startsWith('jam:admin:')) ids.add(key.slice('jam:admin:'.length))
    }
  } catch {
    return []
  }
  return [...ids]
}

export type RememberedPlanner = { id: string; isAdmin: boolean }

/* useSyncExternalStore 는 getSnapshot 이 같은 값을 돌려주기를 요구한다
   (매번 새 배열을 만들면 무한 렌더가 된다). 그래서 결과를 memo 하고,
   목록을 바꾸는 곳에서만 무효화한다. */
let cached: RememberedPlanner[] | null = null

function computeRemembered(): RememberedPlanner[] {
  const ordered = parseIndex(readLocal(storageKeys.plannerIndex))
  const seen = new Set(ordered)
  const extras = scanPlannerIds().filter((id) => !seen.has(id))

  return [...ordered, ...extras].slice(0, MAX_REMEMBERED).map((id) => ({
    id,
    isAdmin: readLocal(storageKeys.admin(id)) !== null,
  }))
}

/** 최신순 목록. 순서 목록을 우선하고, 누락된 것은 키 스캔으로 보충한다. */
export function listRememberedPlanners(): RememberedPlanner[] {
  return (cached ??= computeRemembered())
}

/** 목록 맨 앞으로 올린다. 이미 있으면 중복 없이 위치만 옮긴다. */
export function rememberPlanner(plannerId: string): void {
  const rest = listRememberedPlanners()
    .map((entry) => entry.id)
    .filter((id) => id !== plannerId)
  writeLocal(storageKeys.plannerIndex, JSON.stringify([plannerId, ...rest].slice(0, MAX_REMEMBERED)))
  cached = null
}

/** 목록에서 지운다. 관리자 키와 참여자 토큰도 함께 정리한다. */
export function forgetPlanner(plannerId: string): void {
  const rest = listRememberedPlanners()
    .map((entry) => entry.id)
    .filter((id) => id !== plannerId)
  writeLocal(storageKeys.plannerIndex, JSON.stringify(rest))
  removeLocal(storageKeys.admin(plannerId))
  removeLocal(storageKeys.participant(plannerId))
  cached = null
}
