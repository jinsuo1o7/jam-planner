'use server'

import { revalidatePath } from 'next/cache'
import { ensureParticipation, requireOpenPlanner } from '@/lib/participant'
import { joinPlannerSchema } from '@/lib/validation/participant'

export type JoinResult =
  | { ok: true; participantId: string; name: string }
  | { ok: false; error: string }

/**
 * 이 일정에 참여를 시작한다(또는 표시 이름을 바꾼다).
 *
 * 신원은 세션이 정하므로 여기서 받는 이름은 "표시용"일 뿐이다.
 * 이름이 겹쳐도 상관없다 — 같은 사람인지는 userId 로 판정한다.
 */
export async function joinPlanner(input: unknown): Promise<JoinResult> {
  const parsed = joinPlannerSchema.safeParse(input)
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? '이름을 확인해 주세요' }
  }
  const { plannerId, name } = parsed.data

  const open = await requireOpenPlanner(plannerId)
  if (!open.ok) return { ok: false, error: open.error }

  const result = await ensureParticipation(plannerId, name)
  if (!result.ok) return { ok: false, error: result.error }

  // 서버가 신원을 알기 때문에 새로 고치면 내 선택이 그대로 복원된다.
  revalidatePath(`/planner/${plannerId}`)

  return { ok: true, participantId: result.value.participantId, name: result.value.name }
}
