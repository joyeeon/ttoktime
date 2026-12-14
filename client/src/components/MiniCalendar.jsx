/* [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함 */
import { useMemo, useRef, useState } from 'react';
import { addDays, todayKST } from '../lib/format.js';

const WEEK = ['일', '월', '화', '수', '목', '금', '토'];

/**
 * 여러 날짜를 고르는 달력. selected: ['YYYY-MM-DD', ...], onChange(새 목록)
 * - 누르기: 날짜 하나 선택/해제
 * - 드래그: 시작 날짜 ~ 지금 손가락 아래 날짜까지 기간을 한 번에 선택
 *   (선택된 날짜에서 시작하면 그 기간을 해제)
 * - monthSelect = true: 달 제목 옆 "이 달 전체" 버튼 → 이 달의 고를 수 있는 날(오늘 이후)을 한 번에 선택,
 *   이미 다 골라져 있으면 "이 달 해제" 로 바뀌어서 한 번에 해제 (날짜만 투표에서 씀)
 */
/*
[본인 설명] 투표 만들 때 후보 날짜를 고르는 달력.
누르면 하루씩 선택/해제, 드래그하면 기간 전체를 선택한다. 선택된 날에서 드래그를 시작하면 그 기간을 해제한다.
지난 날짜는 고를 수 없고, 최대 개수(maxSelect)를 넘지 않는다.
*/
export default function MiniCalendar({ selected, onChange, maxSelect = 14, monthSelect = false }) {
  const today = todayKST();
  const [cursor, setCursor] = useState(() => ({ y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)) - 1 }));
  const drag = useRef(null); // { start, last, base, adding }

  // 이번 달 칸 계산 (앞쪽 빈칸 + 날짜들)
  const cells = useMemo(() => {
    const first = new Date(Date.UTC(cursor.y, cursor.m, 1));
    const daysInMonth = new Date(Date.UTC(cursor.y, cursor.m + 1, 0)).getUTCDate();
    const list = Array(first.getUTCDay()).fill(null);
    for (let d = 1; d <= daysInMonth; d += 1) {
      list.push(new Date(Date.UTC(cursor.y, cursor.m, d)).toISOString().slice(0, 10));
    }
    return list;
  }, [cursor]);

  //[본인 설명] 이전 달/다음 달로 이동. Date.UTC가 12월+1 같은 넘침을 다음 해 1월로 알아서 바꿔준다.
  const move = (diff) =>
    setCursor(({ y, m }) => {
      const d = new Date(Date.UTC(y, m + diff, 1));
      return { y: d.getUTCFullYear(), m: d.getUTCMonth() };
    });
  // 이 달에서 고를 수 있는 날 (지난 날 제외)
  const monthDays = cells.filter((d) => d && d >= today);
  const monthAllSelected = monthDays.length > 0 && monthDays.every((d) => selected.includes(d));
  //[본인 설명] '이 달 전체' 버튼: 이 달의 고를 수 있는 날을 한 번에 선택하고, 이미 다 선택돼 있으면 한 번에 해제한다.
  function toggleMonth() {
    if (monthAllSelected) {
      onChange(selected.filter((d) => !monthDays.includes(d)));
      return;
    }
    const next = new Set(selected);
    for (const d of monthDays) {
      if (next.size >= maxSelect) break; // 최대 개수까지만
      next.add(d);
    }
    onChange([...next].sort());
  }

  const isCurrentMonth = cursor.y === Number(today.slice(0, 4)) && cursor.m === Number(today.slice(5, 7)) - 1;

  // 손가락/마우스 아래 날짜 (터치는 e.target 이 처음 누른 칸으로 고정돼서 좌표로 찾음)
  function dayAt(e) {
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('[data-ymd]');
    return el && !el.disabled ? el.dataset.ymd : null;
  }

  // base 에서 start~end 기간을 더하거나 빼기 (지난 날짜 제외, 최대 개수 지킴)
  function applyRange(start, end) {
    const [from, to] = start <= end ? [start, end] : [end, start];
    const next = new Set(drag.current.base);
    for (let d = from; d <= to; d = addDays(d, 1)) {
      if (d < today) continue;
      if (drag.current.adding) {
        if (next.size >= maxSelect) break;
        next.add(d);
      } else {
        next.delete(d);
      }
    }
    onChange([...next].sort());
  }

  //[본인 설명] 드래그 시작/이동/끝. AvailabilityGrid와 같은 방식으로 Pointer Events와 setPointerCapture를 쓴다.
  function handlePointerDown(e) {
    if (e.button > 0) return;
    const ymd = dayAt(e);
    if (!ymd) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { start: ymd, last: ymd, base: selected, adding: !selected.includes(ymd) };
    applyRange(ymd, ymd);
  }

  function handlePointerMove(e) {
    if (!drag.current) return;
    const ymd = dayAt(e);
    if (!ymd || ymd === drag.current.last) return;
    drag.current.last = ymd;
    applyRange(drag.current.start, ymd);
  }

  function handlePointerEnd() {
    drag.current = null;
  }

  // 키보드(Tab + Enter/Space)로 누를 때. 마우스/터치 클릭은 pointer 이벤트에서 이미 처리했으므로 무시
  //[본인 설명] 키보드(Enter/Space)로 누른 경우에만 처리한다. 마우스 클릭은 이미 pointerdown에서 처리했기 때문에 두 번 처리하지 않게 한다.
  function handleKeyboardClick(e, ymd) {
    if (e.detail !== 0) return; // detail 0 = 키보드로 만든 클릭
    if (selected.includes(ymd)) onChange(selected.filter((d) => d !== ymd));
    else if (selected.length < maxSelect) onChange([...selected, ymd].sort());
  }

  return (
    <div className="calendar">
      <div className="calendar-head">
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => move(-1)} disabled={isCurrentMonth} aria-label="이전 달">‹</button>
        <span className="calendar-title">
          <strong>{cursor.y}년 {cursor.m + 1}월</strong>
          {monthSelect && monthDays.length > 0 && (
            <button type="button" className={`month-all ${monthAllSelected ? 'is-on' : ''}`} onClick={toggleMonth} aria-pressed={monthAllSelected}>
              {monthAllSelected ? '이 달 해제' : '이 달 전체'}
            </button>
          )}
        </span>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => move(1)} aria-label="다음 달">›</button>
      </div>
      <div
        className="calendar-grid"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
      >
        {WEEK.map((w, i) => (
          <span key={w} className={`calendar-week ${i === 0 ? 'sun' : ''} ${i === 6 ? 'sat' : ''}`}>{w}</span>
        ))}
        {cells.map((ymd, i) => {
          if (!ymd) return <span key={`blank-${i}`} />;
          const isSelected = selected.includes(ymd);
          const disabled = ymd < today; // 최대 개수는 applyRange / 키보드 처리에서 지킴
          return (
            <button
              type="button"
              key={ymd}
              data-ymd={ymd}
              className={`calendar-day ${isSelected ? 'is-selected' : ''} ${ymd === today ? 'is-today' : ''}`}
              disabled={disabled}
              aria-pressed={isSelected}
              onClick={(e) => handleKeyboardClick(e, ymd)}
            >
              {Number(ymd.slice(8))}
            </button>
          );
        })}
      </div>
      <p className="hint calendar-hint">누르거나 드래그해서 여러 날을 한 번에 고를 수 있어요.</p>
    </div>
  );
}
