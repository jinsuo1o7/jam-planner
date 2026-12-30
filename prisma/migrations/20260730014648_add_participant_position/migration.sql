-- 기기 간 신원 이어받기: 포지션 분리와 신원 키 도입
--
-- 순서가 중요하다. 괄호 분해가 새 중복을 만들 수 있고(같은 "진수(기타)" 두 행),
-- 반대로 기존 중복을 해소하기도 한다("진수" 와 "진수(기타)"). 어느 쪽이든
-- 분해를 먼저 하고 그 결과 위에서 중복을 따져야 한다.

-- 1. 컬럼 추가. 기존 행이 있으므로 기본값을 주고 마지막에 떼어낸다.
ALTER TABLE "Participant"
  ADD COLUMN "position" TEXT,
  ADD COLUMN "nameKey" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "positionKey" TEXT NOT NULL DEFAULT '';

-- 1.5 이름을 먼저 정규화한다. 뒤의 모든 단계가 깨끗한 값 위에서 돌게 되어
--     translate/regexp 를 반복하지 않아도 된다.
--
--     translate 로 비ASCII 공백을 먼저 일반 공백으로 바꾸는 것이 핵심이다. 실측하면
--     Postgres 의 '\s' 는 U+3000(전각 공백)은 잡지만 U+00A0 은 잡지 않는데,
--     JavaScript 의 '\s' 는 둘 다 잡는다. 이 줄이 없으면 U+00A0 이 섞인 이름의
--     신원 키가 lib/identity.ts 가 만드는 키와 달라져, 그 사람은 다른 기기에서
--     자기 참여를 영원히 찾을 수 없다.
--
--     아래 19개는 JavaScript '\s' 의 비ASCII 쪽 전부다 (U+00A0, U+1680,
--     U+2000~200A, U+2028, U+2029, U+202F, U+205F, U+3000, U+FEFF). U+00A0 만
--     막으면 나머지가 같은 방식으로 어긋난다 — 드물 뿐 같은 결함이다. U+3000 은
--     Postgres 가 이미 잡지만 목록을 눈으로 확인할 수 있게 함께 적는다.
--     두 인자의 길이는 반드시 같아야 한다 (19 코드포인트 / 공백 19개).
UPDATE "Participant"
SET "name" = btrim(regexp_replace(
  translate(
    "name",
    U&'\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF',
    '                   '
  ),
  '\s+', ' ', 'g'));

-- 2. 괄호 분해. 아래 목록은 lib/identity.ts 의 LEGACY_POSITIONS 스냅샷이다.
--    나중에 lib 쪽 목록을 늘려도 이 마이그레이션은 바뀌지 않는다 — 정상이다.
--    과거 마이그레이션이 현재 코드를 따라 움직이면 환경마다 결과가 달라진다.
--    1.5 에서 name 이 이미 정규화되어 있으므로 btrim 만 남긴다 (괄호 앞 공백 제거용).
WITH split AS (
  SELECT
    id,
    btrim(substring("name" from '^(.*)[(（][^()（）]+[)）]$')) AS head,
    btrim(substring("name" from '[(（]([^()（）]+)[)）]$'))   AS inner_value
  FROM "Participant"
  WHERE "name" ~ '[(（][^()（）]+[)）]$'
)
UPDATE "Participant" p
SET "name" = s.head, "position" = s.inner_value
FROM split s
WHERE p.id = s.id
  AND s.head <> ''
  AND lower(s.inner_value) IN (
    '보컬', '보칼', 'vocal', 'vox', '노래',
    '기타', '일렉', '일렉기타', '어쿠스틱', 'guitar', 'gt',
    '베이스', 'bass',
    '드럼', '드럼즈', 'drum', 'drums',
    '키보드', '건반', '피아노', 'keyboard', 'key'
  );

-- 3. 키 계산. name·position 은 1.5 와 2 를 거쳐 이미 정규화되어 있으므로
--    남은 일은 소문자화뿐이다 — lib/identity.ts 의 identityKeyOf 와 같은 결과가 된다.

-- 빈 포지션은 NULL 로 통일한다 (표시용). 키는 빈 문자열을 쓴다.
UPDATE "Participant" SET "position" = NULL WHERE "position" = '';

UPDATE "Participant" SET
  "nameKey" = lower("name"),
  "positionKey" = lower(coalesce("position", ''));

-- 4. 남은 중복 삭제. 가능 시간을 가장 많이 고른 행을 남긴다 —
--    늦게 만들어진 쪽을 지우면 폰으로 먼저 참여했다 PC에서 제대로 칠한 경우에
--    응답이 더 많은 행을 지운다.
--    딸린 데이터는 스키마의 onDelete 가 처리한다:
--    Availability·SongVote 는 Cascade 로 사라지고,
--    SongSuggestion·Message 는 SetNull 로 작성자만 비워진다.
WITH ranked AS (
  SELECT
    p.id,
    row_number() OVER (
      PARTITION BY p."plannerId", p."nameKey", p."positionKey"
      ORDER BY
        (SELECT count(*) FROM "Availability" a WHERE a."participantId" = p.id) DESC,
        p."createdAt" ASC,
        p.id ASC
    ) AS rn
  FROM "Participant" p
)
DELETE FROM "Participant"
WHERE id IN (SELECT id FROM ranked WHERE rn > 1);

-- 5. 기본값을 떼고 유일 제약을 건다. 기본값을 남기면 schema.prisma 와 어긋난다.
ALTER TABLE "Participant" ALTER COLUMN "nameKey" DROP DEFAULT;
ALTER TABLE "Participant" ALTER COLUMN "positionKey" DROP DEFAULT;

CREATE UNIQUE INDEX "Participant_plannerId_nameKey_positionKey_key"
  ON "Participant"("plannerId", "nameKey", "positionKey");
