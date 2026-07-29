'use server'

import { nanoid } from 'nanoid'
import { redirect } from 'next/navigation'
import { prisma } from '@/lib/db'
import { getActionUser } from '@/lib/auth'
import { parseDateOnly } from '@/lib/slots'
import { createPlannerSchema, toFieldErrors } from '@/lib/validation/planner'

export type CreatePlannerState = {
  /** 필드별 첫 오류. 폼이 각 입력 아래에 그대로 보여준다. */
  fieldErrors?: Record<string, string>
  /** 폼 전체에 해당하는 오류. */
  formError?: string
}

/** 공유 링크에 들어가는 길이. 62^10 이면 충돌 확률은 무시할 수 있다. */
const ID_LENGTH = 10
const ID_ATTEMPTS = 5

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    (error as { code?: unknown }).code === 'P2002'
  )
}

/**
 * 일정을 만들고 공유 화면으로 보낸다.
 *
 * 성공하면 `redirect` 가 흐름을 끊으므로 반환값이 없다. 실패했을 때만
 * 오류 상태를 돌려주며, 폼은 그 값을 그대로 렌더한다.
 */
export async function createPlanner(input: unknown): Promise<CreatePlannerState> {
  // 만든 사람이 곧 관리자다. 로그인 없이는 일정을 만들 수 없다.
  const session = await getActionUser()
  if (!session.ok) return { formError: session.error }

  const parsed = createPlannerSchema.safeParse(input)
  if (!parsed.success) {
    return { fieldErrors: toFieldErrors(parsed.error) }
  }

  const v = parsed.data
  const data = {
    ownerId: session.user.id,
    title: v.title,
    description: v.description === '' ? null : v.description,
    startDate: parseDateOnly(v.startDate),
    endDate: parseDateOnly(v.endDate),
    startMinute: v.startMinute,
    endMinute: v.endMinute,
    slotMinutes: v.slotMinutes,
    timezone: v.timezone,
  }

  let created: { id: string } | null = null

  for (let attempt = 0; attempt < ID_ATTEMPTS; attempt++) {
    try {
      created = await prisma.planner.create({
        data: { id: nanoid(ID_LENGTH), ...data },
        select: { id: true },
      })
      break
    } catch (error) {
      // 아주 드물게 id 가 겹치면 새 id 로 다시 시도한다.
      if (isUniqueViolation(error) && attempt < ID_ATTEMPTS - 1) continue

      console.error('createPlanner failed', error)
      return { formError: '일정을 만들지 못했어요. 잠시 후 다시 시도해 주세요.' }
    }
  }

  if (!created) {
    return { formError: '일정을 만들지 못했어요. 잠시 후 다시 시도해 주세요.' }
  }

  /* 관리 권한이 계정에 붙었으므로 더 이상 URL 로 키를 넘기지 않는다.
     예전에는 여기서 adminKey 를 쿼리로 전달해 브라우저에 저장해야 했다. */
  // redirect 는 제어 흐름 예외를 던지므로 try/catch 밖에서 호출해야 한다.
  redirect(`/planner/${created.id}/share`)
}
