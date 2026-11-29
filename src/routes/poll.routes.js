const express = require('express');
const poll = require('../controllers/poll.controller');
const { authenticate, requireAdmin } = require('../middlewares/auth');
const { asyncHandler } = require('../utils/httpError');

const router = express.Router();
const auth = asyncHandler(authenticate);

// 주소에 :pollId 가 있으면 투표를 먼저 읽어서 req.poll 에 넣어둠
// → authenticate 가 req.poll.room_id 로 "이 투표가 내 방 것인지" 확인할 수 있음
router.param('pollId', (req, res, next, pollId) => {
  poll.loadPoll(req, pollId).then(() => next(), next);
});

// 방 멤버만
router.get('/:pollId', auth, asyncHandler(poll.getPoll));
router.get('/:pollId/recommendations', auth, asyncHandler(poll.getRecommendations));
router.put('/:pollId/availability', auth, asyncHandler(poll.saveAvailability));

// 방장만
router.post('/:pollId/confirm', auth, requireAdmin, asyncHandler(poll.confirmPoll));
router.post('/:pollId/reopen', auth, requireAdmin, asyncHandler(poll.reopenPoll));
router.post('/:pollId/close', auth, requireAdmin, asyncHandler(poll.closePoll));
router.delete('/:pollId', auth, requireAdmin, asyncHandler(poll.deletePoll));

module.exports = router;
