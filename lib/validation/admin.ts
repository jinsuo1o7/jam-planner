import { z } from 'zod'

/** Server Action 파일은 async 함수만 export 할 수 있으므로 스키마는 여기 둔다. */
export const plannerInfoSchema = z.object({
  plannerId: z.string().min(1),
  title: z.string().trim().min(1, '제목을 입력해 주세요').max(60, '제목은 60자까지 쓸 수 있어요'),
  description: z.string().trim().max(500, '설명은 500자까지 쓸 수 있어요'),
  confirmedSongs: z
    .string()
    .trim()
    .max(500, '확정 선곡은 500자까지 쓸 수 있어요')
    .optional()
    .default(''),
})
