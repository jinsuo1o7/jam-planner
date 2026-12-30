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
 * 신원 쿠키는 요구하지 않지만, 되묻기 단계에서 서버가 심은 이어받기 제안 쿠키는
 * 반드시 있어야 한다. 이어받을 대상을 클라이언트가 지정하지 못하게 하려는 것이다 —
 * 지정할 수 있으면 화면에 실려 나간 남의 id 로 아무나 둔갑할 수 있다.
 *
 * 마감된 방에서는 거부한다 — 마감 후에는 새 참여도 막고 있는데 이어받기만 열어 두면
 * 앞뒤가 맞지 않고, 결과 화면은 참여 없이도 볼 수 있어 잃는 것도 없다.
 */
export async function claimParticipation(input: unknown): Promise<ClaimResult> {
  const parsed = claimParticipationSchema.safeParse(input)
  if (!parsed.success) return { status: 'error', error: '참여 정보를 찾을 수 없어요' }
  const { plannerId } = parsed.data

  const open = await requireOpenPlanner(plannerId)
  if (!open.ok) return { status: 'error', error: open.error }

  const adopted = await adoptParticipation(plannerId)
  if (!adopted.ok) return { status: 'error', error: adopted.error }

  revalidatePath(`/planner/${plannerId}`)
  return { status: 'joined', ...adopted.value }
}
