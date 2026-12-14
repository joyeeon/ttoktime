/* [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함 */
// 외부 캘린더 연동 도우미
import { addDays } from './format.js';

// '2026-12-05T19:00' → '20261205T190000'  ('…T24:00' 은 다음 날 000000)
//[본인 설명] 구글 캘린더 링크용 시각 형식으로 바꾼다. '24:00'은 다음 날 00:00으로 바꾼다.
function stamp(kst) {
  let [date, time] = kst.split('T');
  if (time === '24:00') {
    date = addDays(date, 1);
    time = '00:00';
  }
  return `${date.replace(/-/g, '')}T${time.replace(':', '')}00`;
}

const isAllDay = (start, end) => start.endsWith('T00:00') && end.endsWith('T24:00') && start.slice(0, 10) === end.slice(0, 10);

/**
 * 일정 하나를 "구글 캘린더에 추가" 하는 링크 (구글 로그인만 되어 있으면 바로 저장 화면이 열림)
 * 날짜만 투표(하루 전체)는 종일 일정으로
 */
//[본인 설명] 일정 하나를 구글 캘린더에 추가하는 링크를 만든다. 서버 없이 링크만으로 구글의 일정 만들기 화면이 열린다.
export function googleAddUrl({ title, start, end, details }) {
  const dates = isAllDay(start, end)
    ? `${start.slice(0, 10).replace(/-/g, '')}/${addDays(start.slice(0, 10), 1).replace(/-/g, '')}`
    : `${stamp(start)}/${stamp(end)}`;
  const params = new URLSearchParams({ action: 'TEMPLATE', text: title, dates, details: details ?? '', ctz: 'Asia/Seoul' });
  return `https://calendar.google.com/calendar/render?${params}`;
}

/**
 * 방 구독 주소 (서버가 준 '/api/rooms/…/calendar.ics?key=…' 를 지금 사이트 주소로)
 * - http: 그대로 복사해서 아무 캘린더 앱에나
 * - webcal: 애플 캘린더 / 아웃룩이 "구독"으로 바로 열어 줌
 * - google: 구글 캘린더의 "URL로 추가" 화면을 바로 여는 링크
 */
/*
[본인 설명] 캘린더 구독 주소 세 가지를 만든다.
http: 그대로 복사해서 쓰는 주소 / webcal: 애플, 아웃룩이 구독으로 바로 여는 주소 / google: 구글 캘린더 'URL로 추가' 화면을 여는 주소
*/
export function subscribeUrls(calendarPath) {
  const http = `${window.location.origin}${calendarPath}`;
  const webcal = http.replace(/^https?:/, 'webcal:');
  return { http, webcal, google: `https://calendar.google.com/calendar/render?cid=${encodeURIComponent(webcal)}` };
}
