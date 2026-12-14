/* [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함 */
// 서버에서 만드는 메시지용 날짜 표시 (프론트 lib/format.js 와 같은 모양)
//[본인 설명] 디스코드 메시지 등 서버에서 만드는 글에 쓰는 날짜 표시. 화면(lib/format.js)과 같은 모양이다.
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

//[본인 설명] '2026-12-05' -> '12/5(토)'. UTC 기준으로 계산해서 서버 시간대와 상관없이 같은 요일이 나온다.
function formatDate(ymd) {
  const d = new Date(`${ymd}T00:00:00Z`);
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}(${WEEKDAYS[d.getUTCDay()]})`;
}

// 하루 전체(00:00~24:00, 날짜만 투표)면 날짜만 보여줌
//[본인 설명] 시작~끝을 '12/5(토) 19:00~21:00'으로 보여준다. 00:00~24:00(날짜만 투표)이면 '12/5(토) 하루'.
function formatRange(start, end) {
  if (start.slice(11) === '00:00' && end.slice(11) === '24:00' && start.slice(0, 10) === end.slice(0, 10)) {
    return `${formatDate(start.slice(0, 10))} 하루`;
  }
  return `${formatDate(start.slice(0, 10))} ${start.slice(11)}~${end.slice(11)}`;
}

//[본인 설명] 날짜 여러 개를 쉼표로 이어 보여준다.
function formatDates(dates) {
  return dates.map(formatDate).join(', ');
}

module.exports = { formatDate, formatRange, formatDates };
