# 똑타임 DB 설계

- DB: SQLite3 (`data/ttoktime.db`), `PRAGMA foreign_keys = ON`
- 시간 기준: **한국 시간(KST) 고정**. 날짜는 `YYYY-MM-DD`, 시간 칸은 `YYYY-MM-DDTHH:MM` 문자열로 저장
- 방 ID: 랜덤 8~10자 (영문 대소문자 + 숫자), 나머지 테이블은 정수 자동 증가 ID

---

## 관계도

```
rooms ─┬─< members
       ├─< polls ─┬─< availabilities >── members
       │          ├─< poll_required_members >── members
       │          └─< reminders
       └─< links >── members (등록한 사람)
```

---

## 1. `rooms` 방

| 컬럼 | 타입 | 설명 |
|---|---|---|
| `id` | TEXT PK | 랜덤 방 ID (초대 링크에 쓰임) |
| `name` | TEXT NOT NULL | 방 이름 |
| `type` | TEXT NOT NULL | `team` / `meetup` / (추후) `couple` |
| `features` | TEXT NOT NULL | 켜진 기능 JSON 배열. 예: `["schedule","links","notion","discord"]` |
| `notion_url` | TEXT | 노션 임베드 주소 |
| `discord_webhook_url` | TEXT | 디스코드 웹훅 주소 (응답에는 가린 값만 보냄) |
| `pinned_poll_id` | INTEGER FK → polls | 방 홈에 크게 고정한 투표 (투표 삭제 시 NULL) |
| `calendar_key` | TEXT | 캘린더 구독 주소의 비밀키 (처음 필요할 때 만듦, 방장이 새로 만들 수 있음) |
| `created_at` | DATETIME | 생성 시각 |

## 2. `members` 방 멤버

| 컬럼 | 타입 | 설명 |
|---|---|---|
| `id` | INTEGER PK | |
| `room_id` | TEXT FK → rooms | 삭제 시 CASCADE |
| `nickname` | TEXT NOT NULL | 방 안에서의 닉네임 |
| `password_hash` | TEXT NOT NULL | bcrypt 해시. 빈 문자열이면 비밀번호 없이 입장한 멤버 (멤버만 선택, 방장은 필수) |
| `role` | TEXT NOT NULL | `admin` / `member` |
| `color` | TEXT | 아바타 색 (실시간 접속자 표시용) |
| `created_at` | DATETIME | |

- `UNIQUE (room_id, nickname)` → 같은 방에 같은 닉네임 불가

## 3. `polls` 일정 투표

| 컬럼 | 타입 | 설명 |
|---|---|---|
| `id` | INTEGER PK | |
| `room_id` | TEXT FK → rooms | CASCADE |
| `title` | TEXT NOT NULL | 예: "3차 회의" |
| `dates` | TEXT NOT NULL | 후보 날짜 JSON 배열. 예: `["2026-11-26","2026-11-27"]` |
| `start_time` | TEXT NOT NULL | 하루 시작 시각 `09:00` |
| `end_time` | TEXT NOT NULL | 하루 끝 시각 `24:00` |
| `slot_minutes` | INTEGER NOT NULL | 칸 단위 (현재 60분 고정) |
| `min_duration_minutes` | INTEGER | 최소 연속 시간 (추천용, 기본 = 칸 단위) |
| `status` | TEXT NOT NULL | `open` / `confirmed` / `closed` |
| `confirmed_start` | TEXT | 확정 시작 `2026-11-27T19:00` |
| `confirmed_end` | TEXT | 확정 끝 `2026-11-27T21:00` |
| `created_by` | INTEGER FK → members | SET NULL |
| `created_at` | DATETIME | |

## 4. `poll_required_members` 필수 참석자

| 컬럼 | 타입 | 설명 |
|---|---|---|
| `poll_id` | INTEGER FK → polls | CASCADE |
| `member_id` | INTEGER FK → members | CASCADE |

- `PRIMARY KEY (poll_id, member_id)`

## 5. `availabilities` 가능 시간

| 컬럼 | 타입 | 설명 |
|---|---|---|
| `poll_id` | INTEGER FK → polls | CASCADE |
| `member_id` | INTEGER FK → members | CASCADE |
| `slot` | TEXT NOT NULL | 칸 시작 시각 `2026-11-27T19:30` |
| `level` | INTEGER NOT NULL | `2` = 가능 (불가는 행을 저장하지 않음). `1`(애매)은 현재 쓰지 않음 |

- `PRIMARY KEY (poll_id, member_id, slot)`
- 인덱스: `(poll_id, slot)` → 칸별 인원 집계용
- 저장 방식: 내 응답 저장 시 해당 멤버의 행을 트랜잭션으로 지우고 다시 넣음

## 6. `links` 링크보드

| 컬럼 | 타입 | 설명 |
|---|---|---|
| `id` | INTEGER PK | |
| `room_id` | TEXT FK → rooms | CASCADE |
| `url` | TEXT NOT NULL | http/https만 |
| `title` | TEXT | 페이지 제목 (Open Graph) |
| `description` | TEXT | 설명 |
| `image_url` | TEXT | 썸네일 |
| `site_name` | TEXT | 사이트 이름 |
| `service` | TEXT | `notion` / `github` / `figma` / `gdrive` / `discord` / `etc` |
| `created_by` | INTEGER FK → members | SET NULL |
| `created_at` | DATETIME | |

## 7. `reminders` 리마인더 예약

| 컬럼 | 타입 | 설명 |
|---|---|---|
| `id` | INTEGER PK | |
| `poll_id` | INTEGER FK → polls | CASCADE |
| `kind` | TEXT NOT NULL | `1d` (하루 전) / `1h` (1시간 전) |
| `fire_at` | TEXT NOT NULL | 보낼 시각 (KST) |
| `sent_at` | TEXT | 보낸 시각, NULL이면 미발송 |

- 일정 확정 시 2개 생성, 재확정 시 기존 미발송 예약 삭제 후 다시 생성
- node-cron이 1분마다 `fire_at <= 지금 AND sent_at IS NULL`인 행을 찾아 발송

---

## 추후 확장: 커플 기능

`rooms.type = 'couple'`, `features`에 `memories` 추가 후 아래 테이블만 새로 만들면 됩니다.

| 테이블 | 주요 컬럼 |
|---|---|
| `memories` | `id`, `room_id`, `date`, `title`, `content`, `place`, `created_by` |
| `memory_photos` | `id`, `memory_id`, `file_url` (S3 업로드 고려) |

## 날짜별 메모 `poll_memos`

투표의 후보 날짜마다 멤버가 남기는 짧은 글 ("이날은 저녁만 돼요", "장소 후보: 강남").

| 컬럼 | 타입 | 설명 |
|---|---|---|
| `id` | INTEGER PK | 자동 증가 |
| `poll_id` | INTEGER FK → polls | 투표 삭제 시 CASCADE (메모도 같이 삭제) |
| `member_id` | INTEGER FK → members | 쓴 사람. 멤버를 내보내면 NULL → 화면에 "나간 멤버" |
| `date` | TEXT NOT NULL | `YYYY-MM-DD`, 그 투표의 후보 날짜만 허용 (서버에서 검사) |
| `content` | TEXT NOT NULL | 1~200자 |
| `created_at` | DATETIME | 쓴 시각 (UTC) |

인덱스: `(poll_id, date)` — 투표의 메모를 날짜순으로 읽을 때 사용.
기존 DB 는 서버를 켤 때 `CREATE TABLE IF NOT EXISTS` 로 자동 생성돼요.
