/* [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함 */
// 시간 칠하기 그리드 계산 도우미
// 칸(slot) = 'YYYY-MM-DDTHH:MM' 문자열. 백엔드(src/utils/time.js)와 같은 규칙.

//[본인 설명] 시간 칠하기 화면 계산 도우미. 칸 이름 규칙은 서버(utils/time.js)와 같다.
//[본인 설명] '09:30' -> 570 (자정부터 몇 분)
export function toMinutes(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

export function fromMinutes(total) {
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

// 하루 안의 칸 시작 시각 목록. ('18:00', '20:00', 30) → ['18:00', '18:30', '19:00', '19:30']
//[본인 설명] 하루 안의 칸 시작 시각 목록을 만든다. 시간표의 줄(행)이 된다.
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
/*
[본인 설명] 전체 현황을 만드는 함수. 칸마다 가능한 멤버 목록을 모은다.
내 응답은 서버 값이 아니라 지금 화면에서 칠하는 중인 값(mine)을 써서, 저장되기 전에도 현황에 바로 보인다.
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
//[본인 설명] 한 칸이라도 칠한 사람(응답한 사람) 목록. 'n명 응답' 표시에 쓴다.
export function respondentIds({ members, responses, mine, meId }) {
  return members
    .filter((m) => {
      const answers = m.id === meId ? mine : responses[m.id];
      return answers && Object.values(answers).some((level) => level === 2);
    })
    .map((m) => m.id);
}

// 후보 날짜를 "첫 날짜의 요일부터 7일씩" 묶기 (시간 투표 화면을 일주일 단위로 끊어서 아래로 쌓을 때)
// 예) 첫 날짜가 수요일이면 수~화가 1주차. 후보가 없는 주는 빠짐
// → [{ index: 0, from: '2026-12-02', to: '2026-12-08', dates: [...] }, …]
//[본인 설명] 3주짜리 시간 투표를 첫 날짜의 요일부터 7일씩 묶는다. 날짜 차이를 7로 나눈 몫이 몇 주차인지가 된다.
export function splitWeeks(dates) {
  if (dates.length === 0) return [];
  const DAY = 86400000;
  const first = Date.parse(`${dates[0]}T00:00:00Z`);
  const ymd = (ms) => new Date(ms).toISOString().slice(0, 10);
  const weeks = new Map();
  for (const d of dates) {
    const index = Math.floor((Date.parse(`${d}T00:00:00Z`) - first) / DAY / 7);
    if (!weeks.has(index)) weeks.set(index, { index, from: ymd(first + index * 7 * DAY), to: ymd(first + (index * 7 + 6) * DAY), dates: [] });
    weeks.get(index).dates.push(d);
  }
  return [...weeks.values()];
}
