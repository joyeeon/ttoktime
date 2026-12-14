/* [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함 */
const db = require('../db');
const { HttpError } = require('../utils/httpError');
const { toMinutes, fromMinutes, splitSlot, buildSlots } = require('../utils/time');
const v = require('../utils/validate');
const { serializeMember } = require('./room.controller');
const realtime = require('../socket/realtime');
const { recommend } = require('../utils/recommend');
const config = require('../config');
const discord = require('../services/discord');
const reminders = require('../services/reminders');

// 투표 칸은 1시간 단위로 고정 (회의 일정은 정각 단위로 잡는 경우가 대부분이라 단순하게)
const SLOT_MINUTES = 60;
const MAX_DATES = 21; // 3주 (화면에서는 일주일씩 끊어서 아래로 쌓음)
// "날짜만 투표": 하루 전체를 한 칸(1440분)으로 봄 → 칸이 적어서 날짜를 더 많이(세 달치) 고를 수 있음
// 칸 계산/저장/추천/확정 로직은 시간 투표와 똑같이 재사용 (칸 이름: '2026-12-05T00:00')
const DAY_MINUTES = 24 * 60;
const MAX_DATES_DATE_MODE = 92;
const isDateMode = (p) => p.slot_minutes === DAY_MINUTES;
const INSERT_CHUNK = 300; // 한 번의 INSERT 에 넣을 최대 행 수

//[본인 설명] 투표 관련 API 핸들러 관리. 투표 만들기, 조회, 응답 저장, 확정, 추천 등

// ── 응답 모양 만들기 ─────────────────────────────

function serializePoll(p) {
  return {
    id: p.id,
    roomId: p.room_id,
    title: p.title,
    mode: isDateMode(p) ? 'date' : 'time', // time = 시간까지, date = 날짜만
    dates: JSON.parse(p.dates),
    startTime: p.start_time,
    endTime: p.end_time,
    slotMinutes: p.slot_minutes,
    minDurationMinutes: p.min_duration_minutes,
    status: p.status,
    confirmedStart: p.confirmed_start,
    confirmedEnd: p.confirmed_end,
    createdBy: p.created_by,
    createdAt: p.created_at,
    ...(p.respondent_count !== undefined && { respondentCount: p.respondent_count }),
  };
}

// DB 행 → 칸 계산에 필요한 값
function pollGrid(p) {
  return {
    dates: JSON.parse(p.dates),
    startTime: p.start_time,
    endTime: p.end_time,
    slotMinutes: p.slot_minutes,
  };
}

// /api/polls/:pollId 로 들어온 요청에서 투표를 미리 읽어 req.poll 에 넣음 (라우터의 router.param 에서 사용)
async function loadPoll(req, pollIdParam) {
  const pollId = Number(pollIdParam);
  if (!Number.isInteger(pollId) || pollId < 1) throw new HttpError(404, '투표를 찾을 수 없어요.');
  const poll = await db.get('SELECT * FROM polls WHERE id = ?', [pollId]);
  if (!poll) throw new HttpError(404, '투표를 찾을 수 없어요.');
  req.poll = poll;
}

// 디스코드 메시지에 넣을 사이트 주소 (.env 의 PUBLIC_URL, 없으면 지금 요청 주소)
function siteUrl(req) {
  return config.publicUrl || `${req.protocol}://${req.get('host')}`;
}

const getRoomRow = (roomId) => db.get('SELECT * FROM rooms WHERE id = ?', [roomId]);

// 투표 상태가 바뀌면(확정/다시 열기/마감) 방 전체에 알림
function notifyPollUpdated(pollRow) {
  realtime.toRoom(pollRow.room_id, 'poll:updated', { poll: serializePoll(pollRow) });
}

// ── 핸들러 ─────────────────────────────────────

// GET /api/rooms/:roomId/polls  투표 목록 (진행 중 → 확정 → 마감 순)
async function listPolls(req, res) {
  const rows = await db.all(
    `SELECT p.*,
            (SELECT COUNT(DISTINCT a.member_id) FROM availabilities a WHERE a.poll_id = p.id) AS respondent_count
     FROM polls p
     WHERE p.room_id = ?
     ORDER BY CASE p.status WHEN 'open' THEN 0 WHEN 'confirmed' THEN 1 ELSE 2 END, p.id DESC`,
    [req.params.roomId]
  );
  res.json({ success: true, polls: rows.map(serializePoll) });
}

