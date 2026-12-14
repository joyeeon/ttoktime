/* [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함 */
// 확정된 일정을 iCalendar(.ics) 형식으로 만들기 (RFC 5545)
// 구글/애플/아웃룩 캘린더가 이 주소를 "구독"해서 주기적으로 다시 읽어 감
//
// - 시간 투표: 한국 시각 → UTC(Z) 로 바꿔서 시작/끝 시각
// - 날짜만 투표(00:00~24:00): 종일 일정 (VALUE=DATE, 끝 날짜는 다음 날)
// - 한 줄은 75바이트까지만 → 넘으면 줄바꿈 + 공백으로 이어 쓰기 (한글은 3바이트라 자주 넘음)

/*
[본인 설명] 확정된 일정을 캘린더 파일(.ics) 형식으로 만든다.
iCalendar는 구글, 애플, 아웃룩 캘린더가 공통으로 읽는 표준 일정 형식이다. (RFC 5545)
BEGIN:VEVENT ~ END:VEVENT 가 일정 하나다.
*/
const { shiftKST } = require('../utils/time');

// 텍스트 안의 특수문자 처리: \ ; , 줄바꿈
//[본인 설명] \, ;, 쉼표, 줄바꿈은 이 형식에서 특별한 뜻이 있어서 앞에 \ 를 붙인다. 제목에 쉼표가 있어도 깨지지 않게 한다.
function escapeText(text) {
  return String(text).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

// 75바이트 넘는 줄 접기 (UTF-8 글자 중간에서 자르지 않게 한 글자씩 셈)
/*
[본인 설명] 이 형식은 한 줄이 75바이트를 넘으면 안 된다. 넘으면 줄바꿈 + 공백으로 이어 쓴다.
한글은 한 글자에 3바이트라 금방 넘는다. 그래서 한 글자씩 바이트를 세면서 글자 중간에서 잘리지 않게 한다.
*/
function fold(line) {
  const parts = [];
  let current = '';
  let bytes = 0;
  for (const ch of line) {
    const size = Buffer.byteLength(ch);
    const limit = parts.length === 0 ? 75 : 74; // 이어지는 줄은 앞에 공백 1바이트
    if (bytes + size > limit) {
      parts.push(current);
      current = '';
      bytes = 0;
    }
    current += ch;
    bytes += size;
  }
  parts.push(current);
  return parts.join('\r\n ');
}

// 한국 시각 '2026-12-05T19:00' → UTC '20261205T100000Z'
//[본인 설명] 한국 시각에서 9시간을 빼서 UTC 시각으로 바꾼다. 끝의 Z가 UTC 표시라서 어느 나라 캘린더에서 열어도 맞는 시각에 뜬다.
function toUtcStamp(kst) {
  const utc = shiftKST(kst, -9 * 60); // 24:00 도 다음 날 00:00 으로 처리됨
  return `${utc.replace(/[-:]/g, '')}00Z`;
}

//[본인 설명] '2026-12-05' -> '20261205' (종일 일정 날짜 형식)
const toDateStamp = (ymd) => ymd.replace(/-/g, '');

//[본인 설명] 00:00~24:00 이면 날짜만 투표라서 종일 일정으로 넣는다. 종일 일정의 끝 날짜는 표준 규칙상 다음 날이다.
function isAllDay(start, end) {
  return start.endsWith('T00:00') && end.endsWith('T24:00') && start.slice(0, 10) === end.slice(0, 10);
}

/**
 * @param room   { id, name }
 * @param polls  확정된 투표 행들 (id, title, confirmed_start, confirmed_end)
 * @param baseUrl 사이트 주소 (일정 링크용)
 * @param host   UID 에 붙일 이름
 */
/*
[본인 설명] 캘린더 머리 정보(이름, 1시간마다 다시 읽기 요청)를 넣고, 확정 일정마다 VEVENT를 이어 붙인다.
UID는 일정마다 고유한 ID라서 캘린더 앱이 다시 읽어도 같은 일정으로 알아보고 중복으로 만들지 않는다.
마지막에 모든 줄을 fold 하고 \r\n(CRLF)으로 잇는다. 표준이 CRLF 줄바꿈을 요구한다.
*/
function buildCalendar({ room, polls, baseUrl, host }) {
  const now = `${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`;
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//TtokTime//KO',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeText(`똑타임 · ${room.name}`)}`,
    'X-WR-TIMEZONE:Asia/Seoul',
    'REFRESH-INTERVAL;VALUE=DURATION:PT1H', // 캘린더 앱에 "1시간마다 다시 읽어 달라"는 요청 (지키는지는 앱마다 다름)
    'X-PUBLISHED-TTL:PT1H',
  ];

  for (const p of polls) {
    const link = `${baseUrl}/r/${room.id}/p/${p.id}`;
    lines.push('BEGIN:VEVENT', `UID:ttoktime-poll-${p.id}@${host}`, `DTSTAMP:${now}`);
    if (isAllDay(p.confirmed_start, p.confirmed_end)) {
      const day = p.confirmed_start.slice(0, 10);
      lines.push(`DTSTART;VALUE=DATE:${toDateStamp(day)}`, `DTEND;VALUE=DATE:${toDateStamp(shiftKST(`${day}T24:00`, 0).slice(0, 10))}`);
    } else {
      lines.push(`DTSTART:${toUtcStamp(p.confirmed_start)}`, `DTEND:${toUtcStamp(p.confirmed_end)}`);
    }
    lines.push(
      `SUMMARY:${escapeText(p.title)}`,
      `DESCRIPTION:${escapeText(`${room.name} · 똑타임에서 확정된 일정\n${link}`)}`,
      `URL:${link}`,
      'END:VEVENT'
    );
  }
  lines.push('END:VCALENDAR');
  return `${lines.map(fold).join('\r\n')}\r\n`;
}

module.exports = { buildCalendar, escapeText, fold, toUtcStamp };
