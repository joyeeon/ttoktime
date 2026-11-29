// 튜토리얼을 봤는지 기억 (브라우저마다). 내용이 크게 바뀌면 v2 로 올려서 다시 보여줌
const KEY = 'ttoktime:tutorial:v1';

export function hasSeenTutorial() {
  try {
    return localStorage.getItem(KEY) === 'done';
  } catch {
    return true; // 저장소를 못 쓰는 환경에서는 매번 뜨지 않게
  }
}

export function markTutorialSeen() {
  try {
    localStorage.setItem(KEY, 'done');
  } catch {
    /* 무시 */
  }
}

// 어디서든 튜토리얼 열기 (Layout 이 이 이벤트를 듣고 모달을 띄움)
export const OPEN_TUTORIAL_EVENT = 'ttoktime:open-tutorial';
export function openTutorial() {
  window.dispatchEvent(new Event(OPEN_TUTORIAL_EVENT));
}
