import { getResultData } from '@/lib/queries/availability'
import { getPlannerSummary } from '@/lib/queries/planner'

/**
 * 결과 화면이 주기적으로 다시 읽는 집계 데이터.
 *
 * 참여자가 응답하는 동안 화면을 열어 둔 사람에게도 갱신이 보여야 하므로
 * 캐시하지 않는다.
 */
export async function GET(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params

  const planner = await getPlannerSummary(id)
  if (!planner) {
    return Response.json({ error: '일정을 찾을 수 없어요' }, { status: 404 })
  }

  const data = await getResultData(id, planner.grid)

  return Response.json(
    { ...data, participantCount: planner.participantCount },
    { headers: { 'cache-control': 'no-store' } }
  )
}
