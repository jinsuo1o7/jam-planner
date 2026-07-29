import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { QueryProvider } from '@/components/providers/QueryProvider'
import { ResultPanel } from '@/components/planner/ResultPanel'
import { getResultData } from '@/lib/queries/availability'
import { getPlannerSummary } from '@/lib/queries/planner'

type Props = { params: Promise<{ id: string }> }

export const metadata: Metadata = {
  title: '결과',
}

export default async function ResultPage({ params }: Props) {
  const { id } = await params

  const planner = await getPlannerSummary(id)
  if (!planner) notFound()

  // 최초 화면은 서버에서 완성해 보내고, 이후 갱신만 클라이언트가 맡는다.
  const initialData = await getResultData(id, planner.grid)

  return (
    <QueryProvider>
      <ResultPanel plannerId={planner.id} grid={planner.grid} initialData={initialData} />
    </QueryProvider>
  )
}
