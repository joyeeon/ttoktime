import { formatDate } from '../../lib/format.js';
import { slotEnd } from '../../lib/pollGrid.js';

// 전체 현황에서 고른 칸에 누가 되는지
export default function SlotDetail({ slot, slotMinutes, summary, members }) {
  if (!slot) {
    return <p className="hint">칸을 누르면 그 시간에 누가 되는지 보여요.</p>;
  }
  const { yes } = summary[slot];
  const available = new Set(yes.map((m) => m.id));
  const no = members.filter((m) => !available.has(m.id));
  const [date, start] = slot.split('T');
  const end = slotEnd(slot, slotMinutes).split('T')[1];

  return (
    <div className="slot-detail">
      <strong>{formatDate(date)} {start}~{end}</strong>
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
