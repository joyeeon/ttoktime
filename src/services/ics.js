// 확정된 일정을 iCalendar(.ics) 형식으로 만들기 (RFC 5545)
// 구글/애플/아웃룩 캘린더가 이 주소를 "구독"해서 주기적으로 다시 읽어 감
//
// - 시간 투표: 한국 시각 → UTC(Z) 로 바꿔서 시작/끝 시각
// - 날짜만 투표(00:00~24:00): 종일 일정 (VALUE=DATE, 끝 날짜는 다음 날)
// - 한 줄은 75바이트까지만 → 넘으면 줄바꿈 + 공백으로 이어 쓰기 (한글은 3바이트라 자주 넘음)

const { shiftKST } = require('../utils/time');

// 텍스트 안의 특수문자 처리: \ ; , 줄바꿈
function escapeText(text) {
  return String(text).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

// 75바이트 넘는 줄 접기 (UTF-8 글자 중간에서 자르지 않게 한 글자씩 셈)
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
function toUtcStamp(kst) {
  const utc = shiftKST(kst, -9 * 60); // 24:00 도 다음 날 00:00 으로 처리됨
  return `${utc.replace(/[-:]/g, '')}00Z`;
}

const toDateStamp = (ymd) => ymd.replace(/-/g, '');

function isAllDay(start, end) {
  return start.endsWith('T00:00') && end.endsWith('T24:00') && start.slice(0, 10) === end.slice(0, 10);
}

/**
 * @param room   { id, name }
 * @param polls  확정된 투표 행들 (id, title, confirmed_start, confirmed_end)
 * @param baseUrl 사이트 주소 (일정 링크용)
 * @param host   UID 에 붙일 이름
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
