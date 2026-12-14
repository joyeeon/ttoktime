/* [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함 */
// 최근 들어간 방 목록 (이 브라우저에만 저장). 홈 화면에서 다시 들어가기 편하게.
const KEY = 'ttoktime:recent';
const MAX = 8;

//[본인 설명] 최근 들어간 방을 localStorage에 최대 8개 저장/읽기/지우기. 같은 방이면 맨 앞으로 옮긴다.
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
