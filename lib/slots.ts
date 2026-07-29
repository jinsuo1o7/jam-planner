import { TZDate } from '@date-fns/tz'

/**
 * 시간표 그리드와 저장 표현(UTC 절대 시각) 사이를 변환하는 순수 함수 모음.
 *
 * 핵심 규칙
 * 1. 저장은 항상 UTC 절대 시각(`slotStart`). 그리드 인덱스를 저장하지 않는다.
 * 2. 슬롯 시각은 **날짜별로 벽시계(wall clock)에서** 계산한다. 그리드 전체에
 *    절대 밀리초를 누적하면 DST 경계에서 라벨이 밀린다.
 * 3. `TZDate` 는 `toISOString()` 을 오프셋 형식으로 오버라이드하므로, 밖으로
 *    내보내기 전에 반드시 `new Date(tzd.getTime())` 으로 평범한 Date 로 정규화한다.
 */

export const ALLOWED_SLOT_MINUTES = [30, 60] as const
export type SlotMinutes = (typeof ALLOWED_SLOT_MINUTES)[number]

export const MINUTES_PER_DAY = 1440
export const MS_PER_DAY = 86_400_000

/** 남용 방지 상한. Zod 스키마가 사용자 입력 단계에서 강제한다. */
export const MAX_DAYS = 31
export const MAX_TOTAL_SLOTS = 1_600

/** 그리드를 정의하는 최소 정보. `Planner` 레코드의 부분집합. */
export type GridSpec = {
  /** `@db.Date` → UTC 자정으로 돌아온다. UTC getter 로만 읽어야 한다. */
  startDate: Date
  /** 범위에 포함되는 마지막 날짜. */
  endDate: Date
  /** 자정 기준 분. 09:00 → 540 */
  startMinute: number
  /** 마지막 슬롯의 끝. 슬롯 시작값으로는 등장하지 않는다. */
  endMinute: number
  slotMinutes: number
  /** IANA 타임존 */
  timezone: string
}

/**
 * 서버 → 클라이언트로 넘기는 직렬화 가능한 형태.
 *
 * 슬롯 목록을 미리 펼쳐서 보내면 1600칸 × 25바이트로 payload 가 커진다.
 * 대신 스펙만 넘기고 클라이언트가 같은 순수 함수로 그리드를 만든다.
 */
export type GridSpecDTO = {
  /** 'YYYY-MM-DD' */
  startDate: string
  /** 'YYYY-MM-DD' */
  endDate: string
  startMinute: number
  endMinute: number
  slotMinutes: number
  timezone: string
}

export function toGridSpec(dto: GridSpecDTO): GridSpec {
  return {
    startDate: parseDateOnly(dto.startDate),
    endDate: parseDateOnly(dto.endDate),
    startMinute: dto.startMinute,
    endMinute: dto.endMinute,
    slotMinutes: dto.slotMinutes,
    timezone: dto.timezone,
  }
}

export function toGridSpecDTO(spec: GridSpec): GridSpecDTO {
  return {
    startDate: formatDateOnly(spec.startDate),
    endDate: formatDateOnly(spec.endDate),
    startMinute: spec.startMinute,
    endMinute: spec.endMinute,
    slotMinutes: spec.slotMinutes,
    timezone: spec.timezone,
  }
}

export type DayColumn = {
  dayIndex: number
  /** 해당 날짜의 UTC 자정. 날짜 라벨 포맷팅 전용. */
  date: Date
  year: number
  /** 0-11 */
  month: number
  day: number
}

export type SlotRow = {
  rowIndex: number
  minuteOfDay: number
  /** "19:30" */
  label: string
}

export type SlotCoord = { dayIndex: number; rowIndex: number }

/** UTC ISO 문자열. Set/Map 키로 쓰는 슬롯의 정규 식별자. */
export type SlotKey = string

/* ------------------------------------------------------------------ */
/* 내부 유틸                                                           */
/* ------------------------------------------------------------------ */

/** `@db.Date` 값에서 날짜 구성요소를 읽는다. 반드시 UTC getter 를 쓴다. */
function dateOnlyParts(d: Date) {
  return { year: d.getUTCFullYear(), month: d.getUTCMonth(), day: d.getUTCDate() }
}

/** 월말 넘김을 Date.UTC 에 맡겨 정규화한다. */
function addDaysUtc(d: Date, days: number): Date {
  const { year, month, day } = dateOnlyParts(d)
  return new Date(Date.UTC(year, month, day + days))
}

/* ------------------------------------------------------------------ */
/* 날짜 전용(date-only) 변환                                           */
/* ------------------------------------------------------------------ */

