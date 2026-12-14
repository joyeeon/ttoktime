/* [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함 */
// 노션 주소 다루기
//
// 노션은 게시된 페이지 주소(https://xxx.notion.site/회의록-1a75d8...)를 그대로 iframe 에 넣으면
// "연결을 거부했습니다" 로 막아요. 임베드용 주소 https://xxx.notion.site/ebd/<페이지ID> 만 허용해요.
// (노션: 공유 → 게시 → "이 페이지 임베드" 에서 주는 코드의 주소)
// 그래서 사용자가 어떤 형태로 넣어도 임베드 주소로 바꿔서 씁니다.

// 붙여넣은 값에서 주소만 꺼내기: <iframe src="..."> 코드를 통째로 붙여넣어도 됨
/*
[본인 설명] 노션 페이지 주소를 그대로 iframe에 넣으면 노션이 '연결을 거부했습니다'로 막는다.
임베드용 주소(/ebd/<페이지ID>)만 허용하기 때문에, 어떤 형태로 넣어도 임베드 주소로 바꿔서 쓴다.
*/
//[본인 설명] <iframe> 코드를 통째로 붙여넣어도 src 주소만 꺼낸다.
export function extractNotionUrl(input) {
  const text = (input || '').trim();
  const src = text.match(/<iframe[^>]*\ssrc\s*=\s*["']([^"']+)["']/i);
  return src ? src[1] : text;
}

// 페이지 ID: 32자리 16진수 (하이픈이 있는 UUID 형태도 있음)
//[본인 설명] 주소 끝에서 32자리 페이지 ID를 찾는다. 하이픈이 있는 UUID 형태면 하이픈을 뺀다.
function findPageId(pathname) {
  const plain = pathname.match(/([0-9a-f]{32})(?:\/)?$/i);
  if (plain) return plain[1].toLowerCase();
  const uuid = pathname.match(/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:\/)?$/i);
  return uuid ? uuid[1].replace(/-/g, '').toLowerCase() : null;
}

/**
 * 저장된 노션 주소 → 화면에 띄울 정보
 * - canEmbed: iframe 으로 띄울 수 있는지 (웹에 게시된 *.notion.site 이고 페이지 ID 를 찾았을 때)
 * - embedUrl: iframe 에 넣을 주소 (/ebd/<ID>)
 * - reason: 못 띄우는 이유 ('not-published' | 'no-page-id' | 'invalid')
 */
//[본인 설명] 웹에 게시된 notion.site 주소인지 확인하고, 띄울 수 있으면 /ebd/ 임베드 주소를 만든다. 못 띄우면 이유를 돌려준다.
export function notionEmbedInfo(url) {
  let u;
  try {
    u = new URL(url);
  } catch {
    return { canEmbed: false, reason: 'invalid', host: '' };
  }
  const host = u.hostname;
  if (u.protocol !== 'https:' || !host.endsWith('.notion.site')) {
    return { canEmbed: false, reason: 'not-published', host }; // notion.so = 로그인해야 보이는 페이지
  }
  if (u.pathname.startsWith('/ebd/')) {
    return { canEmbed: true, embedUrl: `https://${host}${u.pathname}`, host };
  }
  const id = findPageId(u.pathname);
  if (!id) return { canEmbed: false, reason: 'no-page-id', host };
  return { canEmbed: true, embedUrl: `https://${host}/ebd/${id}`, host };
}
