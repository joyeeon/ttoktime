/* [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함 */
import { useContext, useMemo, useRef } from 'react';
import { MemoDatesContext } from '../../lib/memoContext.js';
import { addDays } from '../../lib/format.js';

/*
[본인 설명] 날짜만 투표의 달력 모양 그리드. 내 날짜 칠하기(edit)와 전체 현황(group) 둘 다 이 컴포넌트를 쓴다.
여러 달이면 달마다 나눠서 아래로 쌓고, 후보가 아닌 날은 흐리게 해서 누를 수 없게 한다.
*/
const WEEK = ['일', '월', '화', '수', '목', '금', '토'];
const DAY_SLOT = (date) => `${date}T00:00`; // 날짜만 투표의 칸 이름 (하루 = 한 칸)

/**
 * "날짜만 투표"용 달력 모양 그리드 (내 날짜 칠하기 / 전체 현황 둘 다)
 * - 달마다 따로 나눠서 위에서 아래로 (2026년 12월 → 2027년 1월). 후보 날짜가 들어 있는 주만 보여줌
 * - 후보가 아닌 날은 흐리게, 누를 수 없음. 달 제목 옆에 요약 (칠한 날 수 / 전원 가능한 날 수)
 * - mode="edit": 누르면 하루, 드래그하면 시작 날 ~ 지금 날까지 기간을 한 번에 칠하기
 *   (칠해진 날에서 시작하면 그 기간을 지우기)
 * - mode="group": 되는 사람이 많을수록 진한 보라 + "3/5" 인원 표시, 누르면 onSelect
 */
export default function DateGrid({ mode, dates, value, onChange, onCommit, disabled, summary, total, selected, confirmed, onSelect }) {
  const drag = useRef(null); // { start, last, base, paint }
  const memoDates = useContext(MemoDatesContext); // 메모가 있는 날짜 → 칸 아래에 작은 점

  // 달마다 따로: { key: '2026-12', label: '2026년 12월', weeks: [[날짜 또는 null × 7], …], days: [후보 날짜] }
  // 그 달 밖의 칸은 null(빈칸), 후보 날짜가 하나도 없는 주는 빼서 길이를 줄임
  const months = useMemo(() => {
    const candidates = new Set(dates);
    const byMonth = new Map();
    for (const d of dates) {
      const key = d.slice(0, 7);
      if (!byMonth.has(key)) byMonth.set(key, []);
      byMonth.get(key).push(d);
    }
    const list = [...byMonth.entries()].map(([key, days]) => {
      const [y, m] = key.split('-').map(Number);
      const first = `${key}-01`;
      const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
      const cells = Array(new Date(`${first}T00:00:00Z`).getUTCDay()).fill(null);
      for (let i = 0; i < daysInMonth; i += 1) cells.push(addDays(first, i));
      while (cells.length % 7) cells.push(null);
      const weeks = [];
      for (let i = 0; i < cells.length; i += 7) {
        const week = cells.slice(i, i + 7);
        if (week.some((day) => day && candidates.has(day))) weeks.push(week);
      }
      return { key, label: `${y}년 ${m}월`, month: m, weeks, days };
    });
    return { list, candidates };
  }, [dates]);

  // 달 제목 옆 요약: 내 날짜 = 몇 일 칠했는지 / 전체 현황 = 전원 가능한 날 수 (없으면 가장 많이 되는 인원)
  function monthSummary(days) {
    if (mode === 'edit') {
      const n = days.filter((d) => value[DAY_SLOT(d)] === 2).length;
      return n ? `${n}일 칠함` : '아직 안 칠함';
    }
    const counts = days.map((d) => summary[DAY_SLOT(d)]?.yes.length ?? 0);
    const everyone = total > 0 ? counts.filter((c) => c === total).length : 0;
    if (everyone) return `전원 가능 ${everyone}일`;
    const best = Math.max(0, ...counts);
    return best ? `최대 ${best}/${total}명` : '응답 없음';
  }

  const confirmedDate = confirmed?.start.slice(0, 10);

  // ── 칠하기 (edit) ──
  //[본인 설명] 손가락/마우스 아래의 날짜를 좌표로 찾는다. (터치는 e.target이 처음 누른 칸에 고정되기 때문)
  function dayAt(e) {
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('[data-day]');
    return el ? el.dataset.day : null;
  }
  // base(드래그 시작 전 값)에서 start~end 사이 후보 날짜를 모두 칠하거나 지운 새 값
  //[본인 설명] 드래그 시작 날~지금 날 사이의 후보 날짜를 모두 칠하거나 지운다. 달을 넘어가도 기간 전체가 칠해진다.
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

  return (
    <div className={`date-months ${mode === 'edit' ? 'editable' : ''} ${disabled ? 'is-disabled' : ''}`} {...editHandlers}>
      {months.list.map((mo) => (
        <section key={mo.key} className="date-month">
          <header className="date-month-head">
            <strong>{mo.label}</strong>
            <small className={mode === 'edit' && !mo.days.some((d) => value[DAY_SLOT(d)] === 2) ? 'is-todo' : ''}>{monthSummary(mo.days)}</small>
          </header>
          <div className="date-grid">
            {WEEK.map((w, i) => (
              <span key={w} className={`date-grid-head ${i === 0 ? 'sun' : i === 6 ? 'sat' : ''}`}>{w}</span>
            ))}
            {mo.weeks.map((week, wi) => week.map((day, i) => renderDay(day, `${mo.key}-${wi}-${i}`)))}
          </div>
        </section>
      ))}
    </div>
  );

  //[본인 설명] 날짜 칸 하나 그리기. 빈칸 / 후보 아님 / 칠하기 칸 / 현황 칸(진하기 + 'n/총원' + 확정 테두리 + 메모 점)으로 나뉜다.
  function renderDay(day, blankKey) {
    if (!day) return <span key={blankKey} className="date-cell is-blank" />;
    const text = String(Number(day.slice(8)));
    if (!months.candidates.has(day)) {
      return <span key={day} className="date-cell is-off">{text}</span>;
    }
    if (mode === 'edit') {
      const on = value[DAY_SLOT(day)] === 2;
      return (
        <span key={day} className={`date-cell is-candidate ${on ? 'is-on' : ''}`} data-day={day} aria-pressed={on} role="button" aria-label={day}>
          {text}
          {memoDates.has(day) && <i className="memo-dot" title="메모 있음" />}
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
        {memoDates.has(day) && <i className="memo-dot" title="메모 있음" />}
      </button>
    );
  }
}
