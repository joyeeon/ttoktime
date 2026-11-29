import { useMemo, useRef } from 'react';
import { addDays } from '../../lib/format.js';

const WEEK = ['일', '월', '화', '수', '목', '금', '토'];
const DAY_SLOT = (date) => `${date}T00:00`; // 날짜만 투표의 칸 이름 (하루 = 한 칸)

/**
 * "날짜만 투표"용 달력 모양 그리드 (내 날짜 칠하기 / 전체 현황 둘 다)
 * - 후보 날짜가 들어 있는 주만 달력처럼 보여줌. 후보가 아닌 날은 흐리게, 누를 수 없음
 * - mode="edit": 누르면 하루, 드래그하면 시작 날 ~ 지금 날까지 기간을 한 번에 칠하기
 *   (칠해진 날에서 시작하면 그 기간을 지우기)
 * - mode="group": 되는 사람이 많을수록 진한 보라 + "3/5" 인원 표시, 누르면 onSelect
 */
export default function DateGrid({ mode, dates, value, onChange, onCommit, disabled, summary, total, selected, confirmed, onSelect }) {
  const drag = useRef(null); // { start, last, base, paint }

  // 후보 날짜가 있는 주만 [일~토] 7칸씩
  const weeks = useMemo(() => {
    const candidates = new Set(dates);
    const first = dates[0];
    const last = dates[dates.length - 1];
    let d = addDays(first, -new Date(`${first}T00:00:00Z`).getUTCDay()); // 그 주 일요일
    const list = [];
    while (d <= last) {
      const week = Array.from({ length: 7 }, (_, i) => addDays(d, i));
      if (week.some((day) => candidates.has(day))) list.push(week);
      d = addDays(d, 7);
    }
    return { list, candidates };
  }, [dates]);

  const confirmedDate = confirmed?.start.slice(0, 10);

  // ── 칠하기 (edit) ──
  function dayAt(e) {
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('[data-day]');
    return el ? el.dataset.day : null;
  }
  // base(드래그 시작 전 값)에서 start~end 사이 후보 날짜를 모두 칠하거나 지운 새 값
  function paintRange(start, end) {
    const [from, to] = start <= end ? [start, end] : [end, start];
    const next = { ...drag.current.base };
    for (const day of dates) {
      if (day < from || day > to) continue;
      if (drag.current.paint === 0) delete next[DAY_SLOT(day)];
      else next[DAY_SLOT(day)] = 2;
    }
    onChange(next);
  }
  const editHandlers =
    mode === 'edit'
      ? {
          onPointerDown(e) {
            if (disabled || e.button > 0) return;
            const day = dayAt(e);
            if (!day) return;
            e.preventDefault();
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = { start: day, last: day, base: value, paint: value[DAY_SLOT(day)] === 2 ? 0 : 2 };
            paintRange(day, day);
          },
          onPointerMove(e) {
            if (!drag.current) return;
            const events = e.nativeEvent.getCoalescedEvents?.() ?? [];
            const day = dayAt(events.length ? events[events.length - 1] : e);
            if (!day || day === drag.current.last) return;
            drag.current.last = day;
            paintRange(drag.current.start, day);
          },
          onPointerUp(e) {
            if (!drag.current) return;
            const day = dayAt(e);
            if (day && day !== drag.current.last) paintRange(drag.current.start, day);
            drag.current = null;
            onCommit();
          },
          onPointerCancel() {
            if (!drag.current) return;
            drag.current = null;
            onCommit();
          },
        }
      : {};

  // 1일이거나 맨 첫 칸이면 "12/1", 아니면 "5"
  const label = (day, isFirstCell) => {
    const [, m, d] = day.split('-').map(Number);
    return d === 1 || isFirstCell ? `${m}/${d}` : String(d);
  };

  return (
    <div className={`date-grid ${mode === 'edit' ? 'editable' : ''} ${disabled ? 'is-disabled' : ''}`} {...editHandlers}>
      {WEEK.map((w, i) => (
        <span key={w} className={`date-grid-head ${i === 0 ? 'sun' : i === 6 ? 'sat' : ''}`}>{w}</span>
      ))}
      {weeks.list.map((week, wi) =>
        week.map((day, i) => {
          const isCandidate = weeks.candidates.has(day);
          const text = label(day, wi === 0 && i === 0);
          if (!isCandidate) {
            return <span key={day} className="date-cell is-off">{text}</span>;
          }
          if (mode === 'edit') {
            const on = value[DAY_SLOT(day)] === 2;
            return (
              <span key={day} className={`date-cell is-candidate ${on ? 'is-on' : ''}`} data-day={day} aria-pressed={on} role="button">
                {text}
              </span>
            );
          }
          const key = DAY_SLOT(day);
          const yes = summary[key]?.yes ?? [];
          const score = total ? yes.length / total : 0;
          return (
            <button
              type="button"
              key={day}
              className={[
                'date-cell is-candidate heat',
                score >= 0.6 ? 'is-dark' : '',
                total > 0 && yes.length === total ? 'is-everyone' : '',
                selected === key ? 'is-selected' : '',
                confirmedDate === day ? 'is-confirmed' : '',
              ].join(' ')}
              style={{ '--heat': score }}
              onClick={() => onSelect(key)}
              aria-label={`${day} 가능 ${yes.length}명`}
            >
              <span>{text}</span>
              {yes.length > 0 && <small className="date-count">{yes.length}/{total}</small>}
            </button>
          );
        })
      )}
    </div>
  );
}
