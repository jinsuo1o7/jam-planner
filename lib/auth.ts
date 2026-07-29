import 'server-only'

import { redirect } from 'next/navigation'
import { auth } from '@/auth'

/**
 * 세션을 읽는 유일한 경로.
 *
 * 참여·투표·관리가 모두 로그인 기반이므로, 모든 화면과 Server Action 이
 * 여기를 통해 신원을 얻는다.
 */

export type SessionUser = {
  id: string
  name: string | null
  image: string | null
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const session = await auth()
  const user = session?.user
  if (!user?.id) return null
  return { id: user.id, name: user.name ?? null, image: user.image ?? null }
}

/**
 * 로그인이 필요한 화면에서 쓴다. 로그인 후 원래 보던 곳으로 돌아오도록
 * callbackUrl 을 붙여 보낸다.
 */
export async function requireSessionUser(callbackUrl: string): Promise<SessionUser> {
  const user = await getSessionUser()
  if (!user) redirect(`/signin?callbackUrl=${encodeURIComponent(callbackUrl)}`)
  return user
}

/** Server Action 용. 리다이렉트 대신 실패를 값으로 돌려준다. */
export async function getActionUser(): Promise<
  { ok: true; user: SessionUser } | { ok: false; error: string }
> {
  const user = await getSessionUser()
  if (!user) return { ok: false, error: '로그인이 필요해요. 다시 로그인해 주세요.' }
  return { ok: true, user }
}
