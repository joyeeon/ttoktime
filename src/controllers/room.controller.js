/* [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함 */
/*
[본인 설명] 이 파일의 역할은 방에 관한 API를 처리하는 것이다. 
방 만들기, 입장, 방 정보, 설정 변경, 삭제, 멤버 내보내기가 여기에 포함된다.
*/
const bcrypt = require('bcryptjs');
const db = require('../db');
const { HttpError } = require('../utils/httpError');
const { randomId } = require('../utils/ids');
const { nowKST } = require('../utils/time');
const v = require('../utils/validate');
const { signRoomToken } = require('../middlewares/auth');
const realtime = require('../socket/realtime');
const discord = require('../services/discord');
const calendar = require('./calendar.controller');

// 지금 만들 수 있는 방 타입 (couple 은 추후 확장)
const ROOM_TYPES = ['team', 'meetup'];

// 방 타입별 기본 기능(탭)
const DEFAULT_FEATURES = {
  team: ['schedule', 'links', 'notion', 'discord'],
  meetup: ['schedule', 'links', 'discord'],
  couple: ['schedule', 'memories'],
};
const ALL_FEATURES = ['schedule', 'links', 'notion', 'discord', 'memories'];

// 멤버 아바타 색 (들어온 순서대로 돌려 씀)
const MEMBER_COLORS = ['#624CAB', '#7189FF', '#A0DDFF', '#758ECD']; // 테마 팔레트 (화면은 client/src/lib/avatar.js 기준)

const MAX_MEMBERS = 50;
const BCRYPT_ROUNDS = 10;
const NO_PASSWORD = ''; // 비밀번호 없이 입장한 멤버의 password_hash 값

// 디스코드 웹훅 주소 형식
const DISCORD_WEBHOOK_RE = /^https:\/\/(?:ptb\.|canary\.)?discord(?:app)?\.com\/api\/webhooks\/\d+\/[\w-]+$/;

