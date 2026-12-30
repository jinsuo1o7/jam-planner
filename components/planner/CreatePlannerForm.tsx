'use client'

import { useEffect, useMemo, useSyncExternalStore, useTransition } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { toast } from 'sonner'
import { LoaderCircle } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { GridPreview } from '@/components/planner/GridPreview'
import { createPlanner } from '@/lib/actions/planner'
import {
  MAX_DAYS,
  MINUTES_PER_DAY,
  formatDateOnly,
  formatMinuteOfDay,
  parseDateOnly,
} from '@/lib/slots'
import { createPlannerSchema, type CreatePlannerInput } from '@/lib/validation/planner'

const DEFAULT_TIMEZONE = 'Asia/Seoul'
const DEFAULT_SPAN_DAYS = 4
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/

/** 브라우저 타임존 기준 오늘. en-CA 로케일이 YYYY-MM-DD 를 준다. */
function todayIn(timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
}

function shiftDate(iso: string, days: number): string {
  return formatDateOnly(new Date(parseDateOnly(iso).getTime() + days * 86_400_000))
}

function minuteRange(from: number, to: number, step: number): number[] {
  const out: number[] = []
  for (let m = from; m <= to; m += step) out.push(m)
  return out
}

/* 브라우저 타임존과 오늘 날짜는 세션 동안 변하지 않으므로 모듈 로드 시 한 번만 구한다.
   서버 번들에서는 window 가 없어 기본값이 들어간다. */
const CLIENT_TIMEZONE =
  typeof window === 'undefined'
    ? DEFAULT_TIMEZONE
    : Intl.DateTimeFormat().resolvedOptions().timeZone || DEFAULT_TIMEZONE
const CLIENT_TODAY = typeof window === 'undefined' ? '' : todayIn(CLIENT_TIMEZONE)

const noopSubscribe = () => () => {}
const getClientToday = () => CLIENT_TODAY
const getServerToday = () => ''

type FieldProps = {
  label: string
  htmlFor?: string
  error?: string
  hint?: string
  children: React.ReactNode
}

