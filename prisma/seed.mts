/**
 * 개발용 시드 데이터.
 *
 *   npm run db:seed
 *
 * UI 가 완성되기 전에도 참여/결과 화면을 실제 데이터로 확인할 수 있도록
 * 겹침이 고르지 않은 응답을 만들어 둔다. 여러 번 실행해도 안전하다.
 */
import { PrismaClient } from '@prisma/client'
import { identityKeyOf } from '../lib/identity'
import { slotStartAt, type GridSpec } from '../lib/slots'

const prisma = new PrismaClient()

const DEMO_ID = 'demo-jam01'

const spec: GridSpec = {
  startDate: new Date('2026-08-03T00:00:00.000Z'),
  endDate: new Date('2026-08-07T00:00:00.000Z'),
  startMinute: 18 * 60, // 18:00
  endMinute: 23 * 60, // 23:00
  slotMinutes: 30,
  timezone: 'Asia/Seoul',
}

/** [dayIndex, rowIndex] 목록 */
const availabilityByName: Record<string, [number, number][]> = {
  지수: [[0, 2], [0, 3], [0, 4], [2, 4], [2, 5], [2, 6], [4, 0], [4, 1]],
  민호: [[0, 3], [0, 4], [2, 4], [2, 5], [2, 6], [2, 7], [3, 2], [3, 3]],
  하늘: [[0, 4], [2, 5], [2, 6], [4, 0], [4, 1], [4, 2]],
  도윤: [[1, 0], [1, 1], [2, 5], [2, 6], [3, 2], [4, 1]],
}

/**
 * 마이그레이션 검증을 위해 레거시 이름 형태를 일부러 섞는다.
 * - "지수(기타)"  → 별칭 목록에 있으니 분해된다
 * - "민호(대타)"  → 알려지지 않은 괄호라 그대로 남는다
 * - "하늘", "도윤" → 괄호 없음
 */
const legacyNames: Record<string, string> = {
  지수: '지수(기타)',
  민호: '민호(대타)',
}

const songs: { title: string; artist: string; memo?: string; by: string; votedBy: string[] }[] = [
  { title: '밤편지', artist: '아이유', by: '지수', votedBy: ['지수', '민호', '하늘'] },
  { title: 'Feel Special', artist: 'TWICE', memo: '키 낮춰서', by: '민호', votedBy: ['민호', '도윤'] },
  { title: '어떻게 이별까지 사랑하겠어', artist: 'AKMU', by: '하늘', votedBy: ['하늘'] },
  { title: '좋은 날', artist: '아이유', memo: '3단 고음 담당 구함', by: '도윤', votedBy: [] },
]

// 기존 데모 데이터를 지우고 다시 만든다 (cascade 로 하위 전부 정리됨).
await prisma.planner.deleteMany({ where: { id: DEMO_ID } })

/* 로그인이 필수이므로 데모 참여자에게도 계정이 있어야 한다.
   실제 소셜 로그인 없이 만드는 계정이라 이메일에 demo 표시를 남긴다. */
const demoUsers = new Map<string, string>()
for (const name of Object.keys(availabilityByName)) {
  const email = `${name}@demo.jam-planner.local`
  const user = await prisma.user.upsert({
    where: { email },
    create: { email, name },
    update: { name },
    select: { id: true },
  })
  demoUsers.set(name, user.id)
}

const planner = await prisma.planner.create({
  data: {
    id: DEMO_ID,
    // 첫 번째 사람을 만든 사람으로 둔다
    ownerId: demoUsers.get(Object.keys(availabilityByName)[0]),
    title: '8월 정기 합주',
    description: '홍대 사운드홀 예약 예정. 가능한 시간 표시해 주세요!',
    startDate: spec.startDate,
    endDate: spec.endDate,
    startMinute: spec.startMinute,
    endMinute: spec.endMinute,
    slotMinutes: spec.slotMinutes,
    timezone: spec.timezone,
  },
})

const participants = new Map<string, string>()
for (const name of Object.keys(availabilityByName)) {
  const p = await prisma.participant.create({
    data: {
      plannerId: planner.id,
      userId: demoUsers.get(name),
      name: legacyNames[name] ?? name,
      nameKey: identityKeyOf(legacyNames[name] ?? name),
      positionKey: '',
    },
  })
  participants.set(name, p.id)

  await prisma.availability.createMany({
    data: availabilityByName[name].map(([dayIndex, rowIndex]) => ({
      participantId: p.id,
      plannerId: planner.id,
      slotStart: slotStartAt(spec, dayIndex, rowIndex),
    })),
  })
}

for (const song of songs) {
  const created = await prisma.songSuggestion.create({
    data: {
      plannerId: planner.id,
      participantId: participants.get(song.by) ?? null,
      title: song.title,
      artist: song.artist,
      memo: song.memo ?? null,
    },
  })
  for (const voter of song.votedBy) {
    const participantId = participants.get(voter)
    if (participantId) {
      await prisma.songVote.create({ data: { songId: created.id, participantId } })
    }
  }
}

const slotCount = await prisma.availability.count({ where: { plannerId: planner.id } })
console.log(`시드 완료: /planner/${planner.id}`)
console.log(`  참여자 ${participants.size}명, 선택 슬롯 ${slotCount}개, 곡 ${songs.length}개`)
console.log(`  adminKey=${planner.adminKey}`)

await prisma.$disconnect()
