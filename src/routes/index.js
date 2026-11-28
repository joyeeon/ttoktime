const express = require('express');
const db = require('../db');
const { asyncHandler } = require('../utils/httpError');

const router = express.Router();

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
// router.use('/links', require('./link.routes'));   ← 10단계

module.exports = router;
