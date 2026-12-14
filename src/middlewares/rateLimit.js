/* [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함 */
const { HttpError } = require('../utils/httpError');

// 간단한 요청 횟수 제한 (서버 메모리에 저장).
// windowMs 동안 같은 key 로 max 번이 넘으면 429 에러.
// 서버가 하나뿐이라 메모리로 충분합니다. (서버를 여러 대로 늘리면 Redis 같은 공용 저장소가 필요)
/*
[본인 설명] 요청 횟수 제한 미들웨어를 만들어 돌려준다.
key(기본은 IP)별로 windowMs 동안 몇 번 요청했는지 Map에 센다. max를 넘으면 429(Too Many Requests).
Retry-After 헤더로 몇 초 뒤에 다시 하면 되는지 알려준다.
서버가 한 대라 메모리로 충분하다. 여러 대로 늘리면 Redis 같은 공용 저장소가 필요하다.
setInterval로 1분마다 지난 기록을 지워서 메모리가 계속 늘지 않게 한다. unref()는 이 타이머 때문에 프로세스가 안 꺼지는 일을 막는다.
*/
function rateLimit({ windowMs, max, key = (req) => req.ip, message }) {
  const hits = new Map();

  // 오래된 기록 정리 (1분마다). unref: 이 타이머 때문에 프로세스가 안 꺼지는 일 방지
  setInterval(() => {
    const now = Date.now();
    for (const [k, entry] of hits) {
      if (entry.resetAt <= now) hits.delete(k);
    }
  }, 60 * 1000).unref();

  return (req, res, next) => {
    const k = key(req);
    const now = Date.now();
    let entry = hits.get(k);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(k, entry);
    }
    entry.count += 1;
    if (entry.count > max) {
      res.set('Retry-After', String(Math.ceil((entry.resetAt - now) / 1000)));
      return next(new HttpError(429, message || '요청이 너무 많아요. 잠시 후 다시 시도해 주세요.'));
    }
    next();
  };
}

module.exports = rateLimit;
