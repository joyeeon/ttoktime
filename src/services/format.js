// 서버에서 만드는 메시지용 날짜 표시 (프론트 lib/format.js 와 같은 모양)
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

function formatDate(ymd) {
  const d = new Date(`${ymd}T00:00:00Z`);
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}(${WEEKDAYS[d.getUTCDay()]})`;
}

// 하루 전체(00:00~24:00, 날짜만 투표)면 날짜만 보여줌
function formatRange(start, end) {
  if (start.slice(11) === '00:00' && end.slice(11) === '24:00' && start.slice(0, 10) === end.slice(0, 10)) {
    return `${formatDate(start.slice(0, 10))} 하루`;
  }
  return `${formatDate(start.slice(0, 10))} ${start.slice(11)}~${end.slice(11)}`;
}

function formatDates(dates) {
  return dates.map(formatDate).join(', ');
}

module.exports = { formatDate, formatRange, formatDates };
