import { formatMinuteOfDay, parseDateOnly } from '@/lib/slots'
import { cn } from '@/lib/utils'

/** 미리보기에 그릴 최대 칸 수. 넘으면 잘라내고 "+N" 으로 알린다. */
const MAX_PREVIEW_COLUMNS = 14
const MAX_PREVIEW_ROWS = 10

type Props = {
  days: number
  rows: number
  startDate: string
  endDate: string
  startMinute: number
  endMinute: number
  className?: string
}

const weekdayFormatter = new Intl.DateTimeFormat('ko-KR', {
  weekday: 'narrow',
  timeZone: 'UTC',
})

/** date-only 문자열은 UTC 자정이므로 요일도 UTC 기준으로 읽어야 한다. */
function weekdayLabels(startDate: string, count: number): string[] {
  const start = parseDateOnly(startDate)
  return Array.from({ length: count }, (_, i) =>
    weekdayFormatter.format(new Date(start.getTime() + i * 86_400_000))
  )
}

/**
 * 만들려는 시간표의 모양을 그대로 보여준다.
 * 입력을 바꾸면 격자가 같이 변해서, 만들기 전에 결과를 확인할 수 있다.
 */
export function GridPreview({
  days,
  rows,
  startDate,
  endDate,
  startMinute,
  endMinute,
  className,
}: Props) {
  const total = days * rows
  const shownColumns = Math.min(days, MAX_PREVIEW_COLUMNS)
  const shownRows = Math.min(rows, MAX_PREVIEW_ROWS)
  const labels = weekdayLabels(startDate, shownColumns)

  return (
    <div
      className={cn(
        'rounded-2xl border bg-card p-4 shadow-sm',
        className
      )}
    >
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-sm font-medium">미리보기</p>
        <p className="tabular text-sm text-muted-foreground">
          {days}일 × {rows}칸
          <span className="mx-1.5 text-border">·</span>
          <span className="font-medium text-foreground">{total}개 시간대</span>
        </p>
      </div>

      <div className="mt-3 flex gap-2">
        {/* 시간축 — 실제 시간표와 같은 위치(좌측 고정)에 둔다 */}
        <div className="tabular flex shrink-0 flex-col justify-between py-0.5 text-[10px] leading-none text-muted-foreground">
          <span>{formatMinuteOfDay(startMinute)}</span>
          <span>{formatMinuteOfDay(endMinute)}</span>
        </div>

        <div className="min-w-0 flex-1">
          <div
            className="grid gap-[3px]"
            style={{ gridTemplateColumns: `repeat(${shownColumns}, minmax(0, 1fr))` }}
          >
            {labels.map((label, index) => (
              <span
                key={index}
                className="text-center text-[10px] leading-none text-muted-foreground"
              >
                {label}
              </span>
            ))}
          </div>

          <div
            className="mt-1.5 grid gap-[3px] transition-all duration-200"
            style={{ gridTemplateColumns: `repeat(${shownColumns}, minmax(0, 1fr))` }}
          >
            {Array.from({ length: shownColumns * shownRows }, (_, i) => (
              <span
                key={i}
                className="h-2 rounded-[2px] bg-primary/15 ring-1 ring-inset ring-primary/10"
              />
            ))}
          </div>
        </div>
      </div>

      {(days > shownColumns || rows > shownRows) && (
        <p className="tabular mt-2.5 text-xs text-muted-foreground">
          {days > shownColumns && `+${days - shownColumns}일`}
          {days > shownColumns && rows > shownRows && ', '}
          {rows > shownRows && `+${rows - shownRows}칸`} 더 있어요
        </p>
      )}

      <p className="tabular mt-3 border-t pt-3 text-xs text-muted-foreground">
        {startDate} → {endDate}
        <span className="mx-1.5 text-border">·</span>
        매일 {formatMinuteOfDay(startMinute)}–{formatMinuteOfDay(endMinute)}
      </p>
    </div>
  )
}
