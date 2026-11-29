const express = require('express');
const link = require('../controllers/link.controller');
const { authenticate } = require('../middlewares/auth');
const { asyncHandler } = require('../utils/httpError');

const router = express.Router();
const auth = asyncHandler(authenticate);

// 방 멤버만 (다른 방 링크인지는 컨트롤러에서 확인)
router.delete('/:linkId', auth, asyncHandler(link.deleteLink));

module.exports = router;
