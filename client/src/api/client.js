// 백엔드 API 호출 도우미
// 방 토큰은 방마다 따로 저장합니다 (localStorage: ttoktime:token:<roomId>)

const TOKEN_PREFIX = 'ttoktime:token:';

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

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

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
