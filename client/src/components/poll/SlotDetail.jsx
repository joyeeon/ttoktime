import { formatRange } from '../../lib/format.js';
import { slotEnd } from '../../lib/pollGrid.js';

// 전체 현황에서 고른 칸에 누가 되는지
export default function SlotDetail({ slot, slotMinutes, summary, members }) {
  if (!slot) {
    return <p className="hint">{slotMinutes === 1440 ? '날짜를 누르면 그날 누가 되는지 보여요.' : '칸을 누르면 그 시간에 누가 되는지 보여요.'}</p>;
  }
  const { yes } = summary[slot];
  const available = new Set(yes.map((m) => m.id));
  const no = members.filter((m) => !available.has(m.id));

  return (
    <div className="slot-detail">
      <strong>{formatRange(slot, slotEnd(slot, slotMinutes))}</strong>
      <NameRow label="가능" className="yes" people={yes} />
      <NameRow label="안 됨" className="no" people={no} />
    </div>
  );
}

function NameRow({ label, className, people }) {
  return (
    <p className={`name-row ${className}`}>
      <span className="name-label">{label} {people.length}</span>
      <span>{people.length ? people.map((p) => p.nickname).join(', ') : '-'}</span>
    </p>
  );
}
