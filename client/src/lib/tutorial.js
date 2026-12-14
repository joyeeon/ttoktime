/* [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함 */
// 튜토리얼을 봤는지 기억 (브라우저마다). 내용이 크게 바뀌면 v2 로 올려서 다시 보여줌
const KEY = 'ttoktime:tutorial:v1';

//[본인 설명] 튜토리얼을 본 적 있는지 localStorage에 기록한다. openTutorial은 이벤트를 보내서 머리글의 '사용법' 버튼처럼 어디서든 튜토리얼을 열 수 있게 한다.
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