/**
 * `'YYYY-MM-DD'` → UTC 자정 Date. `@db.Date` 왕복 규약과 동일한 표현.
 * 2026-02-31 처럼 존재하지 않는 날짜는 거부한다.
 */
export function parseDateOnly(iso: string): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (!m) throw new Error(`invalid date-only string: ${iso}`)
  const year = Number(m[1])
  const month = Number(m[2]) - 1
  const day = Number(m[3])
  const date = new Date(Date.UTC(year, month, day))
  if (date.getUTCMonth() !== month || date.getUTCDate() !== day) {
    throw new Error(`date does not exist on the calendar: ${iso}`)
  }
  return date
}

/** UTC 자정 Date → `'YYYY-MM-DD'` */
export function formatDateOnly(d: Date): string {
  const y = d.getUTCFullYear()
  const m = String(d.getUTCMonth() + 1).padStart(2, '0')
  const day = String(d.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/** IANA 타임존 문자열인지 런타임에서 확인한다. */
export function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz })
    return true
  } catch {
    return false
  }
}

/* ------------------------------------------------------------------ */
/* 크기                                                                */
/* ------------------------------------------------------------------ */

export function getDayCount(spec: GridSpec): number {
  const start = addDaysUtc(spec.startDate, 0).getTime()
  const end = addDaysUtc(spec.endDate, 0).getTime()
  return Math.floor((end - start) / MS_PER_DAY) + 1
}

export function getRowCount(spec: GridSpec): number {
  return Math.floor((spec.endMinute - spec.startMinute) / spec.slotMinutes)
}

export function getTotalSlotCount(spec: GridSpec): number {
  return getDayCount(spec) * getRowCount(spec)
}

/* ------------------------------------------------------------------ */
/* 불변식                                                              */
/* ------------------------------------------------------------------ */

/**
 * 그리드가 성립하는지 검사한다. 사용자 입력 검증은 Zod 스키마가 담당하고,
 * 이 함수는 DB 에서 읽어온 값이 깨졌을 때를 방어한다.
 */
export function assertValidGridSpec(spec: GridSpec): void {
  if (!ALLOWED_SLOT_MINUTES.includes(spec.slotMinutes as SlotMinutes)) {
    throw new Error(`slotMinutes must be 30 or 60, got ${spec.slotMinutes}`)
  }
  if (spec.startMinute < 0 || spec.startMinute >= MINUTES_PER_DAY) {
    throw new Error(`startMinute out of range: ${spec.startMinute}`)
  }
  if (spec.endMinute <= spec.startMinute || spec.endMinute > MINUTES_PER_DAY) {
    throw new Error(
      `endMinute must be in (${spec.startMinute}, ${MINUTES_PER_DAY}], got ${spec.endMinute}`
    )
  }
  if ((spec.endMinute - spec.startMinute) % spec.slotMinutes !== 0) {
    throw new Error(
      `time range (${spec.endMinute - spec.startMinute}min) is not divisible by slotMinutes (${spec.slotMinutes})`
    )
  }
  if (spec.startMinute % spec.slotMinutes !== 0) {
    throw new Error(
      `startMinute (${spec.startMinute}) must align to slotMinutes (${spec.slotMinutes})`
    )
  }
  const days = getDayCount(spec)
  if (days < 1) throw new Error(`endDate must not be before startDate`)
  if (days > MAX_DAYS) throw new Error(`date range too long: ${days} days (max ${MAX_DAYS})`)
  if (getTotalSlotCount(spec) > MAX_TOTAL_SLOTS) {
    throw new Error(`grid too large: ${getTotalSlotCount(spec)} slots (max ${MAX_TOTAL_SLOTS})`)
  }
}

/* ------------------------------------------------------------------ */
/* 좌표 ↔ 절대 시각                                                    */
/* ------------------------------------------------------------------ */

/** 그리드 좌표 → 슬롯 시작의 UTC 절대 시각. */
export function slotStartAt(spec: GridSpec, dayIndex: number, rowIndex: number): Date {
  const day = addDaysUtc(spec.startDate, dayIndex)
  const minuteOfDay = spec.startMinute + rowIndex * spec.slotMinutes

  const tzd = new TZDate(
    day.getUTCFullYear(),
    day.getUTCMonth(),
    day.getUTCDate(),
    Math.floor(minuteOfDay / 60),
    minuteOfDay % 60,
    0,
    0,
    spec.timezone
  )

  // TZDate 를 그대로 밖으로 내보내지 않는다 (toISOString 오버라이드 때문).
  return new Date(tzd.getTime())
}

