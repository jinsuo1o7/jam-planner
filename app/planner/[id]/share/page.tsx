import type { Metadata } from 'next'
import Link from 'next/link'
import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import { CalendarCheck, ChartNoAxesColumn, CircleCheckBig } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { ShareLinkField } from '@/components/share/ShareLinkField'
import { SaveAdminKey } from '@/components/planner/SaveAdminKey'
import { prisma } from '@/lib/db'
import { formatDateOnly, formatMinuteOfDay } from '@/lib/slots'

export const metadata: Metadata = {
  title: '링크 공유',
}

type Props = {
  params: Promise<{ id: string }>
  searchParams: Promise<{ key?: string | string[] }>
}

async function resolveOrigin(): Promise<string> {
  if (process.env.NEXT_PUBLIC_APP_URL) return process.env.NEXT_PUBLIC_APP_URL
  const h = await headers()
  const host = h.get('host') ?? 'localhost:3000'
  const proto = h.get('x-forwarded-proto') ?? (host.startsWith('localhost') ? 'http' : 'https')
  return `${proto}://${host}`
}

export default async function SharePage({ params, searchParams }: Props) {
  const { id } = await params
  const { key } = await searchParams

  const planner = await prisma.planner.findUnique({
    where: { id },
    select: {
      id: true,
      title: true,
      startDate: true,
      endDate: true,
      startMinute: true,
      endMinute: true,
      slotMinutes: true,
      adminKey: true,
    },
  })

  if (!planner) notFound()

  const providedKey = Array.isArray(key) ? key[0] : key
  const isOwner = providedKey === planner.adminKey
  const url = `${await resolveOrigin()}/planner/${planner.id}`

  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col px-5 pt-10 pb-10">
      {isOwner && <SaveAdminKey plannerId={planner.id} adminKey={planner.adminKey} />}

      <div className="flex size-12 items-center justify-center rounded-2xl bg-accent text-primary">
        <CircleCheckBig className="size-6" />
      </div>

      <h1 className="mt-5 text-2xl font-semibold tracking-tight">일정을 만들었어요</h1>
      <p className="mt-2 text-muted-foreground">
        이 링크를 보내면 각자 가능한 시간을 칠할 수 있어요.
      </p>

      <section className="mt-7 rounded-2xl border bg-card p-4 shadow-sm">
        <h2 className="text-sm font-medium">{planner.title}</h2>
        <p className="tabular mt-1 text-sm text-muted-foreground">
          {formatDateOnly(planner.startDate)} → {formatDateOnly(planner.endDate)}
          <span className="mx-1.5 text-border">·</span>
          {formatMinuteOfDay(planner.startMinute)}–
          {planner.endMinute === 1440 ? '24:00' : formatMinuteOfDay(planner.endMinute)}
          <span className="mx-1.5 text-border">·</span>
          {planner.slotMinutes}분 단위
        </p>

        <ShareLinkField url={url} />
      </section>

      <div className="mt-6 grid gap-2.5">
        <Button asChild size="lg" className="h-12">
          <Link href={`/planner/${planner.id}`}>
            <CalendarCheck />내 가능한 시간 고르기
          </Link>
        </Button>
        <Button asChild variant="outline" size="lg" className="h-12">
          <Link href={`/planner/${planner.id}/result`}>
            <ChartNoAxesColumn />
            결과 보기
          </Link>
        </Button>
      </div>

      {isOwner && (
        <p className="mt-6 text-xs leading-relaxed text-muted-foreground">
          관리자 권한을 이 기기에 저장했어요. 이 기기에서 일정을 수정하거나 마감할 수 있습니다.
        </p>
      )}
    </main>
  )
}
