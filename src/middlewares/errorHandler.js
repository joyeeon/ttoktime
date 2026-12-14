/* [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함 */
const config = require('../config');

//[본인 설명] 어떤 라우터에도 걸리지 않은 /api 주소는 404로 응답한다.
// 없는 API 경로
function notFound(req, res) {
  res.status(404).json({ success: false, error: '요청한 API를 찾을 수 없어요.' });
}

/*
[본인 설명] 모든 에러가 마지막에 모이는 곳. Express는 인자가 4개(err, req, res, next)인 함수를 에러 처리기로 알아본다.
HttpError면 그 상태 코드를, 아니면 500을 쓴다.
500 에러는 서버 로그에 남기고, 배포 환경에서는 내부 정보가 새지 않게 메시지를 감춘다.
*/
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