/** 슬롯의 정규 식별자. TZDate 가 넘어와도 안전하도록 항상 평범한 Date 로 정규화한다. */
export function slotKey(instant: Date): SlotKey {
  return new Date(instant.getTime()).toISOString()
}

export function coordKey(dayIndex: number, rowIndex: number): string {
  return `${dayIndex}:${rowIndex}`
}

/* ------------------------------------------------------------------ */
/* 그리드 구성                                                         */
/* ------------------------------------------------------------------ */

export function buildDayColumns(spec: GridSpec): DayColumn[] {
  const count = getDayCount(spec)
  const columns: DayColumn[] = []
  for (let dayIndex = 0; dayIndex < count; dayIndex++) {
    const date = addDaysUtc(spec.startDate, dayIndex)
    columns.push({
      dayIndex,
      date,
      year: date.getUTCFullYear(),
      month: date.getUTCMonth(),
      day: date.getUTCDate(),
    })
  }
  return columns
}

export function formatMinuteOfDay(minuteOfDay: number): string {
  const h = Math.floor(minuteOfDay / 60)
  const m = minuteOfDay % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

export function buildSlotRows(spec: GridSpec): SlotRow[] {
  const count = getRowCount(spec)
  const rows: SlotRow[] = []
  for (let rowIndex = 0; rowIndex < count; rowIndex++) {
    const minuteOfDay = spec.startMinute + rowIndex * spec.slotMinutes
    rows.push({ rowIndex, minuteOfDay, label: formatMinuteOfDay(minuteOfDay) })
  }
  return rows
}

/** 그리드의 모든 슬롯 시작 시각. 열(날짜) 우선 순서. */
export function enumerateSlotStarts(spec: GridSpec): Date[] {
  const days = getDayCount(spec)
  const rows = getRowCount(spec)
  const out: Date[] = []
  for (let d = 0; d < days; d++) {
    for (let r = 0; r < rows; r++) out.push(slotStartAt(spec, d, r))
  }
  return out
}

/**
 * `slotKey` → 그리드 좌표 역인덱스.
 *
 * 결과 화면에서 DB 집계 결과를 그리드 위에 배치할 때, 그리고 범위를 벗어난
 * (관리자가 기간을 줄인 뒤 남은) 응답을 걸러낼 때 쓴다.
 */
export function buildGridIndex(spec: GridSpec): Map<SlotKey, SlotCoord> {
  const days = getDayCount(spec)
  const rows = getRowCount(spec)
  const index = new Map<SlotKey, SlotCoord>()
  for (let dayIndex = 0; dayIndex < days; dayIndex++) {
    for (let rowIndex = 0; rowIndex < rows; rowIndex++) {
      index.set(slotKey(slotStartAt(spec, dayIndex, rowIndex)), { dayIndex, rowIndex })
    }
  }
  return index
}

/**
 * `[dayIndex][rowIndex]` → slotKey 행렬.
 *
 * 격자를 그리는 쪽과 드래그로 좌표를 다루는 쪽이 같은 행렬을 공유해야
 * 좌표 해석이 어긋나지 않는다.
 */
export function buildSlotKeyMatrix(spec: GridSpec): SlotKey[][] {
  const days = getDayCount(spec)
  const rows = getRowCount(spec)
  return Array.from({ length: days }, (_, dayIndex) =>
    Array.from({ length: rows }, (_, rowIndex) => slotKey(slotStartAt(spec, dayIndex, rowIndex)))
  )
}

/** 그리드 전체를 감싸는 절대 시각 경계. DB 쿼리 범위 조건에 쓴다. */
export function getGridBounds(spec: GridSpec): { from: Date; to: Date } {
  const days = getDayCount(spec)
  const rows = getRowCount(spec)
  const from = slotStartAt(spec, 0, 0)
  const lastStart = slotStartAt(spec, days - 1, rows - 1)
  return { from, to: new Date(lastStart.getTime() + spec.slotMinutes * 60_000) }
}

/**
 * 사각 범위(marquee) 선택을 좌표 목록으로 펼친다. 드래그 선택에서 사용한다.
 * 두 끝점의 순서는 상관없다.
 */
export function expandRect(a: SlotCoord, b: SlotCoord): SlotCoord[] {
  const d0 = Math.min(a.dayIndex, b.dayIndex)
  const d1 = Math.max(a.dayIndex, b.dayIndex)
  const r0 = Math.min(a.rowIndex, b.rowIndex)
  const r1 = Math.max(a.rowIndex, b.rowIndex)
  const out: SlotCoord[] = []
  for (let d = d0; d <= d1; d++) {
    for (let r = r0; r <= r1; r++) out.push({ dayIndex: d, rowIndex: r })
  }
  return out
}
