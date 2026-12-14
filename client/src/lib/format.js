/* [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함 */
// 날짜/시간 표시 도우미 (모두 한국 시간 기준 문자열을 다룸)
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

// 오늘 날짜 (한국 시간) 'YYYY-MM-DD'
//[본인 설명] 화면용 날짜/시간 표시 도우미. 모두 한국 시간 기준 문자열을 다룬다.
//[본인 설명] 오늘 날짜(한국 시간). 브라우저 시간대와 상관없이 UTC에 9시간을 더해서 구한다.
export function todayKST() {
  return new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
}

// 'YYYY-MM-DD' 에 n일 더하기
//[본인 설명] 날짜에 n일 더하기. 달이나 해가 넘어가는 건 Date가 처리한다.
export function addDays(ymd, n) {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// '2026-11-27' → '11/27(금)'
export function formatDate(ymd) {
  const d = new Date(`${ymd}T00:00:00Z`);
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}(${WEEKDAYS[d.getUTCDay()]})`;
}

// ('2026-11-27T19:00', '2026-11-27T21:00') → '11/27(금) 19:00~21:00'
// 하루 전체(00:00~24:00, 날짜만 투표) → '11/27(금) 하루'
//[본인 설명] 시작~끝 표시. 날짜만 투표(00:00~24:00)면 '하루'로 보여준다.
export function formatRange(start, end) {
  if (start.slice(11) === '00:00' && end.slice(11) === '24:00' && start.slice(0, 10) === end.slice(0, 10)) {
    return `${formatDate(start.slice(0, 10))} 하루`;
  }
  return `${formatDate(start.slice(0, 10))} ${start.slice(11)}~${end.slice(11)}`;
}

// 투표의 후보 날짜 요약. 날짜가 많으면(날짜만 투표) 처음~끝 + 개수로 줄여서
//[본인 설명] 투표 목록에 보여줄 날짜 요약. 날짜가 많으면 처음~끝 + 개수로 줄인다.
export function formatPollDates(poll) {
  const { dates } = poll;
  const text = dates.length <= 4 ? dates.map(formatDate).join(', ') : `${formatDate(dates[0])} ~ ${formatDate(dates[dates.length - 1])} 중 ${dates.length}일`;
  return poll.mode === 'date' ? `${text} · 날짜만` : `${text} · ${poll.startTime}~${poll.endTime}`;
}

// 30 → '30분', 90 → '1시간 30분'
export function formatDuration(minutes) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h && m) return `${h}시간 ${m}분`;
  return h ? `${h}시간` : `${m}분`;
}

// 방 종류 이름 (지금 화면에서는 안 씀. 커플 등 용도별 확장 때 사용)
export const ROOM_TYPE_LABEL = { team: '팀플', meetup: '모임', couple: '커플' };
export const POLL_STATUS_LABEL = { open: '진행 중', confirmed: '확정', closed: '마감' };
