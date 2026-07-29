# Jam Planner — 설계 문서

작성일: 2026-07-29

## 1. 목적

링크 하나를 공유하면 밴드/동아리/팀원 여러 명이 각자 가능한 시간을 선택하고, 모두가 가능한 시간을
한눈에 확인할 수 있는 모바일 우선 웹 서비스. 합주에 필요한 "하고 싶은 곡" 의견 수렴도 함께 다룬다.

when2meet의 기능 아이디어만 참고하고, UI와 코드 구조는 독자적으로 설계한다.

## 2. 기술 스택 (실제 설치 버전 기준)

| 항목 | 버전 / 선택 | 비고 |
| --- | --- | --- |
| Next.js | **16.2.12** (App Router) | 요청서의 15가 아님. 아래 "16 대응" 참조 |
| React | 19.2.4 | |
| Tailwind CSS | v4 (`@tailwindcss/postcss`) | `@theme` 기반, `tailwind.config` 없음 |
| TypeScript | 5.x strict | |
| DB | PostgreSQL 17 (Docker Compose) | 로컬 개발용 컨테이너 |
| ORM | Prisma | |
| 검증 | Zod | 서버/클라이언트 공용 스키마 |
| 폼 | React Hook Form | |
| 서버 상태 | TanStack Query (좁은 범위) | 3.4 참조 |
| 날짜 | date-fns v4 + `@date-fns/tz` | 타임존 변환에 TZDate 사용 |
| UI | shadcn/ui (Tailwind v4 대응) | |
| 테마 | next-themes | 다크모드 |

### Next.js 16 대응 (요청서의 15와 다른 지점)

- `params` / `searchParams` 는 **Promise**. 반드시 `await`. `next typegen`의
  `PageProps<'/planner/[id]'>` / `LayoutProps` 헬퍼 사용.
- `middleware` → `proxy` 로 이름 변경. (이 프로젝트는 현재 불필요)
- `revalidateTag(tag)` 는 2번째 인자(cacheLife) 필수. 쓰기 후 즉시 반영이 필요하므로
  Server Action에서는 **`updateTag`** (read-your-writes) 를 사용한다.
- `next lint` 삭제 → ESLint CLI 직접 사용 (`package.json`의 `lint: "eslint"` 이미 그렇게 되어 있음).
- Turbopack이 기본. 별도 플래그 불필요.
- `cacheComponents`(PPR)는 MVP에서 켜지 않는다. 참여/결과 화면이 전부 동적이라 이득이 적고
  캐시 의미론만 복잡해진다.

## 3. 아키텍처

### 3.1 신원 모델 (로그인 없음)

**표시용 신원과 권한용 신원을 분리한다.**

- **이름** — 사람이 보는 라벨. 결과 화면에 노출. 권한 판정에 절대 사용하지 않는다.
- **`participantId` (UUID v4)** — 서버가 신뢰하는 토큰. 모든 쓰기 요청에 실린다.

참여 흐름:

1. `/planner/<id>` 진입 → `localStorage["jam:p:<plannerId>"]` 확인
2. 없으면 이름 게이트 → `joinPlanner({ plannerId, name })` → 서버가 `participantId` 반환 → localStorage 저장
3. 있으면 서버에서 조회 후 `participant.plannerId === plannerId` 검증 → 기존 선택 복원, 게이트 생략
4. 검증 실패(관리자가 삭제 등) → localStorage 정리 후 게이트로 폴백

`plannerId` 별로 키를 분리하므로 한 기기에서 여러 일정에 다른 이름으로 참여할 수 있다.

**`participantId`는 URL에 절대 노출하지 않는다.** 공유 링크에는 planner id만 있으므로
링크를 공유해도 남의 신원이 새지 않는다.

모든 쓰기 Server Action은 동일한 가드를 통과한다:

```ts
// lib/participant.ts
async function requireParticipant(plannerId: string, participantId: string) {
  const p = await prisma.participant.findUnique({ where: { id: participantId } })
  if (!p || p.plannerId !== plannerId) throw new ForbiddenError()
  return p
}
```

이름 충돌은 `@@unique([plannerId, nameKey])` 로 막는다. `nameKey` = `name`의 정규화 값
(trim + 연속 공백 축약 + 소문자). 화면에는 원본 `name`을 보여준다. 충돌 시
"이미 참여한 이름입니다" 안내 + `지수(기타)` 같은 구분자 유도.

**알려진 약점:** 기기를 바꾸거나 브라우저 저장소를 지우면 자기 응답을 수정할 수 없다.
로그인을 만들지 않기로 한 대가다. MVP의 탈출구는 **관리자의 참여자 삭제 기능**이며,
참여 화면에 "이 기기에서만 수정할 수 있어요" 를 명시한다.

