import 'server-only'

import { cookies } from 'next/headers'

/**
 * 로그인 없는 신원 (노로그인 버전).
 *
 * 예전에는 participantId 를 localStorage 에 뒀는데, 그러면 서버가 렌더 시점에
 * 신원을 몰라서 마운트 후 한 번 더 요청해야 했다. 여기서는 **서버가 설정하는
 * httpOnly 쿠키**를 쓴다 — 서버가 첫 렌더부터 "이 사람이 누구인지" 알기 때문에
 * 내 선택을 SSR 로 복원할 수 있고, JS 로 값을 훔쳐갈 수도 없다.
 *
 * 쿠키 경로를 방마다 좁혀 두는 이유: 이름이 같아도 방별로 다른 값을 가질 수 있고,
 * 다른 방 요청에는 실려 가지 않아 헤더가 불필요하게 커지지 않는다.
 */

const GUEST = 'jam_guest'
const ADMIN = 'jam_admin'
const CLAIM = 'jam_claim'
/** 1년. 브라우저를 지우지 않는 한 계속 이어서 수정할 수 있다. */
const MAX_AGE = 60 * 60 * 24 * 365
/**
 * 10분. 되묻기 화면에서 결정하기에 넉넉하고, 방치된 제안이 오래 남지 않는다.
 * 신원 쿠키와 달리 짧게 두는 이유는 이 값이 "남의 참여를 가져올 수 있는 표"이기 때문이다.
 */
const CLAIM_MAX_AGE = 60 * 10

const scope = (plannerId: string) => `/planner/${plannerId}`

export async function readGuestParticipantId(plannerId: string): Promise<string | null> {
  const store = await cookies()
  void plannerId // 경로 스코프 덕분에 이름만으로 해당 방의 값이 읽힌다
  return store.get(GUEST)?.value ?? null
}

export async function writeGuestParticipantId(plannerId: string, participantId: string) {
  const store = await cookies()
  store.set(GUEST, participantId, {
    path: scope(plannerId),
    httpOnly: true,
    sameSite: 'lax',
    maxAge: MAX_AGE,
    secure: process.env.NODE_ENV === 'production',
  })
}

export async function clearGuestParticipantId(plannerId: string) {
  const store = await cookies()
  store.set(GUEST, '', { path: scope(plannerId), maxAge: 0 })
}

/**
 * 이어받기 제안을 이 기기에 심는다.
 *
 * 이름·포지션이 이미 있어 되묻는 순간에만 서버가 심는다. 이 쿠키가 "이 사람은
 * 그 이름과 포지션을 실제로 입력했다"는 유일한 근거이므로, 이어받기는 클라이언트가
 * 보내는 participantId 를 받지 않고 이 값만 쓴다. 목록에서 남의 id 를 주워 와도
 * 통하지 않게 하려는 것이다.
 */
export async function writeClaimOffer(plannerId: string, participantId: string) {
  const store = await cookies()
  store.set(CLAIM, participantId, {
    path: scope(plannerId),
    httpOnly: true,
    sameSite: 'lax',
    maxAge: CLAIM_MAX_AGE,
    secure: process.env.NODE_ENV === 'production',
  })
}

export async function readClaimOffer(plannerId: string): Promise<string | null> {
  const store = await cookies()
  void plannerId // 경로 스코프 덕분에 다른 방의 제안은 애초에 실려오지 않는다
  return store.get(CLAIM)?.value ?? null
}

/** 한 번 쓰고 지운다. 남겨두면 만료까지 다시 쓸 수 있는 표가 된다. */
export async function clearClaimOffer(plannerId: string) {
  const store = await cookies()
  store.set(CLAIM, '', { path: scope(plannerId), maxAge: 0 })
}

export async function readAdminKey(plannerId: string): Promise<string | null> {
  const store = await cookies()
  void plannerId
  return store.get(ADMIN)?.value ?? null
}

/**
 * 방을 만든 브라우저에 관리자 키를 심는다.
 *
 * 예전에는 이 키를 URL 쿼리로 넘겨 클라이언트가 localStorage 에 저장했는데,
 * 그러면 주소를 복사해 공유할 때 키가 새어나갈 수 있었다. 서버가 직접
 * httpOnly 쿠키로 심으면 그 경로가 없다.
 */
export async function writeAdminKey(plannerId: string, adminKey: string) {
  const store = await cookies()
  store.set(ADMIN, adminKey, {
    path: scope(plannerId),
    httpOnly: true,
    sameSite: 'lax',
    maxAge: MAX_AGE,
    secure: process.env.NODE_ENV === 'production',
  })
}
