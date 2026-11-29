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
  const availableAt = new Map();
  for (const [memberId, slots] of Object.entries(responses)) {
    for (const [slot, level] of Object.entries(slots)) {
      if (level !== 2) continue;
      if (!availableAt.has(slot)) availableAt.set(slot, new Set());
      availableAt.get(slot).add(Number(memberId));
    }
  }

  const slotAt = (date, index) => `${date}T${fromMinutes(dayStart + index * step)}`;
  const results = [];

  for (const date of dates) {
    let current = null; // 지금 합치고 있는 구간 { startIndex, endIndex, attendees, key }

    for (let s = 0; s + k <= slotsPerDay; s += 1) {
      // 구간 [s, s+k) 의 모든 칸에서 가능한 사람 = 칸별 집합의 교집합
      let attendees = memberIds.filter((id) => availableAt.get(slotAt(date, s))?.has(id));
      for (let i = s + 1; i < s + k && attendees.length > 0; i += 1) {
        const set = availableAt.get(slotAt(date, i));
        attendees = attendees.filter((id) => set?.has(id));
      }

      const ok = attendees.length > 0 && requiredIds.every((id) => attendees.includes(id));
      const key = ok ? attendees.join(',') : null;

      // 바로 앞 후보와 참석자가 같으면 이어 붙이기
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

  results.sort(
    (a, b) =>
      b.count - a.count || // 1순위: 많이 오는 시간
      b.durationMinutes - a.durationMinutes || // 2순위: 길게 되는 시간
      a.start.localeCompare(b.start) // 3순위: 빠른 날짜/시간
  );
  return results.slice(0, limit);
}

module.exports = { recommend };
