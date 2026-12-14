/* [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함 */
const express = require('express');
const db = require('../db');
const { asyncHandler } = require('../utils/httpError');

//[본인 설명] 모든 API의 입구. /api 아래 주소를 방, 투표, 링크 라우터로 나눠 보낸다.
const router = express.Router();

//[본인 설명] 서버와 DB가 살아 있는지 확인하는 주소. 배포 후 상태 확인용.
// 서버 상태 확인 (배포 후 모니터링용)
router.get(
  '/health',
  asyncHandler(async (req, res) => {
    await db.get('SELECT 1');
    res.json({ success: true, status: 'ok', time: new Date().toISOString() });
  })
);

router.use('/rooms', require('./room.routes'));
router.use('/polls', require('./poll.routes'));
router.use('/links', require('./link.routes'));

module.exports = router;
