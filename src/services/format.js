// 서버에서 만드는 메시지용 날짜 표시 (프론트 lib/format.js 와 같은 모양)
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

function formatDate(ymd) {
  const d = new Date(`${ymd}T00:00:00Z`);
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}(${WEEKDAYS[d.getUTCDay()]})`;
}

function formatRange(start, end) {
  return `${formatDate(start.slice(0, 10))} ${start.slice(11)}~${end.slice(11)}`;
}

function formatDates(dates) {
  return dates.map(formatDate).join(', ');
}

module.exports = { formatDate, formatRange, formatDates };
