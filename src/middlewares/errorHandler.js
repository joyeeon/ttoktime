const config = require('../config');

// 없는 API 경로
function notFound(req, res) {
  res.status(404).json({ success: false, error: '요청한 API를 찾을 수 없어요.' });
}

// 전역 에러 처리
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  const status = err.status || 500;
  if (status >= 500) {
    console.error('⚠️ 서버 에러:', err);
  }
  res.status(status).json({
    success: false,
    error: status >= 500 && config.isProduction ? '서버 내부 오류가 발생했어요.' : err.message,
  });
}

module.exports = { notFound, errorHandler };
