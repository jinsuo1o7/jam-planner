import { z } from 'zod'

/**
 * 곡 제안 입력 스키마.
 *
 * Server Action 파일('use server')은 async 함수만 export 할 수 있으므로
 * 스키마 같은 값은 반드시 이렇게 분리해 두어야 한다.
 */
export const addSongSchema = z.object({
  plannerId: z.string().min(1),
  participantId: z.string().min(1),
  title: z
    .string()
    .trim()
    .min(1, '곡 제목을 입력해 주세요')
    .max(80, '제목은 80자까지 쓸 수 있어요'),
  artist: z.string().trim().max(60, '아티스트는 60자까지 쓸 수 있어요'),
  memo: z.string().trim().max(200, '메모는 200자까지 쓸 수 있어요'),
})

/** 한 사람이 무한정 제안해서 목록을 점령하는 것을 막는다. */
export const MAX_SONGS_PER_PARTICIPANT = 10
