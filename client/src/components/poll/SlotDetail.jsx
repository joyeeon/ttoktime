import { formatRange } from '../../lib/format.js';
import { slotEnd } from '../../lib/pollGrid.js';
import { DayMemos } from './Memos.jsx';

// 전체 현황에서 고른 칸에 누가 되는지
// memo: { memos, me, onAdd, onDelete } 를 주면 그 날짜의 메모도 아래에 보여줌
export default function SlotDetail({ slot, slotMinutes, summary, members, memo }) {
  if (!slot) {
    return <p className="hint">{slotMinutes === 1440 ? '날짜를 누르면 그날 누가 되는지와 메모가 보여요.' : '칸을 누르면 그 시간에 누가 되는지와 그날 메모가 보여요.'}</p>;
  }
  const { yes } = summary[slot];
  const available = new Set(yes.map((m) => m.id));
  const no = members.filter((m) => !available.has(m.id));

  return (
    <div className="slot-detail">
      <strong>{formatRange(slot, slotEnd(slot, slotMinutes))}</strong>
      <NameRow label="가능" className="yes" people={yes} />
      <NameRow label="안 됨" className="no" people={no} />
      {memo && <DayMemos date={slot.slice(0, 10)} memos={memo.memos} me={memo.me} onAdd={memo.onAdd} onDelete={memo.onDelete} />}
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