확장 경로: `Participant.pinHash String?` 1개 컬럼 + 입력 필드 1개로 "이름 + PIN 이어받기"가
붙는다. Auth.js는 `Participant.userId String?` 추가 후 `requireParticipant`만 교체하면 된다.

### 3.2 관리자 인증

로그인 대신 생성 시 발급되는 `adminKey` (UUID). 생성 직후 `/planner/<id>/share?key=<adminKey>`
로 리다이렉트하고, 클라이언트가 이를 `localStorage["jam:admin:<plannerId>"]` 에 저장한 뒤
URL에서 제거한다. 관리자 액션(마감/수정/삭제/참여자 삭제)은 `adminKey`를 함께 보내고
서버가 `planner.adminKey` 와 비교 검증한다.

### 3.3 타임존

일정 생성자의 IANA 타임존을 `planner.timezone` 에 저장하고 **모든 참여자가 그 기준으로**
시간표를 본다. 같은 도시에서 모이는 합주라는 사용 맥락에 맞고, 참여자별 변환에서 발생하는
엣지케이스를 원천 차단한다. 참여자별 자동 변환은 MVP 범위 밖.

### 3.4 상태 관리 경계

- **읽기 최초 페인트** — 전부 Server Component. Prisma 직접 조회.
- **쓰기** — Server Actions. 완료 후 `updateTag` 로 read-your-writes 보장.
- **TanStack Query** — 좁게만 사용한다. Server Components + Server Actions 조합에서는 대부분
  중복이므로, 아래 두 곳에만 적용한다:
  1. 결과 화면의 주기적 폴링 (`GET /api/planners/[id]/summary`)
  2. 곡 좋아요 낙관적 업데이트

## 4. 데이터베이스 설계

`User` 모델은 만들지 않는다.

```prisma
model Planner {
  id          String    @id                   // nanoid(10) — 짧은 공유 링크
  title       String
  description String?
  startDate   DateTime  @db.Date
  endDate     DateTime  @db.Date
  startMinute Int                              // 자정 기준 분. 09:00 → 540
  endMinute   Int                              // 23:00 → 1380
  slotMinutes Int                              // 30 | 60
  timezone    String                           // "Asia/Seoul"
  adminKey    String    @unique @default(uuid())
  closedAt    DateTime?                        // 마감
  createdAt   DateTime  @default(now())
  updatedAt   DateTime  @updatedAt

  participants Participant[]
  songs        SongSuggestion[]
}

model Participant {
  id        String   @id @default(uuid())      // = localStorage 토큰
  plannerId String
  name      String                             // 표시용 원본
  nameKey   String                             // 정규화된 중복 판정용
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  planner      Planner          @relation(fields: [plannerId], references: [id], onDelete: Cascade)
  availability Availability[]
  votes        SongVote[]
  songs        SongSuggestion[]

  @@unique([plannerId, nameKey])
  @@index([plannerId])
}

model Availability {
  id            String   @id @default(uuid())
  participantId String
  plannerId     String                          // 비정규화 (아래 근거)
  slotStart     DateTime @db.Timestamptz        // 정규 표현 = UTC 순간

  participant Participant @relation(fields: [participantId], references: [id], onDelete: Cascade)

  @@unique([participantId, slotStart])
  @@index([plannerId, slotStart])
}

model SongSuggestion {
  id            String   @id @default(uuid())
  plannerId     String
  participantId String?
  title         String
  artist        String?
  memo          String?
  createdAt     DateTime @default(now())

  planner     Planner      @relation(fields: [plannerId], references: [id], onDelete: Cascade)
  participant Participant? @relation(fields: [participantId], references: [id], onDelete: SetNull)
  votes       SongVote[]

  @@index([plannerId])
}

model SongVote {
  songId        String
  participantId String
  createdAt     DateTime @default(now())

  song        SongSuggestion @relation(fields: [songId], references: [id], onDelete: Cascade)
  participant Participant    @relation(fields: [participantId], references: [id], onDelete: Cascade)

  @@id([songId, participantId])                 // 1인 1곡 1표
}
```

### 설계 근거 2가지

**`slotStart` 를 UTC 절대 시각으로 저장한다 (그리드 인덱스 정수가 아님).**
인덱스로 저장하면 관리자가 날짜/시간 범위를 수정하는 순간 기존 응답의 의미가 전부 어긋난다.
절대 시각이면 범위 밖 슬롯은 읽을 때 필터링만 하면 되고 데이터가 오염되지 않는다.

**`Availability.plannerId` 를 비정규화한다.**
결과 화면은 "슬롯별 인원수" 집계가 전부인데, 이 컬럼이 있으면 조인 없이
`groupBy(slotStart)` 를 인덱스만으로 처리한다. 대가는 쓰기 시 일관성 유지 책임인데,
쓰기 경로가 `lib/db/availability.ts` 한 곳뿐이라 통제 가능하다.

