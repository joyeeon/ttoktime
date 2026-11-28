const jwt = require('jsonwebtoken');
const db = require('../db');
const config = require('../config');
const { HttpError } = require('../utils/httpError');

// 방 토큰 만들기. 토큰 안에는 멤버 번호(sub)와 방 ID(rid)만 넣습니다.
// 역할(admin/member)은 넣지 않고 요청마다 DB에서 읽습니다 → 권한이 바뀌거나 내보내지면 바로 반영
function signRoomToken(member) {
  return jwt.sign({ rid: member.room_id }, config.jwtSecret, {
    subject: String(member.id),
    expiresIn: config.jwtExpiresIn,
  });
}

// 방 멤버인지 확인. 성공하면 req.member 에 멤버 정보를 넣어줍니다.
async function authenticate(req, res, next) {
  const [scheme, token] = (req.get('authorization') || '').split(' ');
  if (scheme !== 'Bearer' || !token) {
    throw new HttpError(401, '방에 먼저 입장해 주세요.');
  }

  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret);
  } catch {
    throw new HttpError(401, '입장 정보가 만료됐어요. 다시 입장해 주세요.');
  }

  const member = await db.get('SELECT * FROM members WHERE id = ?', [Number(payload.sub)]);
  if (!member || member.room_id !== payload.rid) {
    throw new HttpError(401, '방에서 나가졌거나 없는 멤버예요. 다시 입장해 주세요.');
  }

  // 요청한 방(주소의 roomId, 또는 투표가 속한 방)과 토큰의 방이 같은지
  const targetRoomId = req.params.roomId ?? req.poll?.room_id;
  if (targetRoomId && targetRoomId !== member.room_id) {
    throw new HttpError(403, '이 방에 접근할 권한이 없어요.');
  }

  req.member = member;
  next();
}

// 방장(admin)만 통과
function requireAdmin(req, res, next) {
  if (req.member?.role !== 'admin') {
    return next(new HttpError(403, '방장만 할 수 있어요.'));
  }
  next();
}

module.exports = { signRoomToken, authenticate, requireAdmin };