function Field({ label, htmlFor, error, hint, children }: FieldProps) {
  return (
    /* min-w-0 이 없으면 그리드 아이템이 기본값 min-width:auto 때문에 줄어들지
       못한다. input[type=date] 는 날짜 포맷과 달력 아이콘만큼의 min-content 폭을
       가져서, 좁은 화면에서 칸을 넘치고 페이지가 가로로 넓어진다. */
    <div className="min-w-0 space-y-2">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : hint ? (
        <p className="text-sm text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  )
}

export function CreatePlannerForm() {
  const [isPending, startTransition] = useTransition()

  /* 서버와 클라이언트의 "오늘"이 다르다. useSyncExternalStore 는 하이드레이션
     렌더까지 서버 스냅샷을 쓰고 그다음 클라이언트 값으로 바꿔주므로,
     effect 에서 setState 하지 않고도 불일치 없이 클라이언트 값을 얻는다. */
  const today = useSyncExternalStore(noopSubscribe, getClientToday, getServerToday)

  const form = useForm<CreatePlannerInput>({
    resolver: zodResolver(createPlannerSchema),
    defaultValues: {
      title: '',
      description: '',
      confirmedSongs: '',
      startDate: '',
      endDate: '',
      startMinute: 18 * 60,
      endMinute: 23 * 60,
      slotMinutes: 60,
      timezone: DEFAULT_TIMEZONE,
    },
  })

  const {
    register,
    control,
    formState: { errors },
    setValue,
    getValues,
    handleSubmit,
    setError,
  } = form

  // 클라이언트 값이 확정되면 폼 기본값으로 밀어 넣는다 (외부 값 → RHF 동기화).
  useEffect(() => {
    if (!today) return
    setValue('timezone', CLIENT_TIMEZONE)
    setValue('startDate', today)
    setValue('endDate', shiftDate(today, DEFAULT_SPAN_DAYS))
  }, [today, setValue])

  // watch() 대신 useWatch() — watch 는 매 렌더 새 함수를 반환해서
  // React Compiler 가 이 컴포넌트의 메모이제이션을 통째로 포기한다.
  const slotMinutes = useWatch({ control, name: 'slotMinutes' })
  const startMinute = useWatch({ control, name: 'startMinute' })
  const endMinute = useWatch({ control, name: 'endMinute' })
  const startDate = useWatch({ control, name: 'startDate' })
  const endDate = useWatch({ control, name: 'endDate' })
  const timezone = useWatch({ control, name: 'timezone' })

  // 단위를 1시간으로 바꾸면 30분에 걸친 값을 정시로 맞춘다.
  useEffect(() => {
    const snap = (m: number) => Math.floor(m / slotMinutes) * slotMinutes
    const nextStart = snap(getValues('startMinute'))
    let nextEnd = snap(getValues('endMinute'))
    if (nextEnd <= nextStart) nextEnd = Math.min(MINUTES_PER_DAY, nextStart + slotMinutes)

    if (nextStart !== getValues('startMinute')) setValue('startMinute', nextStart)
    if (nextEnd !== getValues('endMinute')) setValue('endMinute', nextEnd)
  }, [slotMinutes, getValues, setValue])

  // 종료일이 시작일보다 빨라지면 조용히 따라가게 한다 (오류 대신 보정).
  useEffect(() => {
    if (!DATE_ONLY.test(startDate) || !DATE_ONLY.test(endDate)) return
    if (parseDateOnly(endDate).getTime() < parseDateOnly(startDate).getTime()) {
      setValue('endDate', startDate)
    }
  }, [startDate, endDate, setValue])

  const startOptions = useMemo(
    () => minuteRange(0, MINUTES_PER_DAY - slotMinutes, slotMinutes),
    [slotMinutes]
  )
  const endOptions = useMemo(
    () => minuteRange(startMinute + slotMinutes, MINUTES_PER_DAY, slotMinutes),
    [startMinute, slotMinutes]
  )

  const preview = useMemo(() => {
    if (!DATE_ONLY.test(startDate) || !DATE_ONLY.test(endDate)) return null
    try {
      const start = parseDateOnly(startDate)
      const end = parseDateOnly(endDate)
      const days = Math.floor((end.getTime() - start.getTime()) / 86_400_000) + 1
      const rows = Math.floor((endMinute - startMinute) / slotMinutes)
      if (days < 1 || rows < 1 || days > MAX_DAYS) return null
      return { days, rows }
    } catch {
      return null
    }
  }, [startDate, endDate, startMinute, endMinute, slotMinutes])

  const onSubmit = handleSubmit((values) => {
    startTransition(async () => {
      // 성공하면 서버가 redirect 하므로 아래 코드는 실행되지 않는다.
      const result = await createPlanner(values)
      if (result?.fieldErrors) {
        for (const [name, message] of Object.entries(result.fieldErrors)) {
          if (name === '_form') continue
          setError(name as keyof CreatePlannerInput, { message })
        }
        toast.error('입력을 다시 확인해 주세요')
        return
      }
      if (result?.formError) toast.error(result.formError)
    })
  })

  return (
    <form onSubmit={onSubmit} className="flex flex-1 flex-col">
      <div className="mx-auto w-full max-w-lg flex-1 space-y-7 px-5 pt-5 pb-28">
        <Field label="제목" htmlFor="title" error={errors.title?.message}>
          <Input
            id="title"
            placeholder="예: 8월 정기 합주"
            autoComplete="off"
            enterKeyHint="next"
            {...register('title')}
          />
        </Field>

        <Field
          label="설명"
          htmlFor="description"
          error={errors.description?.message}
          hint="장소나 준비물처럼 참여자가 알아야 할 내용을 적어 주세요. 비워도 됩니다."
        >
          <Textarea
            id="description"
            rows={3}
            placeholder="예: 홍대 사운드홀 예약 예정. 드럼 스틱은 각자 지참!"
            className="resize-none"
            {...register('description')}
          />
        </Field>

        <Field
          label="확정 선곡"
          htmlFor="confirmedSongs"
          error={errors.confirmedSongs?.message}
          hint="이미 정해진 곡이 있다면 적어 주세요. 방을 만든 뒤에도 바꿀 수 있어요."
        >
          <Textarea
            id="confirmedSongs"
            rows={2}
            placeholder="예: 1. Loveholic - Loveholic&#10;2. 윤도현밴드 - 나는 나비"
            className="resize-none"
            {...register('confirmedSongs')}
          />
        </Field>

        <fieldset className="space-y-4">
          <legend className="text-base font-semibold">언제 모일까요</legend>

          <div className="grid grid-cols-2 gap-3">
            <Field label="시작 날짜" htmlFor="startDate" error={errors.startDate?.message}>
              <Input
                id="startDate"
                type="date"
                min={today}
                // 기본 h-8(32px)은 터치 목표 44px 기준에 미달한다
                className="h-11 px-2"
                {...register('startDate')}
              />
            </Field>
            <Field label="종료 날짜" htmlFor="endDate" error={errors.endDate?.message}>
              <Input
                id="endDate"
                type="date"
                min={DATE_ONLY.test(startDate) ? startDate : today}
                className="h-11 px-2"
                {...register('endDate')}
              />
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label="시작 시간" error={errors.startMinute?.message}>
              <Controller
                control={control}
                name="startMinute"
                render={({ field }) => (
                  <Select
                    value={String(field.value)}
                    onValueChange={(v) => field.onChange(Number(v))}
                  >
                    <SelectTrigger className="tabular w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {startOptions.map((m) => (
                        <SelectItem key={m} value={String(m)} className="tabular">
                          {formatMinuteOfDay(m)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>

            <Field label="종료 시간" error={errors.endMinute?.message}>
              <Controller
                control={control}
                name="endMinute"
                render={({ field }) => (
                  <Select
                    value={String(field.value)}
                    onValueChange={(v) => field.onChange(Number(v))}
                  >
                    <SelectTrigger className="tabular w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {endOptions.map((m) => (
                        <SelectItem key={m} value={String(m)} className="tabular">
                          {m === MINUTES_PER_DAY ? '24:00' : formatMinuteOfDay(m)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
          </div>

          <Field
            label="시간 단위"
            error={errors.slotMinutes?.message}
            hint="참여자가 선택하는 한 칸의 크기예요."
          >
            <Controller
              control={control}
              name="slotMinutes"
              render={({ field }) => (
                // iOS 분절 컨트롤: 회색 트랙 위에 선택된 항목만 흰 알약으로 떠오른다
                <ToggleGroup
                  type="single"
                  value={String(field.value)}
                  onValueChange={(v) => {
                    if (v) field.onChange(Number(v))
                  }}
                  className="grid w-full grid-cols-2 gap-1 rounded-xl bg-muted p-1"
                >
                  {(
                    [
                      { value: '30', label: '30분' },
                      { value: '60', label: '1시간' },
                    ] as const
                  ).map(({ value, label }) => (
                    <ToggleGroupItem
                      key={value}
                      value={value}
                      className="h-10 rounded-lg text-muted-foreground data-[state=on]:bg-card data-[state=on]:font-medium data-[state=on]:text-foreground data-[state=on]:shadow-sm"
                    >
                      {label}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
              )}
            />
          </Field>
        </fieldset>

        {preview && (
          <GridPreview
            days={preview.days}
            rows={preview.rows}
            startDate={startDate}
            endDate={endDate}
            startMinute={startMinute}
            endMinute={endMinute}
          />
        )}

        <p className="text-xs text-muted-foreground">
          시간대는 <span className="font-medium text-foreground">{timezone}</span> 기준이에요.
          참여자 모두 같은 기준으로 시간표를 봅니다.
        </p>
        <input type="hidden" {...register('timezone')} />
      </div>

      {/* 한 손으로 쓸 수 있도록 제출 버튼을 하단에 고정한다 */}
      <div className="pb-safe fixed inset-x-0 bottom-0 border-t bg-background/85 px-5 pt-3 backdrop-blur">
        <div className="mx-auto w-full max-w-lg">
          <Button type="submit" size="lg" className="h-12 w-full" disabled={isPending}>
            {isPending && <LoaderCircle className="animate-spin" />}
            {isPending ? '만드는 중' : '방 만들기'}
          </Button>
        </div>
      </div>
    </form>
  )
}