// POST /api/rooms/:roomId/polls  투표 만들기
async function createPoll(req, res) {
  const roomId = req.params.roomId;
  const body = req.body || {};

  const title = v.text(body.title, '투표 제목', { max: 40 });

  const mode = body.mode ?? 'time';
  if (mode !== 'time' && mode !== 'date') throw new HttpError(400, '투표 방식이 올바르지 않아요.');
  const dateMode = mode === 'date';

  // 후보 날짜: 시간 투표 1~21개 / 날짜만 투표 1~92개, 중복 제거, 날짜순 정렬
  if (!Array.isArray(body.dates) || body.dates.length === 0) throw new HttpError(400, '후보 날짜를 하나 이상 골라 주세요.');
  const dates = [...new Set(body.dates.map((d) => v.date(d, '후보 날짜')))].sort();
  const maxDates = dateMode ? MAX_DATES_DATE_MODE : MAX_DATES;
  if (dates.length > maxDates) throw new HttpError(400, `후보 날짜는 최대 ${maxDates}개까지 고를 수 있어요.`);

  // 날짜만 투표는 시간 범위를 받지 않고 00:00~24:00 한 칸으로 고정
  const startTime = dateMode ? '00:00' : v.time(body.startTime ?? '09:00', '시작 시각');
  const endTime = dateMode ? '24:00' : v.time(body.endTime ?? '24:00', '끝 시각');
  const slotMinutes = dateMode ? DAY_MINUTES : SLOT_MINUTES;

  const start = toMinutes(startTime);
  const end = toMinutes(endTime);
  if (start >= end) throw new HttpError(400, '끝 시각은 시작 시각보다 늦어야 해요.');
  if (start % slotMinutes !== 0 || end % slotMinutes !== 0) {
    throw new HttpError(400, '시작/끝 시각은 정각(예: 18:00)으로 골라 주세요.');
  }

  // 최소 연속 시간 (추천 기능용, 선택)
  let minDuration = null;
  if (!dateMode && body.minDurationMinutes !== undefined && body.minDurationMinutes !== null) {
    minDuration = v.int(body.minDurationMinutes, '최소 연속 시간', { min: slotMinutes, max: end - start });
    if (minDuration % slotMinutes !== 0) throw new HttpError(400, '최소 연속 시간은 1시간 단위로 정해 주세요.');
  }

  // 필수 참석자 (선택): 이 방의 멤버여야 함
  let requiredIds = [];
  if (body.requiredMemberIds !== undefined) {
    if (!Array.isArray(body.requiredMemberIds)) throw new HttpError(400, '필수 참석자 형식이 올바르지 않아요.');
    requiredIds = [...new Set(body.requiredMemberIds.map((id) => v.int(id, '필수 참석자', { min: 1 })))];
    if (requiredIds.length > 0) {
      const found = await db.all(
        `SELECT id FROM members WHERE room_id = ? AND id IN (${requiredIds.map(() => '?').join(',')})`,
        [roomId, ...requiredIds]
      );
      if (found.length !== requiredIds.length) throw new HttpError(400, '필수 참석자 중에 이 방 멤버가 아닌 사람이 있어요.');
    }
  }

  const pollId = await db.transaction(async () => {
    const { lastID } = await db.run(
      `INSERT INTO polls (room_id, title, dates, start_time, end_time, slot_minutes, min_duration_minutes, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [roomId, title, JSON.stringify(dates), startTime, endTime, slotMinutes, minDuration, req.member.id]
    );
    for (const memberId of requiredIds) {
      await db.run('INSERT INTO poll_required_members (poll_id, member_id) VALUES (?, ?)', [lastID, memberId]);
    }
    return lastID;
  });

  const poll = await db.get('SELECT * FROM polls WHERE id = ?', [pollId]);
  realtime.toRoom(roomId, 'poll:created', { poll: serializePoll(poll) }); // 방 대시보드 목록 갱신
  const roomRow = await getRoomRow(roomId);
  discord.sendInBackground(roomRow, discord.pollCreatedMessage(roomRow, poll, siteUrl(req), req.member.nickname), 'poll-created');
  res.status(201).json({ success: true, poll: serializePoll(poll), requiredMemberIds: requiredIds });
}

// GET /api/polls/:pollId  투표 상세 + 모든 사람의 응답
async function getPoll(req, res) {
  const poll = req.poll;
  const [required, rows, members] = await Promise.all([
    db.all('SELECT member_id FROM poll_required_members WHERE poll_id = ?', [poll.id]),
    db.all('SELECT member_id, slot, level FROM availabilities WHERE poll_id = ?', [poll.id]),
    db.all('SELECT * FROM members WHERE room_id = ? ORDER BY id', [poll.room_id]),
  ]);

  // { 멤버번호: { 칸: 단계 } } 모양으로 묶기
  const responses = {};
  for (const r of rows) {
    if (!responses[r.member_id]) responses[r.member_id] = {};
    responses[r.member_id][r.slot] = r.level;
  }

  res.json({
    success: true,
    poll: serializePoll(poll),
    requiredMemberIds: required.map((r) => r.member_id),
    members: members.map(serializeMember),
    responses,
    me: serializeMember(req.member),
  });
}

// GET /api/polls/:pollId/recommendations  스마트 시간 추천 (utils/recommend.js)
async function getRecommendations(req, res) {
  const poll = req.poll;
  const [members, required, rows] = await Promise.all([
    db.all('SELECT id FROM members WHERE room_id = ? ORDER BY id', [poll.room_id]),
    db.all('SELECT member_id FROM poll_required_members WHERE poll_id = ?', [poll.id]),
    db.all('SELECT member_id, slot, level FROM availabilities WHERE poll_id = ?', [poll.id]),
  ]);

  const responses = {};
  for (const r of rows) {
    if (!responses[r.member_id]) responses[r.member_id] = {};
    responses[r.member_id][r.slot] = r.level;
  }

  const recommendations = recommend({
    ...pollGrid(poll),
    minDurationMinutes: poll.min_duration_minutes,
    memberIds: members.map((m) => m.id),
    requiredIds: required.map((r) => r.member_id),
    responses,
  });

  res.json({
    success: true,
    conditions: {
      minDurationMinutes: poll.min_duration_minutes || poll.slot_minutes,
      requiredMemberIds: required.map((r) => r.member_id),
    },
    respondentCount: Object.keys(responses).length,
    recommendations,
  });
}

// PUT /api/polls/:pollId/availability  내 가능 시간 저장 (전체 덮어쓰기)
// body: { slots: { "2026-11-27T19:00": 2, "2026-11-27T20:00": 2, ... } }  2 = 가능, 없거나 0 = 불가
// ('애매' 단계는 쓰지 않음: 확실히 되는 시간만 받아서 추천과 확정을 단순하고 정확하게)
async function saveAvailability(req, res) {
  const poll = req.poll;
  if (poll.status !== 'open') throw new HttpError(409, '이미 확정되었거나 마감된 투표예요.');

  const input = req.body?.slots;
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new HttpError(400, 'slots 형식이 올바르지 않아요.');
  }

  const validSlots = new Set(buildSlots(pollGrid(poll)));
  const entries = [];
  for (const [slot, rawLevel] of Object.entries(input)) {
    const level = Number(rawLevel);
    if (level === 0) continue;
    if (level !== 2) throw new HttpError(400, '응답은 0(불가) 또는 2(가능)만 쓸 수 있어요.');
    if (!validSlots.has(slot)) throw new HttpError(400, `투표 범위에 없는 시간이에요: ${slot}`);
    entries.push([slot, level]);
  }

  // 기존 응답 지우고 새로 넣기 (트랜잭션: 중간에 실패하면 원래대로)
  await db.transaction(async () => {
    await db.run('DELETE FROM availabilities WHERE poll_id = ? AND member_id = ?', [poll.id, req.member.id]);
    for (let i = 0; i < entries.length; i += INSERT_CHUNK) {
      const chunk = entries.slice(i, i + INSERT_CHUNK);
      const placeholders = chunk.map(() => '(?, ?, ?, ?)').join(',');
      const params = chunk.flatMap(([slot, level]) => [poll.id, req.member.id, slot, level]);
      await db.run(`INSERT INTO availabilities (poll_id, member_id, slot, level) VALUES ${placeholders}`, params);
    }
  });

  // 같은 투표를 보고 있는 사람들에게 내 응답 전체를 보냄 → 받은 쪽은 이 멤버 응답을 통째로 교체
  realtime.toPoll(poll.id, 'availability:updated', {
    pollId: poll.id,
    memberId: req.member.id,
    slots: Object.fromEntries(entries),
  });
  res.json({ success: true, saved: entries.length });
}

// POST /api/polls/:pollId/confirm  일정 확정 (방장)
// body: { start: "2026-11-27T19:00", end: "2026-11-27T21:00" }  end 는 끝나는 시각
async function confirmPoll(req, res) {
  const poll = req.poll;
  if (poll.status === 'closed') throw new HttpError(409, '마감된 투표는 확정할 수 없어요. 먼저 다시 열어 주세요.');

  const startSlot = v.slot(req.body?.start, '시작 시간');
  const endSlot = v.slot(req.body?.end, '끝 시간');
  const s = splitSlot(startSlot);
  const e = splitSlot(endSlot);
  const grid = pollGrid(poll);

  if (s.date !== e.date) throw new HttpError(400, '시작과 끝은 같은 날이어야 해요.');
  if (!grid.dates.includes(s.date)) throw new HttpError(400, '후보 날짜가 아닌 날이에요.');
  if (s.minutes >= e.minutes) throw new HttpError(400, '끝 시간은 시작 시간보다 늦어야 해요.');

  const dayStart = toMinutes(grid.startTime);
  const dayEnd = toMinutes(grid.endTime);
  if (s.minutes < dayStart || e.minutes > dayEnd) {
    throw new HttpError(400, `${grid.startTime}~${grid.endTime} 사이로 골라 주세요.`);
  }
  if ((s.minutes - dayStart) % grid.slotMinutes !== 0 || (e.minutes - dayStart) % grid.slotMinutes !== 0) {
    throw new HttpError(400, `${grid.slotMinutes}분 단위로 골라 주세요.`);
  }

  // 24:00 은 그대로 저장 (같은 날 자정 = 하루 끝)
  const confirmedStart = `${s.date}T${fromMinutes(s.minutes)}`;
  const confirmedEnd = `${e.date}T${fromMinutes(e.minutes)}`;
  await db.run("UPDATE polls SET status = 'confirmed', confirmed_start = ?, confirmed_end = ? WHERE id = ?", [
    confirmedStart,
    confirmedEnd,
    poll.id,
  ]);

  const updated = await db.get('SELECT * FROM polls WHERE id = ?', [poll.id]);
  notifyPollUpdated(updated);

  // 리마인더 예약 (하루 전 / 1시간 전) + 디스코드 확정 알림
  await reminders.scheduleReminders(updated);
  const room = await getRoomRow(poll.room_id);
  if (discord.isEnabled(room)) {
    // 확정된 시간 전체가 되는 사람 = 확정 구간의 모든 칸에 "가능"을 칠한 사람
    const slots = buildSlots({ dates: [s.date], startTime: fromMinutes(s.minutes), endTime: fromMinutes(e.minutes), slotMinutes: grid.slotMinutes });
    const attendees = await db.all(
      `SELECT m.nickname FROM members m
       JOIN availabilities a ON a.member_id = m.id AND a.poll_id = ? AND a.level = 2
       WHERE a.slot IN (${slots.map(() => '?').join(',')})
       GROUP BY m.id HAVING COUNT(*) = ? ORDER BY m.id`,
      [poll.id, ...slots, slots.length]
    );
    discord.sendInBackground(room, discord.pollConfirmedMessage(room, updated, siteUrl(req), attendees.map((a) => a.nickname)), 'poll-confirmed');
  }
  res.json({ success: true, poll: serializePoll(updated) });
}

// POST /api/polls/:pollId/reopen  확정 취소 / 마감 취소 → 다시 진행 중으로 (방장)
async function reopenPoll(req, res) {
  await reminders.clearReminders(req.poll.id); // 확정이 풀리면 예약된 리마인더도 취소
  await db.run("UPDATE polls SET status = 'open', confirmed_start = NULL, confirmed_end = NULL WHERE id = ?", [
    req.poll.id,
  ]);
  const updated = await db.get('SELECT * FROM polls WHERE id = ?', [req.poll.id]);
  notifyPollUpdated(updated);
  res.json({ success: true, poll: serializePoll(updated) });
}

// POST /api/polls/:pollId/close  확정 없이 마감 (방장)
async function closePoll(req, res) {
  await reminders.clearReminders(req.poll.id);
  await db.run("UPDATE polls SET status = 'closed', confirmed_start = NULL, confirmed_end = NULL WHERE id = ?", [
    req.poll.id,
  ]);
  const updated = await db.get('SELECT * FROM polls WHERE id = ?', [req.poll.id]);
  notifyPollUpdated(updated);
  res.json({ success: true, poll: serializePoll(updated) });
}

// DELETE /api/polls/:pollId  투표 삭제 (방장)
async function deletePoll(req, res) {
  await db.run('DELETE FROM polls WHERE id = ?', [req.poll.id]);
  realtime.toRoom(req.poll.room_id, 'poll:deleted', { pollId: req.poll.id });
  res.json({ success: true });
}

module.exports = {
  loadPoll,
  listPolls,
  createPoll,
  getPoll,
  getRecommendations,
  saveAvailability,
  confirmPoll,
  reopenPoll,
  closePoll,
  deletePoll,
};
