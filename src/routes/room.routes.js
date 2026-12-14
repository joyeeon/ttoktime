/* [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함 */
const express = require('express');
const room = require('../controllers/room.controller');
const poll = require('../controllers/poll.controller');
const link = require('../controllers/link.controller');
const calendar = require('../controllers/calendar.controller');
const { authenticate, requireAdmin } = require('../middlewares/auth');
const rateLimit = require('../middlewares/rateLimit');
const { asyncHandler } = require('../utils/httpError');

/*
[본인 설명] /api/rooms 아래 주소와 처리 함수를 연결한다.
주소마다 앞에 붙은 미들웨어 순서대로 실행된다. 예) auth -> requireAdmin -> 컨트롤러
asyncHandler는 async 함수에서 난 에러를 에러 처리기로 넘겨준다.
*/
const router = express.Router();
const auth = asyncHandler(authenticate);

//[본인 설명] rateLimit: 정해진 시간 안에 요청 횟수를 제한한다. 방 만들기 남용과 비밀번호 무작위 대입을 막는다.
// 방 만들기 남용 방지: IP 하나당 10분에 20개
const createLimiter = rateLimit({ windowMs: 10 * 60 * 1000, max: 20, message: '방을 너무 많이 만들었어요. 잠시 후 다시 시도해 주세요.' });
// 비밀번호 마구 넣어보기 방지: IP + 방 하나당 10분에 30번
const joinLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 30,
  key: (req) => `${req.ip}:${req.params.roomId}`,
  message: '입장 시도가 너무 많아요. 10분 뒤에 다시 시도해 주세요.',
});

//[본인 설명] 아직 입장 전이라 토큰이 없는 요청들. 캘린더 구독은 토큰 대신 주소의 비밀키로 확인한다.
// 토큰 없이
router.post('/', createLimiter, asyncHandler(room.createRoom));
router.get('/:roomId/public', asyncHandler(room.getPublicRoom));
router.post('/:roomId/join', joinLimiter, asyncHandler(room.joinRoom));
// 캘린더 앱이 읽어 가는 구독 주소 (토큰 대신 주소 안의 비밀키로 확인)
router.get('/:roomId/calendar.ics', asyncHandler(calendar.getCalendarFeed));

//[본인 설명] auth를 통과해야 한다. (방 멤버인지 확인)
// 방 멤버만
router.get('/:roomId', auth, asyncHandler(room.getRoom));
router.get('/:roomId/polls', auth, asyncHandler(poll.listPolls));
router.post('/:roomId/polls', auth, asyncHandler(poll.createPoll));
router.get('/:roomId/links', auth, asyncHandler(link.listLinks));
// 링크 추가는 서버가 외부로 요청을 보내므로 남용 방지: 멤버 한 명당 10분에 30개
router.post(
  '/:roomId/links',
  auth,
  rateLimit({ windowMs: 10 * 60 * 1000, max: 30, key: (req) => `link:${req.member.id}`, message: '링크를 너무 많이 추가했어요. 잠시 후 다시 시도해 주세요.' }),
  asyncHandler(link.createLink)
);

//[본인 설명] auth 다음에 requireAdmin까지 통과해야 한다. (방장인지 확인)
// 방장만
router.patch('/:roomId', auth, requireAdmin, asyncHandler(room.updateRoom));
router.delete('/:roomId', auth, requireAdmin, asyncHandler(room.deleteRoom));
router.delete('/:roomId/members/:memberId', auth, requireAdmin, asyncHandler(room.removeMember));
router.post('/:roomId/discord/test', auth, requireAdmin, asyncHandler(room.testDiscord));
router.post('/:roomId/calendar/reset', auth, requireAdmin, asyncHandler(calendar.resetCalendarKey));

module.exports = router;
