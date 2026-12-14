/* [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함 */
// SQLite DB 를 안전하게 한 파일로 복사 / 검사 (S3 백업·복구 스크립트에서 사용)
//
//   node scripts/db-snapshot.js snapshot <원본.db> <저장할.db>
//     → 서버가 쓰는 중이어도 깨지지 않은 복사본을 만듦 (VACUUM INTO: 한 시점의 내용을 통째로 새 파일에 씀)
//       그냥 cp 로 복사하면 쓰는 도중의 파일이 복사돼서 깨질 수 있음
//   node scripts/db-snapshot.js check <파일.db>
//     → 파일이 정상인지 검사 (PRAGMA integrity_check) + 방/투표 개수 출력. 이상하면 종료 코드 1

const fs = require('fs');
const sqlite3 = require('sqlite3');

//[본인 설명] sqlite3의 콜백 함수들을 await로 쓸 수 있게 Promise로 감싼 도우미들
function open(file, mode) {
  return new Promise((resolve, reject) => {
    const db = new sqlite3.Database(file, mode, (err) => (err ? reject(err) : resolve(db)));
  });
}
const run = (db, sql, params = []) => new Promise((res, rej) => db.run(sql, params, (e) => (e ? rej(e) : res())));
const get = (db, sql) => new Promise((res, rej) => db.get(sql, (e, row) => (e ? rej(e) : res(row))));
const close = (db) => new Promise((res) => db.close(() => res()));

/*
[본인 설명] 쓰는 중인 DB를 cp로 그냥 복사하면 쓰는 도중의 파일이 복사돼서 깨질 수 있다.
VACUUM INTO는 한 시점의 내용을 통째로 새 파일에 써서 깨지지 않은 복사본을 만든다.
읽기 전용(OPEN_READONLY)으로 열어서 원본은 건드리지 않고, busy_timeout으로 잠겨 있으면 5초까지 기다린다.
*/
async function snapshot(src, dest) {
  if (!fs.existsSync(src)) throw new Error(`원본 DB 가 없어요: ${src}`);
  if (fs.existsSync(dest)) fs.unlinkSync(dest); // VACUUM INTO 는 이미 있는 파일에 못 씀
  const db = await open(src, sqlite3.OPEN_READONLY);
  await run(db, 'PRAGMA busy_timeout = 5000');
  await run(db, 'VACUUM INTO ?', [dest]);
  await close(db);
  console.log(`📸 스냅샷 완료: ${dest} (${fs.statSync(dest).size} bytes)`);
}

//[본인 설명] PRAGMA integrity_check로 파일이 정상인지 검사한다. 'ok'가 아니면 에러(종료 코드 1). 정상이면 방, 투표 개수를 보여준다.
async function check(file) {
  if (!fs.existsSync(file)) throw new Error(`파일이 없어요: ${file}`);
  const db = await open(file, sqlite3.OPEN_READONLY);
  const { integrity_check: result } = await get(db, 'PRAGMA integrity_check');
  if (result !== 'ok') {
    await close(db);
    throw new Error(`DB 검사 실패: ${result}`);
  }
  const rooms = await get(db, 'SELECT COUNT(*) AS n FROM rooms');
  const polls = await get(db, 'SELECT COUNT(*) AS n FROM polls');
  await close(db);
  console.log(`✅ DB 정상 (방 ${rooms.n}개, 투표 ${polls.n}개)`);
}

const [cmd, a, b] = process.argv.slice(2);
//[본인 설명] 명령어(snapshot/check)에 따라 함수를 고른다. 실패하면 종료 코드 1이라 셸 스크립트의 set -e가 거기서 멈춘다.
const task = cmd === 'snapshot' && a && b ? snapshot(a, b) : cmd === 'check' && a ? check(a) : null;
if (!task) {
  console.error('사용법: node scripts/db-snapshot.js snapshot <원본.db> <저장할.db> | check <파일.db>');
  process.exit(2);
}
task.catch((err) => {
  console.error('❌', err.message);
  process.exit(1);
});