// ── 응답 모양 만들기 ─────────────────────────────
//[본인 설명] DB에 JSON 글자로 저장된 기능 목록을 배열로 바꾼다. 
function parseJsonArray(value) {
  try {
    const arr = JSON.parse(value);
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

//[본인 설명] 화면에는 앞 4글자만 보이게 가린다. 웹훅 주소는 알기만 하면 누구나 그 채널에 글을 쓸 수 있기 때문이다.
// 웹훅 주소는 비밀번호와 같아서 끝부분을 가려서만 보여줍니다
function maskWebhook(url) {
  if (!url) return null;
  const id = url.match(/webhooks\/(\d+)\//)?.[1] ?? '';
  return `discord.com/api/webhooks/${id.slice(0, 4)}…/••••••`;
}

//[본인 설명] DB를 화면에 보낼 모양으로 바꾼다. 민감한 값은 빼야한다. 
function serializeRoom(room) {
  return {
    id: room.id,
    name: room.name,
    type: room.type,
    features: parseJsonArray(room.features),
    notionUrl: room.notion_url,
    pinnedPollId: room.pinned_poll_id ?? null,
    discord: {
      connected: Boolean(room.discord_webhook_url),
      masked: maskWebhook(room.discord_webhook_url),
    },
    createdAt: room.created_at,
  };
}

function serializeMember(m) {
  return { id: m.id, nickname: m.nickname, role: m.role, color: m.color };
}

//[본인 설명] 방이 없으면 던지는 에러
async function findRoomOr404(roomId) {
  const room = await db.get('SELECT * FROM rooms WHERE id = ?', [roomId]);
  if (!room) throw new HttpError(404, '방을 찾을 수 없어요. 링크를 다시 확인해 주세요.');
  return room;
}

//[본인 설명] 프로필 색을 골라줌

async function pickColor(roomId) {
  const { count } = await db.get('SELECT COUNT(*) AS count FROM members WHERE room_id = ?', [roomId]);
  return MEMBER_COLORS[count % MEMBER_COLORS.length];
}

// ── 핸들러 ─────────────────────────────────────

/*
[본인 설명] 방 만들기 
이 함수의 흐름은 이렇다.
1. 요청에서 방 이름, 종류, 닉네임, 비밀번호를 검증한다.
2. 비밀번호를 해시화한다.
3. 랜덤한 방 ID를 생성하고, 이미 존재하는지 확인한다. (최대 5번 시도)
4. 트랜잭션을 시작하여 방과 방장을 동시에 저장한다.
5. 저장된 방장 정보를 가져와 토큰을 생성하고 응답으로 반환한다.
*/
// POST /api/rooms  방 만들기 + 만든 사람은 방장으로 입장
async function createRoom(req, res) {
  const name = v.text(req.body.name, '방 이름', { max: 40 });
  // 방 종류: 화면에서는 더 이상 고르지 않음(모든 방 = 기본 'team', 모든 기능). 커플 등 용도별 확장을 위해 칸은 남겨 둠
  const type = v.oneOf(req.body.type ?? 'team', '방 종류', ROOM_TYPES);
  const nickname = v.text(req.body.nickname, '닉네임', { max: 20 });
  const password = v.text(req.body.password, '비밀번호', { min: 4, max: 64, trim: false });

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

  // 랜덤 ID가 이미 있으면(확률은 아주 낮음) 다시 뽑기
  let roomId;
  for (let i = 0; i < 5 && !roomId; i += 1) {
    const candidate = randomId(8);
    const exists = await db.get('SELECT 1 FROM rooms WHERE id = ?', [candidate]);
    if (!exists) roomId = candidate;
  }
  if (!roomId) throw new HttpError(500, '방 주소를 만들지 못했어요. 다시 시도해 주세요.');

  // 방과 방장을 한 번에 저장 (둘 중 하나라도 실패하면 둘 다 취소)
  const memberId = await db.transaction(async () => {
    await db.run('INSERT INTO rooms (id, name, type, features) VALUES (?, ?, ?, ?)', [
      roomId,
      name,
      type,
      JSON.stringify(DEFAULT_FEATURES[type]),
    ]);
    const { lastID } = await db.run(
      'INSERT INTO members (room_id, nickname, password_hash, role, color) VALUES (?, ?, ?, ?, ?)',
      [roomId, nickname, passwordHash, 'admin', MEMBER_COLORS[0]]
    );
    return lastID;
  });

  const member = await db.get('SELECT * FROM members WHERE id = ?', [memberId]);
  res.status(201).json({
    success: true,
    roomId,
    token: signRoomToken(member),
    member: serializeMember(member),
  });
}

//[본인 설명] 토큰 없이 볼 수 있는 API로, 입장 화면용 정보를 준다.
// GET /api/rooms/:roomId/public  입장 화면용 공개 정보 (토큰 없이)
async function getPublicRoom(req, res) {
  const room = await findRoomOr404(req.params.roomId);
  const { count } = await db.get('SELECT COUNT(*) AS count FROM members WHERE room_id = ?', [room.id]);
  res.json({
    success: true,
    room: { id: room.id, name: room.name, type: room.type },
    memberCount: count,
  });
}


/*
[본인 설명] 입장 처리 코드
이미 있는 닉네임이면 다시 들어오기 가능. 
처음 쓰는 닉네임인 경우 새 멤버로 등록한다. 
새 멤버가 들어오면 실시간 알림을 보낸다.
*/
// POST /api/rooms/:roomId/join  입장
// 처음 쓰는 닉네임 → 새 멤버로 등록 / 이미 있는 닉네임 → 비밀번호 확인 후 로그인 (when2meet 방식)
// 멤버 비밀번호는 선택. 비밀번호 없이 만든 멤버는 닉네임만으로 다시 들어올 수 있음.
// (방장은 방 삭제/설정 권한이 있어서 방을 만들 때 비밀번호가 필수)
async function joinRoom(req, res) {
  const room = await findRoomOr404(req.params.roomId);
  const nickname = v.text(req.body.nickname, '닉네임', { max: 20 });
  const password = req.body.password
    ? v.text(req.body.password, '비밀번호', { min: 4, max: 64, trim: false })
    : '';

  const existing = await db.get('SELECT * FROM members WHERE room_id = ? AND nickname = ?', [room.id, nickname]);

  if (existing) {
    // password_hash 가 빈 문자열 = 비밀번호 없이 만든 멤버 → 닉네임만으로 통과
    if (existing.password_hash !== NO_PASSWORD) {
      if (!password) throw new HttpError(401, '비밀번호를 정해둔 닉네임이에요. 비밀번호를 입력해 주세요.');
      const ok = await bcrypt.compare(password, existing.password_hash);
      if (!ok) throw new HttpError(401, '이미 있는 닉네임이에요. 비밀번호가 맞지 않아요.');
    }
    return res.json({
      success: true,
      isNew: false,
      token: signRoomToken(existing),
      member: serializeMember(existing),
    });
  }

  const { count } = await db.get('SELECT COUNT(*) AS count FROM members WHERE room_id = ?', [room.id]);
  if (count >= MAX_MEMBERS) throw new HttpError(409, `한 방에는 최대 ${MAX_MEMBERS}명까지 들어올 수 있어요.`);

  const passwordHash = password ? await bcrypt.hash(password, BCRYPT_ROUNDS) : NO_PASSWORD;
  const color = await pickColor(room.id);
  let lastID;
  try {
    ({ lastID } = await db.run(
      'INSERT INTO members (room_id, nickname, password_hash, role, color) VALUES (?, ?, ?, ?, ?)',
      [room.id, nickname, passwordHash, 'member', color]
    ));
  } catch (err) {
    // 같은 닉네임으로 동시에 가입한 경우
    if (err.code === 'SQLITE_CONSTRAINT') throw new HttpError(409, '방금 다른 사람이 같은 닉네임으로 들어왔어요. 다시 시도해 주세요.');
    throw err;
  }

  const member = await db.get('SELECT * FROM members WHERE id = ?', [lastID]);
  realtime.toRoom(room.id, 'room:updated', {}); // 다른 사람 화면의 멤버 목록 갱신
  res.status(201).json({
    success: true,
    isNew: true,
    token: signRoomToken(member),
    member: serializeMember(member),
  });
}

//[본인 설명] 멤버 목록, 다가오는 일정, 진행 중 투표 수, 고정투표, 캘린더 구독주소 등 상세 정보를 준다.
// GET /api/rooms/:roomId  방 상세 (멤버, 다가오는 일정)
async function getRoom(req, res) {
  const room = await findRoomOr404(req.params.roomId);
  const members = await db.all('SELECT * FROM members WHERE room_id = ? ORDER BY id', [room.id]);

  const upcoming = await db.all(
    `SELECT id, title, confirmed_start, confirmed_end FROM polls
     WHERE room_id = ? AND status = 'confirmed' AND confirmed_end >= ?
     ORDER BY confirmed_start LIMIT 5`,
    [room.id, nowKST()]
  );
  const { openPollCount } = await db.get(
    "SELECT COUNT(*) AS openPollCount FROM polls WHERE room_id = ? AND status = 'open'",
    [room.id]
  );
  const featured = await pickFeaturedPoll(room);
  // 캘린더 구독 주소 (방 멤버에게만 보이는 값이라 방 상세에서 줌)
  const calendarPath = calendar.calendarPath(room.id, await calendar.ensureCalendarKey(room));

  res.json({
    success: true,
    room: serializeRoom(room),
    me: serializeMember(req.member),
    members: members.map(serializeMember),
    upcoming: upcoming.map((p) => ({ pollId: p.id, title: p.title, start: p.confirmed_start, end: p.confirmed_end })),
    openPollCount,
    featured,
    calendarPath,
  });
}

//[본인 설명] 고정한 투표를 가져온다.
// 방 홈에 크게 보여줄 투표: 방장이 목록에서 고정한 투표 하나만 (없으면 null → 큰 영역 없음)
async function pickFeaturedPoll(room) {
  if (!room.pinned_poll_id) return null;
  const poll = await db.get('SELECT id FROM polls WHERE id = ? AND room_id = ?', [room.pinned_poll_id, room.id]);
  return poll ? { pollId: poll.id, reason: 'pinned' } : null;
}

/*
[본인 설명] 보낸 항목을 바꾼다. 
? 자리표시자를 쓰는 이유는 SQL 인젝션 방지를 위해서다. 
room:update로 다른 사람 화면도 갱신한다.
*/
// PATCH /api/rooms/:roomId  방 설정 변경 (방장)
// 보낸 항목만 바꿉니다. notionUrl / discordWebhookUrl 에 빈 문자열이나 null 을 보내면 연결 해제.
async function updateRoom(req, res) {
  const room = await findRoomOr404(req.params.roomId);
  const body = req.body || {};
  const sets = [];
  const params = [];

  if (body.name !== undefined) {
    sets.push('name = ?');
    params.push(v.text(body.name, '방 이름', { max: 40 }));
  }

  if (body.notionUrl !== undefined) {
    let notionUrl = null;
    if (body.notionUrl) {
      notionUrl = v.httpUrl(body.notionUrl, '노션 주소');
      const host = new URL(notionUrl).hostname;
      const isNotion = host === 'notion.so' || host.endsWith('.notion.so') || host.endsWith('.notion.site');
      if (!isNotion || !notionUrl.startsWith('https://')) {
        throw new HttpError(400, '노션 페이지 주소(https://….notion.site 또는 notion.so)만 등록할 수 있어요.');
      }
    }
    sets.push('notion_url = ?');
    params.push(notionUrl);
  }

  if (body.discordWebhookUrl !== undefined) {
    let url = null;
    if (body.discordWebhookUrl) {
      url = v.text(body.discordWebhookUrl, '디스코드 웹훅 주소', { max: 300 });
      if (!DISCORD_WEBHOOK_RE.test(url)) {
        throw new HttpError(400, '디스코드 웹훅 주소 형식이 아니에요. (https://discord.com/api/webhooks/... )');
      }
    }
    sets.push('discord_webhook_url = ?');
    params.push(url);
  }

  // 방 홈에 고정할 투표 (null 이면 고정 해제 → 큰 투표 영역이 사라짐)
  if (body.pinnedPollId !== undefined) {
    let pinned = null;
    if (body.pinnedPollId !== null) {
      pinned = v.int(body.pinnedPollId, '고정할 투표', { min: 1 });
      const poll = await db.get('SELECT room_id FROM polls WHERE id = ?', [pinned]);
      if (!poll || poll.room_id !== room.id) throw new HttpError(400, '이 방의 투표만 고정할 수 있어요.');
    }
    sets.push('pinned_poll_id = ?');
    params.push(pinned);
  }

  if (body.features !== undefined) {
    if (!Array.isArray(body.features)) throw new HttpError(400, '기능 목록 형식이 올바르지 않아요.');
    const features = [...new Set(body.features)].filter((f) => ALL_FEATURES.includes(f));
    if (!features.includes('schedule')) features.unshift('schedule'); // 일정 기능은 항상 켜둠
    sets.push('features = ?');
    params.push(JSON.stringify(features));
  }
  const changed = sets.length > 0;

  if (sets.length > 0) {
    await db.run(`UPDATE rooms SET ${sets.join(', ')} WHERE id = ?`, [...params, room.id]);
  }

  const updated = await findRoomOr404(room.id);
  if (changed) realtime.toRoom(room.id, 'room:updated', {}); // 다른 사람 화면의 탭/노션도 갱신
  res.json({ success: true, room: serializeRoom(updated) });
}

//[본인 설명] 등록된 웹훅으로 테스트 메시지를 보낸다. 
// POST /api/rooms/:roomId/discord/test  디스코드 연결 테스트 메시지 (방장)
async function testDiscord(req, res) {
  const room = await findRoomOr404(req.params.roomId);
  if (!room.discord_webhook_url) throw new HttpError(400, '먼저 디스코드 웹훅 주소를 등록해 주세요.');
  const result = await discord.send(room.discord_webhook_url, discord.testMessage(room));
  if (!result.ok) {
    const reason = result.status === 404 || result.status === 401 ? '웹훅 주소가 삭제됐거나 잘못됐어요.' : result.error || '알 수 없는 오류';
    throw new HttpError(502, `디스코드로 보내지 못했어요: ${reason}`);
  }
  res.json({ success: true });
}

//[본인 설명] 방 삭제. 
// DELETE /api/rooms/:roomId  방 삭제 (방장) - 멤버, 투표, 링크도 함께 삭제(CASCADE)
async function deleteRoom(req, res) {
  await findRoomOr404(req.params.roomId);
  await db.run('DELETE FROM rooms WHERE id = ?', [req.params.roomId]);
  realtime.toRoom(req.params.roomId, 'room:deleted', {});
  await realtime.disconnectRoom(req.params.roomId);
  res.json({ success: true });
}

//[본인 설명] 멤버 내보내기. 자신이나 방장은 내보낼 수 없다.
// DELETE /api/rooms/:roomId/members/:memberId  멤버 내보내기 (방장)
async function removeMember(req, res) {
  const memberId = v.int(req.params.memberId, '멤버 번호', { min: 1 });
  if (memberId === req.member.id) throw new HttpError(400, '자기 자신은 내보낼 수 없어요.');

  const target = await db.get('SELECT * FROM members WHERE id = ? AND room_id = ?', [memberId, req.params.roomId]);
  if (!target) throw new HttpError(404, '멤버를 찾을 수 없어요.');
  if (target.role === 'admin') throw new HttpError(400, '방장은 내보낼 수 없어요.');

  await db.run('DELETE FROM members WHERE id = ?', [memberId]);
  await realtime.disconnectMember(req.params.roomId, memberId); // 내보낸 사람의 실시간 연결도 끊기
  realtime.toRoom(req.params.roomId, 'room:updated', {});
  res.json({ success: true });
}

module.exports = {
  createRoom,
  getPublicRoom,
  joinRoom,
  getRoom,
  updateRoom,
  deleteRoom,
  removeMember,
  testDiscord,
  serializeMember,
};
