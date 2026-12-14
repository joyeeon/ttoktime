/* [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함 */


const fs = require('fs');
const path = require('path');
const sqlite3 = require('sqlite3');
const config = require('../config');

//[본인 설명] DB 파일을 둘 data/ 폴더가 없으면 직접 만든다. 
fs.mkdirSync(path.dirname(config.dbPath), { recursive: true });

//[본인 설명] SQLite 연결. 연결 실패하면 콘솔에 에러를 찍는다.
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

    //[본인 설명] 여러 작업을 전부 성공하거나 전부 취소되게 묶는다. 
    //queue = next.catch(() => {}): 앞 트랜잭션이 실패해도 줄이 멈추지 않게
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
