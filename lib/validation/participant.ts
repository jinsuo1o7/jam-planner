import { z } from 'zod'

/** Server Action 파일은 async 함수만 export 할 수 있으므로 스키마는 여기 둔다. */
export const joinPlannerSchema = z.object({
  plannerId: z.string().min(1),
  name: z
    .string()
    .trim()
    .min(1, '이름을 입력해 주세요')
    .max(20, '이름은 20자까지 쓸 수 있어요'),
})
