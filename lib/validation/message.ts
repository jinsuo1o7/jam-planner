import { z } from 'zod'

/** Server Action 파일은 async 함수만 export 할 수 있으므로 스키마는 여기 둔다. */
export const sendMessageSchema = z.object({
  plannerId: z.string().min(1),
  body: z
    .string()
    .trim()
    .min(1, '메시지를 입력해 주세요')
    .max(500, '메시지는 500자까지 쓸 수 있어요'),
})
