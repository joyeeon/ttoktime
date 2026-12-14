/* [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함 */
//[본인 설명] 요청을 보낸 사람이 방의 멤버인지, 혹은 방장인지 확인한다. 
const jwt = require('jsonwebtoken');
const db = require('../db');
const config = require('../config');
const { HttpError } = require('../utils/httpError');

/*[본인 설명] 방에 입장하거나 방을 만들 때 부른다. 
토큰 안에는 멤버 번호(sub)와 방 ID(rid) 두 가지만 넣는다. 
토큰은 한 번 주면 회수할 수 없는데, 역할을 넣어 두면 내보낸 멤버나
권한이 바뀐 사람도 예전 토큰으로 계속 통과하게 된다. 
따라서 역할은 요청마다 DB에서 새로 읽는다. */
// 방 토큰 만들기. 토큰 안에는 멤버 번호(sub)와 방 ID(rid)만 넣습니다.
// 역할(admin/member)은 넣지 않고 요청마다 DB에서 읽습니다 → 권한이 바뀌거나 내보내지면 바로 반영
function signRoomToken(member) {
  return jwt.sign({ rid: member.room_id }, config.jwtSecret, {
    subject: String(member.id),
    expiresIn: config.jwtExpiresIn,
  });
}

/*
[본인 설명] 방 멤버인지 확인. 
요청을 토큰에서 꺼내서 확인한다. 
서명과 만료를 확인하고, DB에서 멤버 정보를 읽어 req.member에 넣는다.
요청한 방(주소의 roomId, 또는 투표가 속한 방)과 토큰의 방이 같은지 확인한다.

*/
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

/*
// [본인 설명]방장(admin)만 통과
//401 Unauthorized: 누구인지 모름
//403 Forbidden: 누구인지는 알지만 권한이 없음
*/
function requireAdmin(req, res, next) {
  if (req.member?.role !== 'admin') {
    return next(new HttpError(403, '방장만 할 수 있어요.'));
  }
  next();
}

module.exports = { signRoomToken, authenticate, requireAdmin };
