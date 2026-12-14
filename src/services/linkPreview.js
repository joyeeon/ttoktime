/* [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함 */
// 링크 미리보기 (제목, 설명, 썸네일)
//
// ⚠️ 보안: SSRF 방어
// 서버가 사용자가 준 주소로 직접 요청을 보내기 때문에, 그대로 두면 공격자가
//   http://169.254.169.254/latest/meta-data/   ← EC2 메타데이터 (AWS 자격 증명이 나올 수 있음)
//   http://127.0.0.1:3000/ , http://70.70.1.x/  ← 서버 자신 / VPC 내부
// 같은 "밖에서는 못 들어가는 주소"를 우리 서버를 통해 들여다볼 수 있어요(SSRF).
// 그래서
//   1) http/https + 기본 포트(80/443)만 허용
//   2) 주소가 IP 면 바로 검사, 도메인이면 IP로 바꾼 뒤(DNS) 사설/내부 IP면 차단.
//      실제 연결도 "검사한 그 IP"로만 함 (검사할 때와 연결할 때 DNS 답이 바뀌는 DNS rebinding 공격 방지)
//   3) 리다이렉트도 따라갈 때마다 같은 검사 (최대 3번)
//   4) 5초 타임아웃, 응답은 HTML 만, 최대 512KB 까지만 읽음

/*
[본인 설명] SSRF란 밖에서 못 들어가는 내부 주소를 서버를 통해 들여다보는 공격이다. 
이 파일의 대부분은 SSRF 방어를 위한 코드다.
ipv4ToInt: IPv4 주소를 정수로 바꾼다.
V4_BLOCKED: 차단할 IPv4 주소 범위. 사설망, localhost, 멀티캐스트 등
isBlockedAddress: IP가 차단할 주소인지 확인한다. IP형식이 아니면 차단하고, IPv4와 IPv6을 모두 검사한다.
safeLookup: DNS rebinding 공격을 방어한다. 
checkUrl : 주소 자체를 검사한다.
*/
const http = require('http');
const https = require('https');
const dns = require('dns');
const net = require('net');

const TIMEOUT_MS = 5000;
const MAX_BYTES = 512 * 1024;
const MAX_REDIRECTS = 3;

class BlockedError extends Error {}

// ── 1. 막아야 하는 IP 인지 ──────────────────

function ipv4ToInt(ip) {
  return ip.split('.').reduce((acc, n) => (acc << 8) + Number(n), 0) >>> 0;
}
const V4_BLOCKED = [
  ['0.0.0.0', 8], // "이 네트워크"
  ['10.0.0.0', 8], // 사설망
  ['100.64.0.0', 10], // 통신사 공유 주소
  ['127.0.0.0', 8], // 자기 자신 (localhost)
  ['169.254.0.0', 16], // 링크 로컬 ← EC2 메타데이터 169.254.169.254
  ['172.16.0.0', 12], // 사설망
  ['192.0.0.0', 24],
  ['192.168.0.0', 16], // 사설망
  ['198.18.0.0', 15], // 벤치마크용
  ['224.0.0.0', 4], // 멀티캐스트
  ['240.0.0.0', 4], // 예약 + 브로드캐스트
].map(([base, bits]) => [ipv4ToInt(base), bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0]);

function isBlockedAddress(ip) {
  if (net.isIPv4(ip)) {
    const n = ipv4ToInt(ip);
    return V4_BLOCKED.some(([base, mask]) => (n & mask) >>> 0 === base);
  }
  if (net.isIPv6(ip)) {
    const v6 = ip.toLowerCase();
    const mapped = v6.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/); // IPv4 를 IPv6 로 감싼 형태
    if (mapped) return isBlockedAddress(mapped[1]);
    return (
      v6 === '::' ||
      v6 === '::1' || // localhost
      v6.startsWith('fc') || v6.startsWith('fd') || // 사설 (fc00::/7)
      /^fe[89ab]/.test(v6) || // 링크 로컬 (fe80::/10)
      v6.startsWith('ff') // 멀티캐스트
    );
  }
  return true; // IP 형식이 아니면 차단
}

// http.request 가 연결할 IP 를 정할 때 이 함수를 씀 → 검사를 통과한 IP 로만 연결
function safeLookup(hostname, options, callback) {
  dns.lookup(hostname, { all: true }, (err, addresses) => {
    if (err) return callback(err);
    const list = Array.isArray(addresses) ? addresses : [{ address: addresses, family: 4 }];
    if (list.length === 0 || list.some((a) => isBlockedAddress(a.address))) {
      return callback(new BlockedError(`내부 주소라 미리보기를 가져오지 않아요 (${hostname})`));
    }
    if (options && options.all) return callback(null, list);
    return callback(null, list[0].address, list[0].family);
  });
}

