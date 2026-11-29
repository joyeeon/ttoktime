import GridFrame from './GridFrame.jsx';
import { slotKey, toMinutes } from '../../lib/pollGrid.js';

/**
 * 전체 현황: 칸마다 되는 사람이 많을수록 진한 초록
 * 진하기 = 가능 인원 / 전체 인원
 * 칸을 누르면 onSelect(칸) → 아래에 누가 되는지 표시
 */
export default function GroupGrid({ dates, times, slotMinutes, summary, total, selected, confirmed, onSelect }) {
  // 확정된 시간 칸이면 '' 이 아닌 클래스: 범위 전체를 선홍 테두리로 감싸기 위해 첫 칸/마지막 칸 표시
  const confirmedClass = (date, time) => {
    if (!confirmed) return '';
    const [cDate, cStart] = confirmed.start.split('T');
    if (cDate !== date) return '';
    const t = toMinutes(time);
    const start = toMinutes(cStart);
    const end = toMinutes(confirmed.end.split('T')[1]);
    if (t < start || t >= end) return '';
    return `is-confirmed ${t === start ? 'c-start' : ''} ${t + slotMinutes >= end ? 'c-end' : ''}`;
  };

  return (
    <GridFrame
      dates={dates}
      times={times}
      slotMinutes={slotMinutes}
      renderCell={(date, time) => {
        const key = slotKey(date, time);
        const { yes } = summary[key];
        const score = total ? yes.length / total : 0;
        const everyone = total > 0 && yes.length === total;
        return (
          <button
            type="button"
            key={key}
            className={`slot-cell heat ${time.endsWith(':00') ? 'on-hour' : ''} ${selected === key ? 'is-selected' : ''} ${confirmedClass(date, time)} ${everyone ? 'is-everyone' : ''}`}
            style={{ '--heat': score }}
            onClick={() => onSelect(key)}
            aria-label={`${date} ${time} 가능 ${yes.length}명`}
          />
        );
      }}
    />
  );
}