## 5. 폴더 구조

```
app/
  layout.tsx                   # Server. ThemeProvider + QueryProvider 주입
  page.tsx                     # Server. 랜딩 (정적)
  manifest.ts                  # PWA 매니페스트
  planner/
    new/page.tsx               # Server 껍데기 + <CreatePlannerForm/> (Client)
    [id]/
      layout.tsx               # Server. planner 조회 + notFound + sticky 헤더
      page.tsx                 # Server. 참여 화면
      result/page.tsx          # Server. 결과 화면
      share/page.tsx           # Server. 링크/QR
  api/planners/[id]/summary/route.ts   # 폴링용 집계 JSON

components/
  ui/                          # shadcn/ui 생성물 (수정하지 않음)
  layout/{PlannerHeader,ThemeToggle,BottomBar}.tsx
  planner/{CreatePlannerForm,NameGate}.tsx
  schedule/
    ScheduleGrid.tsx           # 레이아웃 원시 컴포넌트 (선택/결과 공용)
    SelectableGrid.tsx         # 참여용 — 드래그 선택
    HeatmapGrid.tsx            # 결과용 — 인원수 색상 강도
    SlotDetailSheet.tsx        # tap/hover 시 가능한 사람 목록
  songs/{SongList,SongForm,SongVoteButton}.tsx
  share/{ShareBar,QrCode}.tsx

hooks/
  useDragSelect.ts             # 포인터 드래그/터치 선택 엔진
  useAutosave.ts               # 디바운스 + 재시도
  useRecentName.ts             # localStorage 최근 이름
  useParticipantToken.ts

lib/
  db.ts                        # PrismaClient 싱글턴
  slots.ts                     # 순수 함수: 그리드 <-> slotStart 변환
  validation/planner.ts        # Zod 스키마 (서버/클라 공용)
  actions/{planner,availability,song}.ts   # 'use server'
  participant.ts               # requireParticipant 가드
  admin.ts                     # requireAdmin 가드

prisma/schema.prisma
docker-compose.yml
```

## 6. 라우팅

| 경로 | 렌더링 | 역할 |
| --- | --- | --- |
| `/` | 정적 Server | 서비스 소개 + 시작하기 |
| `/planner/new` | Server 껍데기 + Client 폼 | `createPlanner` → `/planner/[id]/share?key=…` 리다이렉트 |
| `/planner/[id]/share` | Server | URL 복사 / Web Share / QR, adminKey localStorage 저장 |
| `/planner/[id]` | Server | 이름 게이트 → 그리드 SSR → 드래그 선택 → 디바운스 autosave |
| `/planner/[id]/result` | Server | 집계 SSR 후 TanStack Query 폴링 |
| `GET /api/planners/[id]/summary` | Route Handler | 폴링용 집계 JSON |

## 7. 시간 선택 UI (핵심 기능)

**레이아웃** — CSS Grid. 열 = 날짜, 행 = 슬롯. 시간축 `position: sticky; left: 0`,
날짜 헤더 `sticky top`. 가로 스크롤 컨테이너에 `scroll-snap-type: x proximity`.
셀 최소 높이 44px.

**인터랙션** — Pointer Events 단일 경로로 마우스·터치·펜을 함께 처리한다.

- `pointerdown` → `setPointerCapture`, 앵커 셀 확정, **페인트 모드 결정**
  (앵커가 비어 있으면 "선택", 차 있으면 "해제")
- 터치 드래그는 `touchmove`의 `target`이 고정되므로 매 프레임
  `document.elementFromPoint(x, y)` 로 히트 테스트
- 앵커 → 현재 셀의 **사각 범위(marquee)** 를 미리보기로 표시
- `pointerup` 에 커밋
- 그리드에만 `touch-action: none` (페이지 스크롤 충돌 방지)

**성능** — 셀 수백 개가 매 프레임 리렌더되면 안 된다. 선택 상태는 `Set<string>` 을 **ref**에
두고, 드래그 중에는 React를 거치지 않고 변경된 셀의 class만 직접 토글한다
(imperative preview layer). `pointerup` 에서 한 번만 `setState` 로 커밋하고,
이후 600ms 디바운스로 Server Action 저장. `pointermove` 는 `requestAnimationFrame` 으로 코얼레싱.

**접근성** — `role="grid"`, roving tabindex, 화살표 이동 + Space 토글,
셀마다 `aria-label="10월 3일 19:30 가능"`.

**재사용** — `ScheduleGrid` 가 레이아웃/스크롤/sticky 만 담당하고 셀 렌더러를 주입받는다.
참여 화면과 결과 히트맵이 같은 골격을 공유하므로 두 화면의 그리드가 어긋날 수 없다.

