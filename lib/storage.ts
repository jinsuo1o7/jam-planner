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
