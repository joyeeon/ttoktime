/* [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함 */

//[본인 설명] 테이블을 만든다. IF NOT EXISTS 로 이미 있으면 건너뛴다.
const db = require('./index');

// 테이블 설계: docs/db-design.md 참고
const SCHEMA = `
  -- 1. 방
  CREATE TABLE IF NOT EXISTS rooms (
    id                  TEXT PRIMARY KEY,
    name                TEXT NOT NULL,
    type                TEXT NOT NULL CHECK (type IN ('team', 'meetup', 'couple')),
    features            TEXT NOT NULL DEFAULT '["schedule"]',
    notion_url          TEXT,
    discord_webhook_url TEXT,
    pinned_poll_id      INTEGER REFERENCES polls (id) ON DELETE SET NULL, -- 방 홈에 고정한 투표
    calendar_key        TEXT,                                               -- 캘린더 구독 주소의 비밀키 (처음 필요할 때 만듦)
    created_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  -- 2. 방 멤버 (방마다 닉네임 + 비밀번호)
  CREATE TABLE IF NOT EXISTS members (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    room_id       TEXT NOT NULL,
    nickname      TEXT NOT NULL,
    password_hash TEXT NOT NULL,           -- 빈 문자열 = 비밀번호 없이 입장한 멤버
    role          TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'member')),
    color         TEXT,
    created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (room_id) REFERENCES rooms (id) ON DELETE CASCADE,
    UNIQUE (room_id, nickname)
  );

  -- 3. 일정 투표
  CREATE TABLE IF NOT EXISTS polls (
    id                   INTEGER PRIMARY KEY AUTOINCREMENT,
    room_id              TEXT NOT NULL,
    title                TEXT NOT NULL,
    dates                TEXT NOT NULL,
    start_time           TEXT NOT NULL,
    end_time             TEXT NOT NULL,
    slot_minutes         INTEGER NOT NULL DEFAULT 30,
    min_duration_minutes INTEGER,
    status               TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'confirmed', 'closed')),
    confirmed_start      TEXT,
    confirmed_end        TEXT,
    created_by           INTEGER,
    created_at           DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (room_id) REFERENCES rooms (id) ON DELETE CASCADE,
    FOREIGN KEY (created_by) REFERENCES members (id) ON DELETE SET NULL
  );

  -- 날짜별 메모 (투표의 후보 날짜마다 멤버가 남기는 짧은 글. 투표를 지우면 같이 지워짐)
  CREATE TABLE IF NOT EXISTS poll_memos (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    poll_id    INTEGER NOT NULL,
    member_id  INTEGER,                         -- 쓴 사람 (내보내지면 NULL → "나간 멤버")
    date       TEXT NOT NULL,                   -- 'YYYY-MM-DD' (투표 후보 날짜 중 하나)
    content    TEXT NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (poll_id) REFERENCES polls (id) ON DELETE CASCADE,
    FOREIGN KEY (member_id) REFERENCES members (id) ON DELETE SET NULL
  );

  -- 4. 필수 참석자
  CREATE TABLE IF NOT EXISTS poll_required_members (
    poll_id   INTEGER NOT NULL,
    member_id INTEGER NOT NULL,
    PRIMARY KEY (poll_id, member_id),
    FOREIGN KEY (poll_id) REFERENCES polls (id) ON DELETE CASCADE,
    FOREIGN KEY (member_id) REFERENCES members (id) ON DELETE CASCADE
  );

  -- 5. 가능 시간 (level: 2 = 가능, 1 = 애매 / 불가는 저장하지 않음)
  CREATE TABLE IF NOT EXISTS availabilities (
    poll_id   INTEGER NOT NULL,
    member_id INTEGER NOT NULL,
    slot      TEXT NOT NULL,
    level     INTEGER NOT NULL CHECK (level IN (1, 2)),
    PRIMARY KEY (poll_id, member_id, slot),
    FOREIGN KEY (poll_id) REFERENCES polls (id) ON DELETE CASCADE,
    FOREIGN KEY (member_id) REFERENCES members (id) ON DELETE CASCADE
  );

  -- 6. 링크보드
  CREATE TABLE IF NOT EXISTS links (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    room_id     TEXT NOT NULL,
    url         TEXT NOT NULL,
    title       TEXT,
    description TEXT,
    image_url   TEXT,
    site_name   TEXT,
    service     TEXT NOT NULL DEFAULT 'etc',
    created_by  INTEGER,
    created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (room_id) REFERENCES rooms (id) ON DELETE CASCADE,
    FOREIGN KEY (created_by) REFERENCES members (id) ON DELETE SET NULL
  );

  -- 7. 리마인더 예약
  CREATE TABLE IF NOT EXISTS reminders (
    id      INTEGER PRIMARY KEY AUTOINCREMENT,
    poll_id INTEGER NOT NULL,
    kind    TEXT NOT NULL CHECK (kind IN ('1d', '1h')),
    fire_at TEXT NOT NULL,
    sent_at TEXT,
    FOREIGN KEY (poll_id) REFERENCES polls (id) ON DELETE CASCADE
  );

  -- 인덱스
  CREATE INDEX IF NOT EXISTS idx_members_room       ON members (room_id);
  CREATE INDEX IF NOT EXISTS idx_poll_memos_poll   ON poll_memos (poll_id, date);
  CREATE INDEX IF NOT EXISTS idx_polls_room         ON polls (room_id, status);
  CREATE INDEX IF NOT EXISTS idx_avail_poll_slot    ON availabilities (poll_id, slot);
  CREATE INDEX IF NOT EXISTS idx_links_room         ON links (room_id);
  CREATE INDEX IF NOT EXISTS idx_reminders_pending  ON reminders (sent_at, fire_at);
`;

// 이미 만들어진 DB 에 새 컬럼 추가 (CREATE TABLE IF NOT EXISTS 는 기존 테이블을 바꾸지 않아서)
const MIGRATIONS = [
  {
    table: 'rooms',
    column: 'pinned_poll_id',
    sql: 'ALTER TABLE rooms ADD COLUMN pinned_poll_id INTEGER REFERENCES polls (id) ON DELETE SET NULL',
  },
  {
    table: 'rooms',
    column: 'calendar_key',
    sql: 'ALTER TABLE rooms ADD COLUMN calendar_key TEXT',
  },
];

async function migrate() {
  for (const m of MIGRATIONS) {
    const columns = await db.all(`PRAGMA table_info(${m.table})`);
    if (!columns.some((c) => c.name === m.column)) {
      await db.exec(m.sql);
      console.log(`🔧 DB 업데이트: ${m.table}.${m.column} 추가`);
    }
  }
}

async function initDB() {
  console.log('📦 데이터베이스 스키마 확인 중...');
  await db.exec(SCHEMA);
  await migrate();
  const tables = await db.all(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name"
  );
  console.log(`✅ 테이블 ${tables.length}개 준비 완료: ${tables.map((t) => t.name).join(', ')}`);
}

// `npm run db:init` 으로 단독 실행할 때
if (require.main === module) {
  initDB()
    .then(() => db.close())
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('❌ 데이터베이스 초기화 실패:', err);
      process.exit(1);
    });
}

module.exports = initDB;