## 8. 결과 화면

`groupBy(slotStart)` 집계 → `count / total` 비율로 emerald 5단계 색상 강도.
PC는 hover, 모바일은 tap → 바텀시트에 **가능한 사람 / 불가능한 사람** 목록.
"전원 가능" 슬롯은 별도 배지로 상단에 먼저 요약한다.

## 9. 곡 제안 / 투표

참여자가 곡명 + 아티스트 + 메모를 제안하고, 각 곡에 좋아요를 누른다(1인 1표).
인기순 정렬, 낙관적 업데이트. 제안자 이름을 함께 표시한다.
`SongVote` 가 `participantId` 를 쓰므로 시간 선택과 동일한 토큰으로 1인 1표가 자동 보장된다.

## 10. UI 디자인 방향

미니멀 + iOS 감각. `rounded-2xl` 카드, 낮은 그림자, emerald 포인트 컬러.
다크모드는 next-themes + Tailwind v4 `@theme`.
모바일 우선: 최소 44px 터치 영역, sticky 헤더, 고정 시간축, 부드러운 스크롤, 한 손 사용 고려.
태블릿은 모바일 레이아웃 확장, PC는 넓은 화면 + hover 활용.

## 11. 구현 순서

| Step | 내용 |
| --- | --- |
| 1 | 구조 설계 (이 문서) |
| 2 | Docker Postgres + Prisma 스키마 + 마이그레이션 + `lib/slots.ts` |
| 3 | 일정 생성 (`/planner/new`) |
| 4 | 참여 화면 골격 (이름 게이트, 토큰, 그리드 레이아웃) |
| 5 | 드래그/터치 선택 엔진 (최우선 완성도) |
| 6 | 결과 화면 |
| 7 | 공유 기능 (복사 / Web Share / QR / PWA manifest) |
| 8 | 곡 제안·투표 + 관리자 기능(마감/수정/삭제) + 다크모드 + 리팩터링 |

## 12. 구현 중 바뀐 결정

설계 후 실제로 만들면서 달라진 부분과 그 이유. 문서와 코드가 어긋나지 않도록 남긴다.

**Prisma 7 → 6.19.3.** Prisma 7 이 Node 21.5(EOL)을 거부한다. Node 를 건드리지 않기로
해서 Node 18.18+ 를 지원하는 6 계열로 내렸다.

**기존 선택 복원: SSR → 마운트 후 1회 요청.** 설계에는 "SSR 로 복원"이라고 적었지만,
신원 토큰이 localStorage 에 있어 서버가 렌더 시점에 알 수 없다. 쿠키로 바꾸면 SSR 이
가능하지만 저장 방식을 localStorage 로 정한 결정과 어긋난다. 그래서 참여 화면은
마운트 후 `resumeParticipation` 을 한 번 호출해 이름과 기존 선택을 받아온다.

**슬롯 상세: 바텀시트 → 격자 아래 고정 패널.** 모달은 격자를 가려서 다른 칸과
비교할 수 없게 되는데, 일정 조율에서 비교는 부수 기능이 아니라 핵심이다. 고정 패널은
데스크톱 hover 와 모바일 tap 을 한 코드 경로로 처리한다는 장점도 있다.

**터치 제스처: 즉시 칠하기 → 140ms 홀드 후 칠하기.** 격자에 `touch-action: none` 을
걸면 모바일에서 시간표를 스크롤할 수 없다. 짧은 스와이프는 스크롤로 넘기고, 꾹 누른
뒤 끌면 칠하도록 의도를 구분했다. 짧은 탭은 한 칸 토글이다.
(`touch-action` 은 제스처 시작 시점 값으로 굳으므로, 실제 차단은 non-passive
`touchmove` 에서 `preventDefault` 로 한다.)

**곡 제안: 참여 화면 안 → 별도 탭.** 시간 선택 화면이 이미 세로로 길어서 한 화면에
넣으면 둘 다 좁아진다. `시간 / 결과 / 곡` 3개 탭으로 나눴다.

**일정 수정 범위: 제목·설명만.** 날짜/시간 범위 수정은 스키마상 안전하지만
(`slotStart` 가 절대 시각이므로 범위를 줄여도 응답이 보존된다) **시간 단위**를 바꾸면
격자가 어긋나 기존 응답이 어떤 칸과도 맞지 않는다. 단위 변경만 따로 다뤄야 해서
이번 범위에서 제외했다.

## 13. 범위 밖 (MVP 제외)

- 로그인 / 회원가입 (구조만 열어둠)
- 참여자별 타임존 자동 변환
- 오프라인 지원(Service Worker 캐싱), 푸시 알림
- 곡 댓글, 3단 선호도 투표
- 반복 일정, 알림 메일
