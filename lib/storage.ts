/**
 * localStorage 접근을 한곳으로 모은다.
 *
 * 소셜 로그인 도입 후 신원은 서버 세션이 담당하므로, 브라우저에 남는 것은
 * 로그인 이전에 만든 일정의 관리자 키 하나뿐이다. 그 키는 관리 화면에서
 * "내 계정에 연결"(claim)에만 쓰이고, 연결이 끝나면 필요 없어진다.
 *
 * Safari 사생활 보호 모드처럼 저장소 접근 자체가 예외를 던지는 환경이 있으므로
 * 모든 접근을 감싼다.
 */

export const storageKeys = {
  /** 로그인 이전에 발급된 해당 일정의 관리자 키 (레거시) */
  admin: (plannerId: string) => `jam:admin:${plannerId}`,
} as const

export function readLocal(key: string): string | null {
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}

export function removeLocal(key: string): void {
  try {
    window.localStorage.removeItem(key)
  } catch {
    // 저장소를 못 쓰는 환경 — 무시한다.
  }
}
