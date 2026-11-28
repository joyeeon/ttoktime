import GridFrame from './GridFrame.jsx';
import { slotKey, toMinutes } from '../../lib/pollGrid.js';

/**
 * 전체 현황: 칸마다 되는 사람이 많을수록 진한 초록
 * 진하기 = 가능 인원 / 전체 인원
 * 칸을 누르면 onSelect(칸) → 아래에 누가 되는지 표시
 */
export default function GroupGrid({ dates, times, slotMinutes, summary, total, selected, confirmed, onSelect }) {
  const inConfirmed = (date, time) => {
    if (!confirmed) return false;
    const [cDate, cStart] = confirmed.start.split('T');
    if (cDate !== date) return false;
    const t = toMinutes(time);
    return t >= toMinutes(cStart) && t < toMinutes(confirmed.end.split('T')[1]);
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
            className={`slot-cell heat ${time.endsWith(':00') ? 'on-hour' : ''} ${selected === key ? 'is-selected' : ''} ${inConfirmed(date, time) ? 'is-confirmed' : ''} ${everyone ? 'is-everyone' : ''}`}
            style={{ '--heat': score }}
            onClick={() => onSelect(key)}
            aria-label={`${date} ${time} 가능 ${yes.length}명`}
          />
        );
      }}
    />
  );
}