function checkUrl(raw) {
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new BlockedError('올바른 주소가 아니에요');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new BlockedError('http(s) 주소만 가능해요');
  if (url.port && url.port !== '80' && url.port !== '443') throw new BlockedError('기본 포트(80/443)만 가능해요');
  if (url.username || url.password) throw new BlockedError('계정 정보가 들어간 주소는 안 돼요');

  // ⚠️ 주소가 IP 자체면(http://169.254.169.254/) Node 는 DNS 조회(safeLookup)를 건너뛰고 바로 연결해요.
  //    그래서 IP 주소는 여기서 직접 검사해야 해요. (테스트로 찾은 구멍)
  //    URL 파서가 http://2852039166/ , http://0xA9FEA9FE/ 같은 변형도 169.254.169.254 로 바꿔줘서 같이 막힘
  const host = url.hostname.replace(/^\[|\]$/g, ''); // IPv6 는 [::1] 처럼 괄호가 붙어 있음
  if (net.isIP(host) && isBlockedAddress(host)) {
    throw new BlockedError(`내부 주소라 미리보기를 가져오지 않아요 (${host})`);
  }
  return url;
}

// ── 2. HTML 가져오기 ─────────────────────

//[본인 설명] 페이지를 가져온다. 실패하면 에러를 던진다. 리다이렉트는 최대 3번까지 따라간다.
function fetchHtml(rawUrl, redirectsLeft = MAX_REDIRECTS) {
  return new Promise((resolve, reject) => {
    let url;
    try {
      url = checkUrl(rawUrl);
    } catch (err) {
      return reject(err);
    }
    const lib = url.protocol === 'https:' ? https : http;
    const req = lib.get(
      url,
      {
        lookup: safeLookup,
        timeout: TIMEOUT_MS,
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; TtokTimeBot/1.0; +link-preview)',
          Accept: 'text/html,application/xhtml+xml',
          'Accept-Language': 'ko,en;q=0.8',
        },
      },
      (res) => {
        // 리다이렉트: 새 주소로 다시 (검사도 다시)
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          if (redirectsLeft <= 0) return reject(new Error('리다이렉트가 너무 많아요'));
          return resolve(fetchHtml(new URL(res.headers.location, url).toString(), redirectsLeft - 1));
        }
        if (res.statusCode !== 200) {
          res.resume();
          return reject(new Error(`응답 코드 ${res.statusCode}`));
        }
        if (!/text\/html|application\/xhtml/i.test(res.headers['content-type'] || '')) {
          res.resume();
          return reject(new Error('HTML 페이지가 아니에요'));
        }
        let size = 0;
        const chunks = [];
        res.on('data', (chunk) => {
          size += chunk.length;
          chunks.push(chunk);
          if (size > MAX_BYTES) res.destroy(); // 앞부분(<head>)만 있으면 충분
        });
        res.on('close', () => resolve({ html: Buffer.concat(chunks).toString('utf8'), finalUrl: url.toString() }));
        res.on('error', reject);
      }
    );
    req.on('timeout', () => req.destroy(new Error('시간 초과')));
    req.on('error', reject);
  });
}

// ── 3. <meta> 에서 정보 꺼내기 ─────────────────

function decodeEntities(s) {
  return s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function parseMeta(html, baseUrl) {
  const head = html.slice(0, MAX_BYTES);
  const meta = {};
  for (const tag of head.match(/<meta\b[^>]*>/gi) || []) {
    const attr = (name) => tag.match(new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, 'i'));
    const key = attr('property') || attr('name');
    const content = attr('content');
    if (!key || !content) continue;
    const k = (key[2] ?? key[3]).toLowerCase();
    if (!(k in meta)) meta[k] = decodeEntities(content[2] ?? content[3]).trim();
  }
  const titleTag = head.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1];
  const clip = (s, n) => (s && s.length > n ? `${s.slice(0, n - 1)}…` : s) || null;

  let image = meta['og:image'] || meta['twitter:image'] || null;
  if (image) {
    try {
      const abs = new URL(image, baseUrl);
      image = abs.protocol === 'https:' || abs.protocol === 'http:' ? abs.toString() : null;
    } catch {
      image = null;
    }
  }

  return {
    title: clip(meta['og:title'] || meta['twitter:title'] || (titleTag && decodeEntities(titleTag).trim()), 120),
    description: clip(meta['og:description'] || meta['twitter:description'] || meta.description, 200),
    imageUrl: clip(image, 1000),
    siteName: clip(meta['og:site_name'], 60),
  };
}

// ── 4. 서비스 종류 (아이콘 표시용) ──────────────

function detectService(rawUrl) {
  const host = new URL(rawUrl).hostname.replace(/^www\./, '');
  if (host === 'notion.so' || host.endsWith('.notion.so') || host.endsWith('.notion.site')) return 'notion';
  if (host === 'github.com' || host.endsWith('.github.com') || host.endsWith('.github.io')) return 'github';
  if (host === 'figma.com' || host.endsWith('.figma.com')) return 'figma';
  if (host === 'drive.google.com' || host === 'docs.google.com') return 'gdrive';
  if (host === 'discord.com' || host === 'discord.gg' || host.endsWith('.discord.com')) return 'discord';
  return 'etc';
}

// 미리보기 가져오기. 실패해도 에러를 던지지 않음 (링크는 저장되고, 제목만 주소로 표시)
async function getPreview(rawUrl) {
  try {
    const { html, finalUrl } = await fetchHtml(rawUrl);
    return { ok: true, ...parseMeta(html, finalUrl) };
  } catch (err) {
    return { ok: false, blocked: err instanceof BlockedError, reason: err.message };
  }
}

module.exports = { getPreview, parseMeta, detectService, isBlockedAddress, checkUrl, fetchHtml, BlockedError };
