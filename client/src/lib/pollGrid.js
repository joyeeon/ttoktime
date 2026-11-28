// 시간 칠하기 그리드 계산 도우미
// 칸(slot) = 'YYYY-MM-DDTHH:MM' 문자열. 백엔드(src/utils/time.js)와 같은 규칙.

export function toMinutes(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

export function fromMinutes(total) {
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

// 하루 안의 칸 시작 시각 목록. ('18:00', '20:00', 30) → ['18:00', '18:30', '19:00', '19:30']
export function buildTimes(startTime, endTime, step) {
  const list = [];
  for (let t = toMinutes(startTime); t < toMinutes(endTime); t += step) list.push(fromMinutes(t));
  return list;
}

export const slotKey = (date, time) => `${date}T${time}`;

// 칸이 끝나는 시각. ('2026-11-29T19:30', 30) → '2026-11-29T20:00'
export function slotEnd(slot, step) {
  const [date, time] = slot.split('T');
  return `${date}T${fromMinutes(toMinutes(time) + step)}`;
}

/**
 * 칸마다 누가 되는지 정리.
 * responses: { 멤버번호: { 칸: 1|2 } }  (서버에서 받은 전체 응답)
 * mine: 내 응답 (화면에서 칠하는 중인 최신 값) → 서버 값 대신 이걸 씀
 * 결과: { 칸: { yes: [가능한 멤버] } }
 */
export function summarize({ dates, times, members, responses, mine, meId }) {
  const result = {};
  for (const d of dates) for (const t of times) result[slotKey(d, t)] = { yes: [] };

  for (const m of members) {
    const answers = m.id === meId ? mine : responses[m.id];
    if (!answers) continue;
    for (const [slot, level] of Object.entries(answers)) {
      const cell = result[slot];
      if (!cell) continue;
      if (level === 2) cell.yes.push(m); // '애매'(1)는 더 이상 쓰지 않음 → 예전 데이터가 있어도 무시
    }
  }
  return result;
}

// 응답한 사람 id 목록 (내 응답은 화면 값 기준)
export function respondentIds({ members, responses, mine, meId }) {
  return members
    .filter((m) => {
      const answers = m.id === meId ? mine : responses[m.id];
      return answers && Object.values(answers).some((level) => level === 2);
    })
    .map((m) => m.id);
}
