/* [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함 */
// 시간 관련 도우미. 똑타임은 한국 시간(KST) 하나만 씁니다.
// 날짜: 'YYYY-MM-DD', 시각: 'HH:MM', 칸(slot): 'YYYY-MM-DDTHH:MM'


/*
[본인 설명] 똑타임은 한국 시간(KST) 하나만 쓴다. 
toMinutes('09:30') -> 570: 시각을 "자정부터 몇 분"인 숫자로 바꾼다.
fromMinutes(570) -> '09:30': "자정부터 몇 분"인 숫자를 시각으로 바꾼다.
splitSlot: 칸이름을 날짜와 분으로 나눈다. 
buildSlot : 투표 하나의 모든 칸 목록을 만든다. 
*/

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

// '09:30' → 570 (자정부터 몇 분인지). '24:00' → 1440
function toMinutes(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

// 570 → '09:30'
function fromMinutes(total) {
  const h = String(Math.floor(total / 60)).padStart(2, '0');
  const m = String(total % 60).padStart(2, '0');
  return `${h}:${m}`;
}

// '2026-11-27T19:30' → { date: '2026-11-27', minutes: 1170 }
function splitSlot(slot) {
  const [date, time] = slot.split('T');
  return { date, minutes: toMinutes(time) };
}

// 투표 하나의 모든 칸 목록. 예) 9:00~11:00, 30분 → 날짜마다 9:00, 9:30, 10:00, 10:30
function buildSlots({ dates, startTime, endTime, slotMinutes }) {
  const start = toMinutes(startTime);
  const end = toMinutes(endTime);
  const slots = [];
  for (const date of dates) {
    for (let t = start; t < end; t += slotMinutes) {
      slots.push(`${date}T${fromMinutes(t)}`);
    }
  }
  return slots;
}

// 지금 한국 시각을 'YYYY-MM-DDTHH:MM' 형식으로 (서버가 어느 나라에 있든 같은 결과)
function nowKST() {
  return new Date(Date.now() + KST_OFFSET_MS).toISOString().slice(0, 16);
}

// 한국 시각 문자열에 분 더하기/빼기. ('2026-12-01T19:00', -60) → '2026-12-01T18:00'
// 날짜가 넘어가는 경우도 처리 ('2026-12-01T00:30', -60 → '2026-11-30T23:30'). 24:00 도 처리
function shiftKST(slot, minutes) {
  const [date, time] = slot.split('T');
  const base = Date.parse(`${date}T00:00:00Z`) + toMinutes(time) * 60000; // KST 를 UTC 처럼 계산 (차이만 필요해서)
  return new Date(base + minutes * 60000).toISOString().slice(0, 16);
}

module.exports = { toMinutes, fromMinutes, splitSlot, buildSlots, nowKST, shiftKST };
