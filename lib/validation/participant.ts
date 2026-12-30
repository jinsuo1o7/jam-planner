import { z } from 'zod'

/** Server Action 파일은 async 함수만 export 할 수 있으므로 스키마는 여기 둔다. */
export const joinPlannerSchema = z.object({
  plannerId: z.string().min(1),
  name: z
    .string()
    .trim()
    .min(1, '이름을 입력해 주세요')
    .max(20, '이름은 20자까지 쓸 수 있어요'),
  /** 비워둘 수 있다. 미입력은 positionKey '' 로 저장된다. */
  position: z
    .string()
    .trim()
    .max(12, '포지션은 12자까지 쓸 수 있어요')
    .optional(),
})

/**
 * 다른 기기에서 기존 참여를 이어받는다.
 *
 * 쿠키를 요구하지 않는다 — 그것이 이 기능의 목적이다. 근거는 "방 링크를 안다 +
 * 그 방의 참여자를 지목했다" 두 가지이고, 링크가 이미 유일한 문턱인 현재 구조와
 * 보안 수준이 같다.
 */
/**
 * 이어받기 입력.
 *
 * 대상(participantId)을 받지 않는다 — 클라이언트가 대상을 고를 수 있으면 남의 id 를
 * 주워 온 사람도 이어받을 수 있다. 대상은 되묻기 때 심어 둔 쿠키로만 정한다.
 */
export const claimParticipationSchema = z.object({
  plannerId: z.string().min(1),
})
