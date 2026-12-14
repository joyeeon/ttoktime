/* [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함 */
// [본인 설명]상태 코드가 있는 에러. 
class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// async 라우트 핸들러의 에러를 errorHandler로 넘겨주는 래퍼
const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

module.exports = { HttpError, asyncHandler };
