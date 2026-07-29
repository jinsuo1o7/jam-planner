/**
 * localStorage 접근을 한곳으로 모은다 (노로그인 버전).
 *
 * 신원과 관리 권한은 서버가 심은 httpOnly 쿠키가 담당한다. 여기서 다루는 것은
 * **이 브라우저가 들렀던 방 목록**뿐이다 — 계정이 없어서 서버가 "내 방"을 알 수
 * 없으므로, 다시 찾아올 수 있게 브라우저에 남긴다.
 *
 * Safari 사생활 보호 모드처럼 저장소 접근 자체가 예외를 던지는 환경이 있으므로
 * 모든 접근을 감싼다. 저장이 안 되는 것은 치명적이지 않다 — 링크로 들어오면 된다.
 */

const INDEX_KEY = 'jam:rooms'
const MAX_REMEMBERED = 20

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}

function write(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value)
  } catch {
    // 무시
  }
}

function parse(raw: string | null): string[] {
  if (!raw) return []
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter((id): id is string => typeof id === 'string')
  } catch {
    return []
  }
}

/* useSyncExternalStore 는 getSnapshot 이 같은 값을 돌려주기를 요구한다
   (매번 새 배열을 만들면 무한 렌더가 된다). 결과를 memo 하고 목록을 바꿀 때만 비운다. */
let cached: string[] | null = null

export function listRememberedRoomIds(): string[] {
  return (cached ??= parse(read(INDEX_KEY)))
}

/** 목록 맨 앞으로 올린다. 이미 있으면 중복 없이 위치만 옮긴다. */
export function rememberRoom(plannerId: string): void {
  const next = [plannerId, ...listRememberedRoomIds().filter((id) => id !== plannerId)]
  write(INDEX_KEY, JSON.stringify(next.slice(0, MAX_REMEMBERED)))
  cached = null
}

export function forgetRoom(plannerId: string): void {
  write(INDEX_KEY, JSON.stringify(listRememberedRoomIds().filter((id) => id !== plannerId)))
  cached = null
}
