import { formatDate } from '../../lib/format.js';

// 두 그리드(내 시간 / 전체 현황)가 같이 쓰는 틀: 위에 날짜, 왼쪽에 시각
// renderCell(date, time) 으로 칸 내용을 받아서 그립니다.
export default function GridFrame({ dates, times, slotMinutes, renderCell, gridProps = {} }) {
  const rowHeight = slotMinutes === 15 ? 16 : slotMinutes === 30 ? 22 : 34;
  return (
    <div className="grid-scroll">
      <div
        className="slot-grid"
        style={{ gridTemplateColumns: `48px repeat(${dates.length}, minmax(48px, 1fr))`, '--row-h': `${rowHeight}px` }}
        {...gridProps}
      >
        <span className="slot-corner" />
        {dates.map((d) => (
          <span key={d} className="slot-date">{formatDate(d)}</span>
        ))}
        {times.map((t) => (
          <Row key={t} time={t} dates={dates} renderCell={renderCell} />
        ))}
      </div>
    </div>
  );
}

function Row({ time, dates, renderCell }) {
  const onHour = time.endsWith(':00');
  return (
    <>
      <span className={`slot-time ${onHour ? 'on-hour' : ''}`}>{onHour ? time : ''}</span>
      {dates.map((d) => renderCell(d, time))}
    </>
  );
}
