// 상태 코드가 있는 에러. 컨트롤러에서 throw new HttpError(404, '방을 찾을 수 없어요.') 처럼 사용
class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// async 라우트 핸들러의 에러를 errorHandler로 넘겨주는 래퍼
const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

module.exports = { HttpError, asyncHandler };
