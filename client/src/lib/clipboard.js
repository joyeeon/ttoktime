/* [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함 */
// 클립보드 복사.
// navigator.clipboard 는 HTTPS(또는 localhost)에서만 동작해서,
// 배포 초기에 http://IP 로 접속하면 실패합니다. 그때는 옛날 방식(execCommand)으로 복사합니다.
//[본인 설명] navigator.clipboard는 HTTPS(또는 localhost)에서만 된다. 배포 서버가 http://IP라서 실패하면 옛날 방식(execCommand)으로 복사한다.
export async function copyText(text) {
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      /* 아래 방식으로 재시도 */
    }
  }
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  document.body.removeChild(textarea);
  return ok;
}
