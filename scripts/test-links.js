/* [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함 */
//[본인 설명] npm run test:links. 링크 미리보기가 정상 페이지는 가져오고, 내부 주소(169.254.169.254 등)와 우회 표기는 막는지(SSRF 방어) 검사한다.
/* 링크 미리보기 + SSRF 방어 테스트 (서버를 켤 필요 없음)
 * 사용법: npm run test:links
 */
const http = require('http');
const { getPreview, parseMeta, detectService, isBlockedAddress, checkUrl } = require('../src/services/linkPreview');

let passed = 0;
let failed = 0;
const check = (name, ok, detail) => {
  if (ok) {
    passed += 1;
    console.log(`  ✅ ${name}`);
  } else {
    failed += 1;
    console.log(`  ❌ ${name}`);
    if (detail !== undefined) console.log('     →', JSON.stringify(detail));
  }
};
const throws = (fn) => {
  try {
    fn();
    return false;
  } catch {
    return true;
  }
};

async function main() {
  console.log('\n🔗 링크 미리보기 / SSRF 방어 테스트\n');

  console.log('[막아야 하는 주소]');
  const blocked = ['169.254.169.254', '127.0.0.1', '10.0.0.5', '172.16.3.4', '172.31.255.1', '192.168.0.1', '100.64.0.1', '0.0.0.0', '::1', 'fd00::1', 'fe80::1', '::ffff:169.254.169.254', '::ffff:127.0.0.1'];
  const notBlocked = ['8.8.8.8', '3.39.184.125', '172.32.0.1', '70.70.1.188'];
  check(`내부 IP ${blocked.length}종 차단 (EC2 메타데이터, localhost, 사설망, IPv6)`, blocked.every(isBlockedAddress), blocked.filter((ip) => !isBlockedAddress(ip)));
  check('공인 IP 는 허용', notBlocked.every((ip) => !isBlockedAddress(ip)), notBlocked.filter(isBlockedAddress));
  // 참고: 70.70.0.0/16 은 우리 VPC 대역이지만 원래는 공인 IP 대역이라 "사설망" 목록에는 없음.
  //       EC2 내부 IP 로 직접 들어오는 요청은 보안 그룹 / 3000번 포트 비공개로 막고 있음.

  console.log('\n[주소 형식]');
  check('javascript: 주소 거부', throws(() => checkUrl('javascript:alert(1)')));
  check('file:// 주소 거부', throws(() => checkUrl('file:///etc/passwd')));
  check('기본 포트 아닌 주소 거부 (:3000)', throws(() => checkUrl('http://example.com:3000/')));
  check('계정 정보 들어간 주소 거부', throws(() => checkUrl('https://user:pass@example.com/')));
  check('일반 https 주소 허용', !throws(() => checkUrl('https://www.notion.so/page')));
  check('IP 를 숫자로 바꾼 우회 주소도 거부 (2852039166 = 169.254.169.254)', throws(() => checkUrl('http://2852039166/latest/meta-data/')));
  check('16진수 우회 주소도 거부 (0xA9FEA9FE)', throws(() => checkUrl('http://0xA9FEA9FE/')));
  check('IPv6 localhost 거부 ([::1])', throws(() => checkUrl('http://[::1]/')));

  console.log('\n[실제 요청 차단]');
  // 우리 컴퓨터에 "비밀 정보"를 주는 서버를 띄우고, 미리보기 기능이 그걸 못 가져오는지 확인
  const secret = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end('<html><head><title>SECRET-CREDENTIALS</title><meta property="og:title" content="SECRET"></head></html>');
  });
  await new Promise((r) => secret.listen(80, '127.0.0.1', r).on('error', () => secret.listen(0, '127.0.0.1', r)));
  const port = secret.address().port;
  const target = port === 80 ? 'http://127.0.0.1/' : `http://127.0.0.1:${port}/`;
  let r = await getPreview(target);
  check('localhost 서버 내용을 가져오지 않음', r.ok === false && !JSON.stringify(r).includes('SECRET'), r);
  r = await getPreview('http://localhost/');
  check('localhost 도메인도 차단', r.ok === false && r.blocked === true, r);
  const t0 = Date.now();
  r = await getPreview('http://169.254.169.254/latest/meta-data/iam/security-credentials/');
  check('EC2 메타데이터 주소 차단 (연결 시도 전에)', r.blocked === true && Date.now() - t0 < 1000, { ...r, ms: Date.now() - t0 });
  secret.close();

  console.log('\n[미리보기 정보 꺼내기]');
  const meta = parseMeta(
    `<html><head>
      <title>제목 태그</title>
      <meta content="팀 회의록 &amp; 일정" property="og:title">
      <meta name="description" content="설명 &quot;따옴표&quot; 포함">
      <meta property='og:image' content='/img/thumb.png'>
      <meta property="og:site_name" content="Notion">
    </head></html>`,
    'https://abc.notion.site/Page-123'
  );
  check('og:title (속성 순서 바뀌어도, &amp; 변환)', meta.title === '팀 회의록 & 일정', meta);
  check('description (&quot; 변환)', meta.description === '설명 "따옴표" 포함', meta);
  check('상대 경로 이미지를 절대 주소로', meta.imageUrl === 'https://abc.notion.site/img/thumb.png', meta);
  check('og 가 없으면 <title> 사용', parseMeta('<title>그냥 제목</title>', 'https://x.com').title === '그냥 제목');
  check('javascript: 이미지 주소는 버림', parseMeta('<meta property="og:image" content="javascript:alert(1)">', 'https://x.com').imageUrl === null);

  console.log('\n[서비스 구분]');
  const cases = {
    'https://www.notion.so/abc': 'notion',
    'https://team.notion.site/p': 'notion',
    'https://github.com/joyeeon/ttoktime': 'github',
    'https://www.figma.com/file/x': 'figma',
    'https://docs.google.com/document/d/x': 'gdrive',
    'https://discord.gg/abc': 'discord',
    'https://example.com': 'etc',
    'https://notnotion.so.evil.com': 'etc',
  };
  const wrong = Object.entries(cases).filter(([u, s]) => detectService(u) !== s);
  check('노션/깃허브/피그마/드라이브/디스코드 구분 (가짜 도메인은 etc)', wrong.length === 0, wrong);

  console.log(`\n결과: ✅ ${passed}개 통과 / ❌ ${failed}개 실패\n`);
}

main()
  .catch((err) => {
    console.error('테스트 오류', err);
    failed += 1;
  })
  .finally(() => process.exit(failed > 0 ? 1 : 0));
