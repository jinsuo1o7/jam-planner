/**
 * 표시 이름과 신원 키의 규칙.
 *
 * `server-only` 를 붙이지 않는다 — 포지션 칩 목록과 라벨 조합은 클라이언트 폼에서도 쓴다.
 * 그래서 이 파일에는 DB 접근을 두지 않는다.
 *
 * 여기서 정한 정규화 규칙은 SQL 쪽과 일치해야 한다. 어긋나면 신원 키가 맞지 않아
 * 그 사람은 다른 기기에서 자기 참여를 찾을 수 없다.
 *
 * **SQL 로 옮길 때는 `regexp_replace(v, '\s+', ' ', 'g')` 만으로는 부족하다.**
 * Postgres 의 `\s` 는 ASCII 공백류와 U+3000 만 잡고 U+00A0(줄바꿈 없는 공백) 등은
 * 잡지 않는데, JavaScript 의 `\s` 는 그것들까지 잡는다. 그래서 SQL 에서는 비ASCII
 * 공백을 `translate` 로 먼저 일반 공백으로 바꾼 뒤 `regexp_replace` 를 걸어야 한다.
 * 실제 목록은 마이그레이션 `add_participant_position` 의 1.5 단계에 있다.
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
export const POSITION_CHIPS = [
  '보컬(남)',
  '보컬(여)',
  '리드기타',
  '리듬기타',
  '베이스',
  '드럼',
  '키보드',
] as const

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
