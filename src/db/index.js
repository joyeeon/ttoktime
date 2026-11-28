const fs = require('fs');
const path = require('path');
const sqlite3 = require('sqlite3');
const config = require('../config');

fs.mkdirSync(path.dirname(config.dbPath), { recursive: true });

const raw = new sqlite3.Database(config.dbPath, (err) => {
  if (err) {
    console.error('❌ SQLite 연결 실패:', err.message);
  } else {
    console.log('✅ SQLite 연결:', config.dbPath);
  }
});

// 외래키 제약조건 활성화 + 동시 접근 시 잠금 대기
raw.serialize(() => {
  raw.run('PRAGMA foreign_keys = ON;');
  raw.run('PRAGMA busy_timeout = 5000;');
});

// Promise 기반 헬퍼
const db = {
  all: (sql, params = []) =>
    new Promise((resolve, reject) => {
      raw.all(sql, params, (err, rows) => (err ? reject(err) : resolve(rows)));
    }),

  get: (sql, params = []) =>
    new Promise((resolve, reject) => {
      raw.get(sql, params, (err, row) => (err ? reject(err) : resolve(row)));
    }),

  run: (sql, params = []) =>
    new Promise((resolve, reject) => {
      raw.run(sql, params, function onRun(err) {
        if (err) return reject(err);
        resolve({ lastID: this.lastID, changes: this.changes });
      });
    }),

  exec: (sql) =>
    new Promise((resolve, reject) => {
      raw.exec(sql, (err) => (err ? reject(err) : resolve()));
    }),

  /**
   * 트랜잭션 실행. work 안에서 에러가 나면 전체 롤백.
   * 사용 예) await db.transaction(async () => { await db.run(...); await db.run(...); });
   * 주의: SQLite 연결이 하나라서 트랜잭션은 한 번에 하나씩만 돌도록 줄을 세웁니다.
   */
  transaction: (() => {
    let queue = Promise.resolve();
    return (work) => {
      const next = queue.then(async () => {
        await db.exec('BEGIN IMMEDIATE');
        try {
          const result = await work();
          await db.exec('COMMIT');
          return result;
        } catch (err) {
          await db.exec('ROLLBACK').catch(() => {});
          throw err;
        }
      });
      queue = next.catch(() => {});
      return next;
    };
  })(),

  close: () =>
    new Promise((resolve, reject) => {
      raw.close((err) => (err ? reject(err) : resolve()));
    }),

  raw,
};

module.exports = db;
