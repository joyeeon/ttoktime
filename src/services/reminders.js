/* [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함 */
// 리마인더: 확정된 일정 하루 전 / 1시간 전에 디스코드로 알림
//
// - 확정할 때 reminders 테이블에 "보낼 시각"을 저장 (서버가 재시작돼도 예약이 사라지지 않게 DB 에 저장)
// - node-cron 이 1분마다 "보낼 시각이 지났고 아직 안 보낸" 예약을 찾아서 보냄
// - 다시 열기 / 마감 / 삭제하면 아직 안 보낸 예약은 지움

/*
[본인 설명] 확정된 일정 하루 전, 1시간 전에 디스코드로 알림을 보낸다.
보낼 시각을 DB에 저장해 두고 1분마다 확인한다.
메모리 타이머가 아니라 DB에 저장하기 때문에 서버가 재시작돼도 예약이 사라지지 않는다.
*/
const cron = require('node-cron');
const db = require('../db');
const config = require('../config');
const discord = require('./discord');
const { nowKST, shiftKST } = require('../utils/time');

//[본인 설명] 알림 종류. 하루 전(24*60분), 1시간 전(60분)
const KINDS = [
  { kind: '1d', minutesBefore: 24 * 60 },
  { kind: '1h', minutesBefore: 60 },
];
// 날짜만 투표는 시작이 그날 00:00 이라 "하루 전 / 1시간 전"이 한밤중이 됨 → 전날 오전 9시에 한 번만
//[본인 설명] 날짜만 투표는 시작이 00:00이라 하루 전 알림이 한밤중이 된다. 그래서 전날 오전 9시(15시간 전)에 한 번만 보낸다.
const DATE_MODE_KINDS = [{ kind: '1d', minutesBefore: 15 * 60 }];

// 일정 확정 시 호출: 기존 예약 지우고 새로 만들기 (이미 지난 시각의 알림은 만들지 않음)
/*
[본인 설명] 일정을 확정할 때 부른다.
기존 예약을 지우고, 종류별로 보낼 시각을 계산해서 저장한다.
이미 지난 시각이면 만들지 않는다. (예: 3시간 뒤 일정이면 하루 전 알림은 의미 없음)
*/
async function scheduleReminders(poll) {
  await clearReminders(poll.id);
  if (poll.status !== 'confirmed' || !poll.confirmed_start) return [];
  const now = nowKST();
  const created = [];
  const kinds = poll.slot_minutes === 24 * 60 ? DATE_MODE_KINDS : KINDS;
  for (const { kind, minutesBefore } of kinds) {
    const fireAt = shiftKST(poll.confirmed_start, -minutesBefore);
    if (fireAt <= now) continue; // 예) 3시간 뒤 일정이면 "하루 전" 알림은 의미 없음
    await db.run('INSERT INTO reminders (poll_id, kind, fire_at) VALUES (?, ?, ?)', [poll.id, kind, fireAt]);
    created.push({ kind, fireAt });
  }
  return created;
}

// 아직 안 보낸 예약 지우기
//[본인 설명] 아직 안 보낸 예약만 지운다. 다시 열기, 마감, 삭제할 때 쓴다.
async function clearReminders(pollId) {
  await db.run('DELETE FROM reminders WHERE poll_id = ? AND sent_at IS NULL', [pollId]);
}

// 보낼 시각이 된 예약 처리. now 를 넣으면 그 시각 기준으로 (테스트용)
/*
[본인 설명] 1분마다 불려서 보낼 시각이 지났고 아직 안 보낸 예약을 찾아 보낸다.
JOIN으로 리마인더, 투표, 방 정보를 한 번에 가져온다.
보내기 전에 먼저 sent_at(보냄)을 표시해서, 다음 1분 작업과 겹쳐도 두 번 보내지 않게 한다.
확정이 풀렸거나 일정이 지났거나 디스코드가 꺼져 있으면 건너뛴다.
*/
async function processDueReminders(now = nowKST()) {
  const due = await db.all(
    `SELECT r.id, r.kind, p.*, rm.name AS room_name, rm.features AS room_features, rm.discord_webhook_url
     FROM reminders r
     JOIN polls p ON p.id = r.poll_id
     JOIN rooms rm ON rm.id = p.room_id
     WHERE r.sent_at IS NULL AND r.fire_at <= ?
     ORDER BY r.fire_at`,
    [now]
  );

  const results = [];
  for (const row of due) {
    // 먼저 "보냄" 표시 → 보내는 도중 다음 1분 작업이 겹쳐도 두 번 보내지 않음
    await db.run('UPDATE reminders SET sent_at = ? WHERE id = ? AND sent_at IS NULL', [now, row.id]);

    const room = { id: row.room_id, name: row.room_name, features: row.room_features, discord_webhook_url: row.discord_webhook_url };
    // 그 사이 일정이 지나갔거나 확정이 풀렸으면 건너뜀
    if (row.status !== 'confirmed' || row.confirmed_start <= now || !discord.isEnabled(room)) {
      results.push({ id: row.id, skipped: true });
      continue;
    }
    const result = await discord.send(room.discord_webhook_url, discord.reminderMessage(room, row, row.kind, config.publicUrl));
    if (!result.ok) console.warn(`⚠️ 리마인더 전송 실패 (예약 ${row.id}):`, result.status ?? '', result.error);
    results.push({ id: row.id, kind: row.kind, ok: result.ok });
  }
  return results;
}

// 서버 시작 시 호출: 1분마다 실행
//[본인 설명] 서버 시작할 때 부른다. node-cron으로 1분마다 실행한다. '* * * * *'는 매분이라는 뜻 (분 시 일 월 요일 순서)
function startReminderScheduler() {
  const task = cron.schedule('* * * * *', () => {
    processDueReminders().catch((err) => console.error('리마인더 처리 오류', err));
  });
  console.log('⏰ 리마인더 스케줄러 시작 (1분마다 확인)');
  return task;
}

module.exports = { scheduleReminders, clearReminders, processDueReminders, startReminderScheduler };
