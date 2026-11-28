// 클립보드 복사.
// navigator.clipboard 는 HTTPS(또는 localhost)에서만 동작해서,
// 배포 초기에 http://IP 로 접속하면 실패합니다. 그때는 옛날 방식(execCommand)으로 복사합니다.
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
