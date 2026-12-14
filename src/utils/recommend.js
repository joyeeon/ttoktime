/* [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함 */
// 스마트 시간 추천 알고리즘
//
// 입력: 투표 설정(날짜, 시간 범위, 칸 단위, 최소 연속 시간), 멤버, 필수 참석자, 가능 시간 응답
// 출력: 점수 순으로 정렬된 추천 시간대 (최대 limit 개)
//
// 계산 방법
// 1) 후보: 날짜마다 "최소 연속 시간" 길이의 구간을 한 칸씩 밀면서 전부 만든다.
//    예) 18~22시, 최소 2시간 → 18~20, 19~21, 20~22
// 2) 참석 가능: 그 구간의 "모든 칸"이 가능인 사람만 참석자로 센다. (중간에 한 칸이라도 안 되면 제외)
// 3) 필수 참석자가 한 명이라도 빠진 후보는 버린다.
// 4) 이어지는 후보의 참석자가 똑같으면 하나로 합친다.
//    예) 19~21, 20~22 둘 다 5명 전원 → "19~22 (3시간)" 하나로 보여줌
// 5) 정렬: 참석 인원 많은 순 → 길게 되는 순 → 날짜/시간 빠른 순

const { toMinutes, fromMinutes } = require('./time');

function recommend({ dates, startTime, endTime, slotMinutes, minDurationMinutes, memberIds, requiredIds, responses, limit = 5 }) {
  const step = slotMinutes;
  const length = Math.max(minDurationMinutes || step, step); // 최소 연속 시간 (없으면 한 칸)
  const k = length / step; // 구간 하나에 들어가는 칸 수
  const dayStart = toMinutes(startTime);
  const dayEnd = toMinutes(endTime);
  const slotsPerDay = (dayEnd - dayStart) / step;
  if (k > slotsPerDay) return [];

  // 칸마다 가능한 사람 집합: "2026-11-29T19:00" → Set(멤버 id)
  //[본인 설명] 시간마다 가능한 사람을 묶어둔다.
  //예를 들어 18시면 {A, B, C} 19시면 {A, B} 20시면 {B, C} 
  const availableAt = new Map();
  for (const [memberId, slots] of Object.entries(responses)) {
    for (const [slot, level] of Object.entries(slots)) {
      if (level !== 2) continue;
      if (!availableAt.has(slot)) availableAt.set(slot, new Set());
      availableAt.get(slot).add(Number(memberId));
    }
  }

  //[본인 설명] slotAt 함수는 날짜와 인덱스를 받아서 해당 시간의 문자열을 반환한다.
  //값을 받아서 DB에 저장된 이름으로 바꿔주는 역할.
  const slotAt = (date, index) => `${date}T${fromMinutes(dayStart + index * step)}`;
  const results = [];

  for (const date of dates) {
    let current = null; // 지금 합치고 있는 구간 { startIndex, endIndex, attendees, key }


    //[본인 설명] s는 구간이 시작하는 칸 번호다. 
    //s = 0이면 18시, s = 1이면 19시, s = 2이면 20시, s = 3이면 21시
    //특정 구간에서 가능한 사람들만 찾는다.
    for (let s = 0; s + k <= slotsPerDay; s += 1) {
      // 구간 [s, s+k) 의 모든 칸에서 가능한 사람 = 칸별 집합의 교집합
      let attendees = memberIds.filter((id) => availableAt.get(slotAt(date, s))?.has(id));
      for (let i = s + 1; i < s + k && attendees.length > 0; i += 1) {
        const set = availableAt.get(slotAt(date, i));
        attendees = attendees.filter((id) => set?.has(id));
      }

      //[본인 설명] requiredIds(필수 참석자)가 포함되어 있는지 검사한다.
      const ok = attendees.length > 0 && requiredIds.every((id) => attendees.includes(id));
      const key = ok ? attendees.join(',') : null;

      // [본인 설명] current:합쳐지는 구간이 있는지 검사한다.
      // key 로 참석자가 똑같은지 검사한다. 그리고 s가 current.lastStart + 1이면 이어지는 구간이다.
      if (current && key === current.key && s === current.lastStart + 1) {
        current.lastStart = s;
        current.endIndex = s + k;
        continue;
      }
      if (current) results.push(finish(current));
      current = ok ? { date, startIndex: s, lastStart: s, endIndex: s + k, attendees, key } : null;
    }
    if (current) results.push(finish(current));
  }
  //[본인설명] 이 반복문 바깥은 날짜를 반복한다.
  //반복문 안에서는 후보 구간 하나에 한 번 반복한다.  


  // [본인 설명] 결과를 정제
  function finish(c) {
    const start = dayStart + c.startIndex * step;
    const end = dayStart + c.endIndex * step;
    return {
      start: `${c.date}T${fromMinutes(start)}`,
      end: `${c.date}T${fromMinutes(end)}`,
      durationMinutes: end - start,
      attendeeIds: c.attendees,
      missingIds: memberIds.filter((id) => !c.attendees.includes(id)),
      count: c.attendees.length,
      total: memberIds.length,
    };
  }

  // [본인 설명] 정렬: 참석 인원 많은 순 → 길게 되는 순 → 날짜/시간 빠른 순
  results.sort(
    (a, b) =>
      b.count - a.count || // 1순위: 많이 오는 시간
      b.durationMinutes - a.durationMinutes || // 2순위: 길게 되는 시간
      a.start.localeCompare(b.start) // 3순위: 빠른 날짜/시간
  );
  return results.slice(0, limit);
}

module.exports = { recommend };
