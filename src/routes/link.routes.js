/* [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함 */
const express = require('express');
const link = require('../controllers/link.controller');
const { authenticate } = require('../middlewares/auth');
const { asyncHandler } = require('../utils/httpError');

const router = express.Router();
const auth = asyncHandler(authenticate);

//[본인 설명] /api/links/:linkId 링크 삭제. 다른 방 링크인지는 컨트롤러(deleteLink)에서 확인한다.
// 방 멤버만 (다른 방 링크인지는 컨트롤러에서 확인)
router.delete('/:linkId', auth, asyncHandler(link.deleteLink));

module.exports = router;
