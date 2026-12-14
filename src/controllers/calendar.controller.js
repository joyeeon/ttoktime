/* [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함 */
const crypto = require('crypto');
const db = require('../db');
const config = require('../config');
const { HttpError } = require('../utils/httpError');
const { randomId } = require('../utils/ids');
const { buildCalendar } = require('../services/ics');
const realtime = require('../socket/realtime');

// 캘린더 구독 주소 = /api/rooms/<방>/calendar.ics?key=<비밀키>
// 캘린더 앱은 로그인 토큰을 보낼 수 없어서, 주소 안의 비밀키로 확인합니다.
// (방 멤버에게만 이 주소를 보여주고, 방장이 키를 새로 만들면 예전 주소는 막힘)

const KEY_LENGTH = 24;

function calendarPath(roomId, key) {
  return `/api/rooms/${roomId}/calendar.ics?key=${key}`;
}

// 키가 없으면 만들어서 저장 (예전에 만든 방도 처음 열 때 자동으로 생김)
//[본인 설명] 24자 랜덤 키를 만들어서 DB에 저장한다. 이미 있으면 그대로 반환한다.
async function ensureCalendarKey(room) {
  if (room.calendar_key) return room.calendar_key;
  const key = randomId(KEY_LENGTH);
  await db.run('UPDATE rooms SET calendar_key = ? WHERE id = ? AND calendar_key IS NULL', [key, room.id]);
  const row = await db.get('SELECT calendar_key FROM rooms WHERE id = ?', [room.id]); // 동시에 만들었으면 먼저 저장된 키 사용
  return row.calendar_key;
}


// 길이가 달라도 시간 차이로 키를 추측할 수 없게 비교
function sameKey(a, b) {
  const ha = crypto.createHash('sha256').update(String(a)).digest();
  const hb = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}

// GET /api/rooms/:roomId/calendar.ics?key=...  (토큰 없이, 키로 확인)
async function getCalendarFeed(req, res) {
  const room = await db.get('SELECT id, name, calendar_key FROM rooms WHERE id = ?', [req.params.roomId]);
  // 방이 없거나 키가 틀리면 똑같이 404 (방이 있는지도 알려주지 않음)
  if (!room || !room.calendar_key || !sameKey(req.query.key ?? '', room.calendar_key)) {
    throw new HttpError(404, '캘린더를 찾을 수 없어요.');
  }
  const polls = await db.all(
    "SELECT id, title, confirmed_start, confirmed_end FROM polls WHERE room_id = ? AND status = 'confirmed' ORDER BY confirmed_start",
    [room.id]
  );
  const baseUrl = config.publicUrl || `${req.protocol}://${req.get('host')}`;
  const host = req.hostname || 'ttoktime';
  res.set({
    'Content-Type': 'text/calendar; charset=utf-8',
    'Content-Disposition': 'inline; filename="ttoktime.ics"',
    'Cache-Control': 'no-cache',
  });
  res.send(buildCalendar({ room, polls, baseUrl, host }));
}

// POST /api/rooms/:roomId/calendar/reset  키 새로 만들기 (방장) → 예전 구독 주소는 더 이상 안 됨
async function resetCalendarKey(req, res) {
  const key = randomId(KEY_LENGTH);
  await db.run('UPDATE rooms SET calendar_key = ? WHERE id = ?', [key, req.params.roomId]);
  realtime.toRoom(req.params.roomId, 'room:updated', {}); // 다른 사람 화면의 구독 주소도 바뀌게
  res.json({ success: true, calendarPath: calendarPath(req.params.roomId, key) });
}

module.exports = { ensureCalendarKey, calendarPath, getCalendarFeed, resetCalendarKey };
