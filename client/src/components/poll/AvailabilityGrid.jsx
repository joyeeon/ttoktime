import { useRef } from 'react';
import GridFrame from './GridFrame.jsx';
import { slotKey } from '../../lib/pollGrid.js';

/**
 * 내 가능 시간 칠하기 (when2meet 처럼 드래그한 사각형 영역을 한 번에 칠함)
 * value: { 칸: 2 }   brush: 2(가능)
 * - 누른 칸이 이미 칠해져 있으면 → 지우기 모드, 아니면 → 칠하기 모드
 * - 마우스, 손가락(터치), 펜 모두 Pointer Events 하나로 처리
 * - 일주일씩 끊어서 보여줄 때는 드래그도 시작한 주 안에서만 (다른 주 칸 위로 가면 무시)
 */
export default function AvailabilityGrid({ dates, times, slotMinutes, value, onChange, onCommit, brush, disabled }) {
  // 드래그 중인 정보. 화면을 다시 그릴 필요가 없는 값이라 useState 대신 useRef
  const drag = useRef(null);

  // 손가락 아래에 있는 칸 찾기.
  // 터치는 누른 요소에 이벤트가 계속 붙어 있어서 e.target 으로는 지금 위치의 칸을 알 수 없음 → 좌표로 찾기
  function cellAt(e) {
    const el = document.elementFromPoint(e.clientX, e.clientY);
    const cell = el?.closest?.('[data-date]');
    if (!cell) return null;
    return { di: Number(cell.dataset.di), ti: Number(cell.dataset.ti), wk: Number(cell.dataset.wk) };
  }

  // 시작 칸 ~ 현재 칸 사각형을 칠한 새 값
  function paintRect(from, to) {
    const next = { ...drag.current.base };
    const [d1, d2] = [Math.min(from.di, to.di), Math.max(from.di, to.di)];
    const [t1, t2] = [Math.min(from.ti, to.ti), Math.max(from.ti, to.ti)];
    for (let d = d1; d <= d2; d += 1) {
      for (let t = t1; t <= t2; t += 1) {
        const key = slotKey(dates[d], times[t]);
        if (drag.current.paint === 0) delete next[key];
        else next[key] = drag.current.paint;
      }
    }
    return next;
  }

  function handlePointerDown(e) {
    if (disabled || e.button > 0) return;
    const cell = cellAt(e);
    if (!cell) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const current = value[slotKey(dates[cell.di], times[cell.ti])] || 0;
    drag.current = { from: cell, last: cell, base: value, paint: current === brush ? 0 : brush };
    onChange(paintRect(cell, cell));
  }

  function handlePointerMove(e) {
    if (!drag.current) return;
    // 빠르게 움직이면 브라우저가 이벤트를 합쳐서 보냄 → 합쳐진 이벤트들의 마지막 위치 사용
    const events = e.nativeEvent.getCoalescedEvents?.() ?? [];
    const cell = cellAt(events.length ? events[events.length - 1] : e);
    if (!cell || cell.wk !== drag.current.from.wk) return;
    if (cell.di === drag.current.last.di && cell.ti === drag.current.last.ti) return;
    drag.current.last = cell;
    onChange(paintRect(drag.current.from, cell));
  }

  function handlePointerEnd(e) {
    if (!drag.current) return;
    // 손을 뗀 위치까지 한 번 더 칠하기 (마지막 move 이벤트가 빠지는 경우 대비)
    const cell = e.type === 'pointerup' ? cellAt(e) : null;
    if (cell && cell.wk === drag.current.from.wk && (cell.di !== drag.current.last.di || cell.ti !== drag.current.last.ti)) {
      onChange(paintRect(drag.current.from, cell));
    }
    drag.current = null;
    onCommit(); // 손을 떼면 저장
  }

  return (
    <GridFrame
      dates={dates}
      times={times}
      slotMinutes={slotMinutes}
      gridProps={{
        className: `slot-grid editable ${disabled ? 'is-disabled' : ''}`,
        onPointerDown: handlePointerDown,
        onPointerMove: handlePointerMove,
        onPointerUp: handlePointerEnd,
        onPointerCancel: handlePointerEnd,
      }}
      renderCell={(date, time, wk) => {
        const di = dates.indexOf(date);
        const ti = times.indexOf(time);
        const level = value[slotKey(date, time)] || 0;
        return (
          <span
            key={date + time}
            className={`slot-cell level-${level} ${time.endsWith(':00') ? 'on-hour' : ''}`}
            data-date={date}
            data-di={di}
            data-ti={ti}
            data-wk={wk}
          />
        );
      }}
    />
  );
}
