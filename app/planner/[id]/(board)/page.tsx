import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { ParticipationPanel } from '@/components/planner/ParticipationPanel'
import { getPlannerSummary } from '@/lib/queries/planner'

type Props = { params: Promise<{ id: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params
  const planner = await getPlannerSummary(id)
  if (!planner) return { title: '일정을 찾을 수 없어요' }
  return {
    title: planner.title,
    description: planner.description ?? '가능한 시간을 골라 주세요.',
  }
}

export default async function ParticipatePage({ params }: Props) {
  const { id } = await params
  const planner = await getPlannerSummary(id)
  if (!planner) notFound()

  return (
    <>
      {planner.description && (
        <p className="px-5 pt-4 text-sm leading-relaxed whitespace-pre-line text-muted-foreground">
          {planner.description}
        </p>
      )}
      <ParticipationPanel
        plannerId={planner.id}
        grid={planner.grid}
        closed={planner.closedAt !== null}
      />
    </>
  )
}
