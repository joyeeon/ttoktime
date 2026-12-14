/* [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함 */
// 백엔드 API 호출 도우미
// 방 토큰은 방마다 따로 저장합니다 (localStorage: ttoktime:token:<roomId>)

//[본인 설명] 화면에서 서버 API를 부르는 도우미. 방 토큰은 방마다 따로 localStorage에 저장한다.
const TOKEN_PREFIX = 'ttoktime:token:';

//[본인 설명] 토큰 읽기/저장/지우기. 시크릿 모드처럼 저장이 안 되는 환경에서도 에러가 나지 않게 try/catch로 감쌌다.
export const roomToken = {
  get(roomId) {
    try {
      return localStorage.getItem(TOKEN_PREFIX + roomId);
    } catch {
      return null;
    }
  },
  set(roomId, token) {
    try {
      localStorage.setItem(TOKEN_PREFIX + roomId, token);
    } catch {
      /* 저장 불가 환경(시크릿 모드 등)은 무시 */
    }
  },
  remove(roomId) {
    try {
      localStorage.removeItem(TOKEN_PREFIX + roomId);
    } catch {
      /* 무시 */
    }
  },
};

//[본인 설명] 서버가 보낸 상태 코드(401, 403 등)를 같이 들고 다니는 에러. 화면에서 401이면 입장 화면으로 보내는 식으로 쓴다.
export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/*
[본인 설명] 모든 API 요청이 지나가는 함수.
body가 있으면 JSON으로 보내고, roomId가 있으면 그 방의 토큰을 Authorization: Bearer 헤더에 넣는다.
응답이 실패면 서버가 보낸 에러 메시지로 ApiError를 던진다.
주소가 /api로 시작해서 개발 중에는 Vite가 백엔드로 넘겨주고, 배포에서는 같은 서버가 받는다.
*/
async function request(method, path, { body, roomId } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const token = roomId ? roomToken.get(roomId) : null;
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`/api${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.success === false) {
    throw new ApiError(res.status, data.error || '요청을 처리하지 못했어요.');
  }
  return data;
}

export const api = {
  get: (path, opts) => request('GET', path, opts),
  post: (path, body, opts) => request('POST', path, { ...opts, body }),
  put: (path, body, opts) => request('PUT', path, { ...opts, body }),
  patch: (path, body, opts) => request('PATCH', path, { ...opts, body }),
  delete: (path, opts) => request('DELETE', path, opts),
};
