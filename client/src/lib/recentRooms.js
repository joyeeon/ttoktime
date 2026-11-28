// 최근 들어간 방 목록 (이 브라우저에만 저장). 홈 화면에서 다시 들어가기 편하게.
const KEY = 'ttoktime:recent';
const MAX = 8;

export function getRecentRooms() {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function saveRecentRoom({ id, name, type, nickname }) {
  try {
    const rest = getRecentRooms().filter((r) => r.id !== id);
    const next = [{ id, name, type, nickname, visitedAt: Date.now() }, ...rest].slice(0, MAX);
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* 저장 불가 환경은 무시 */
  }
}

export function removeRecentRoom(id) {
  try {
    localStorage.setItem(KEY, JSON.stringify(getRecentRooms().filter((r) => r.id !== id)));
  } catch {
    /* 무시 */
  }
}
