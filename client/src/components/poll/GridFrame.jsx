import { useContext } from 'react';
import { formatDate } from '../../lib/format.js';
import { MemoDatesContext } from '../../lib/memoContext.js';

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
import { splitWeeks } from '../../lib/pollGrid.js';

// 두 그리드(내 시간 / 전체 현황)가 같이 쓰는 틀: 위에 날짜, 왼쪽에 시각
// renderCell(date, time, weekIndex) 으로 칸 내용을 받아서 그립니다.
// 후보 날짜가 일주일을 넘으면 첫 날짜의 요일부터 7일씩 끊어서 "1주차, 2주차…" 로 아래로 쌓음
// (가로로 길게 스크롤하지 않고, 위아래로 한 주씩 보게)
export default function GridFrame({ dates, times, slotMinutes, renderCell, gridProps = {} }) {
  const weeks = splitWeeks(dates);
  const multi = weeks.length > 1;
  return (
    <div className={`grid-weeks ${multi ? 'is-multi' : ''}`}>
      {weeks.map((w) => (
        <section key={w.index} className="grid-week">
          {multi && (
            <header className="grid-week-head">
              <strong>{w.index + 1}주차</strong>
              <small className="muted">{formatDate(w.from)} ~ {formatDate(w.to)}</small>
            </header>
          )}
          <WeekGrid dates={w.dates} weekIndex={w.index} times={times} slotMinutes={slotMinutes} renderCell={renderCell} gridProps={gridProps} />
        </section>
      ))}
    </div>
  );
}

function WeekGrid({ dates, weekIndex, times, slotMinutes, renderCell, gridProps }) {
  const memoDates = useContext(MemoDatesContext); // 메모가 있는 날짜 → 날짜 머리에 작은 점
  const rowHeight = slotMinutes === 15 ? 16 : slotMinutes === 30 ? 22 : 34;
  return (
    <div className="grid-scroll">
      <div
        className="slot-grid"
        style={{ '--cols': dates.length, '--row-h': `${rowHeight}px` }} // 칸 폭은 CSS 에서 (폰에서는 좁게)
        {...gridProps}
      >
        <span className="slot-corner" />
        {dates.map((d) => {
          // '12/10' 과 '목' 을 두 줄로 → 폰에서 7칸이 한 화면에 들어가게
          const dt = new Date(`${d}T00:00:00Z`);
          return (
            <span key={d} className="slot-date" title={formatDate(d)}>
              {dt.getUTCMonth() + 1}/{dt.getUTCDate()}
              <small className={`slot-dow dow-${dt.getUTCDay()}`}>
                {WEEKDAYS[dt.getUTCDay()]}
                {memoDates.has(d) && <i className="memo-dot" title="메모 있음" />}
              </small>
            </span>
          );
        })}
        {times.map((t) => (
          <Row key={t} time={t} dates={dates} weekIndex={weekIndex} renderCell={renderCell} />
        ))}
      </div>
    </div>
  );
}

function Row({ time, dates, weekIndex, renderCell }) {
  const onHour = time.endsWith(':00');
  return (
    <>
      <span className={`slot-time ${onHour ? 'on-hour' : ''}`}>{onHour ? time : ''}</span>
      {dates.map((d) => renderCell(d, time, weekIndex))}
    </>
  );
}
