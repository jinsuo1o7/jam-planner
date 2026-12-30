import { z } from 'zod'
import {
  MAX_DAYS,
  MAX_TOTAL_SLOTS,
  MINUTES_PER_DAY,
  MS_PER_DAY,
  isValidTimeZone,
  parseDateOnly,
} from '@/lib/slots'

/**
 * 방 생성 입력 스키마. 클라이언트 폼과 Server Action 이 같은 스키마를 쓴다.
 * 메시지는 사용자에게 그대로 노출되므로 무엇을 해야 하는지 알려주는 문장으로 쓴다.
 */

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/

const unitLabel = (slotMinutes: number) => (slotMinutes === 60 ? '1시간' : '30분')

export const createPlannerSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, '제목을 입력해 주세요')
      .max(60, '제목은 60자까지 쓸 수 있어요'),
    description: z.string().trim().max(500, '설명은 500자까지 쓸 수 있어요'),
    confirmedSongs: z
      .string()
      .trim()
      .max(500, '확정 선곡은 500자까지 쓸 수 있어요')
      .optional()
      .default(''),
    startDate: z.string().regex(DATE_ONLY, '시작 날짜를 선택해 주세요'),
    endDate: z.string().regex(DATE_ONLY, '종료 날짜를 선택해 주세요'),
    startMinute: z
      .number()
      .int()
      .min(0)
      .max(MINUTES_PER_DAY - 1),
    endMinute: z.number().int().min(1).max(MINUTES_PER_DAY),
    slotMinutes: z.union([z.literal(30), z.literal(60)], {
      error: '시간 단위는 30분 또는 1시간만 고를 수 있어요',
    }),
    timezone: z.string().min(1).refine(isValidTimeZone, '알 수 없는 시간대예요'),
  })
  .superRefine((v, ctx) => {
    const unit = unitLabel(v.slotMinutes)

    if (v.startMinute % v.slotMinutes !== 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['startMinute'],
        message: `시작 시간을 ${unit} 단위로 맞춰 주세요`,
      })
    }

    if (v.endMinute <= v.startMinute) {
      ctx.addIssue({
        code: 'custom',
        path: ['endMinute'],
        message: '종료 시간이 시작 시간보다 늦어야 해요',
      })
    } else if ((v.endMinute - v.startMinute) % v.slotMinutes !== 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['endMinute'],
        message: `시간 범위를 ${unit} 단위로 맞춰 주세요`,
      })
    }

    let start: Date
    let end: Date
    try {
      start = parseDateOnly(v.startDate)
    } catch {
      ctx.addIssue({ code: 'custom', path: ['startDate'], message: '달력에 없는 날짜예요' })
      return
    }
    try {
      end = parseDateOnly(v.endDate)
    } catch {
      ctx.addIssue({ code: 'custom', path: ['endDate'], message: '달력에 없는 날짜예요' })
      return
    }

    const days = Math.floor((end.getTime() - start.getTime()) / MS_PER_DAY) + 1

    if (days < 1) {
      ctx.addIssue({
        code: 'custom',
        path: ['endDate'],
        message: '종료 날짜가 시작 날짜보다 빠를 수 없어요',
      })
      return
    }
    if (days > MAX_DAYS) {
      ctx.addIssue({
        code: 'custom',
        path: ['endDate'],
        message: `기간은 최대 ${MAX_DAYS}일까지 정할 수 있어요 (지금 ${days}일)`,
      })
      return
    }

    if (v.endMinute > v.startMinute) {
      const rows = Math.floor((v.endMinute - v.startMinute) / v.slotMinutes)
      const total = days * rows
      if (total > MAX_TOTAL_SLOTS) {
        ctx.addIssue({
          code: 'custom',
          path: ['endMinute'],
          message: `시간대가 ${total}개로 너무 많아요. 기간이나 시간 범위를 줄여 주세요 (최대 ${MAX_TOTAL_SLOTS}개)`,
        })
      }
    }
  })

export type CreatePlannerInput = z.input<typeof createPlannerSchema>
export type CreatePlannerValues = z.output<typeof createPlannerSchema>

/** 필드별 첫 번째 오류 메시지만 추려낸다. Server Action 응답에 쓴다. */
export function toFieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {}
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? '_form')
    if (!(key in out)) out[key] = issue.message
  }
  return out
}
