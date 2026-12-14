/* [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함 */
import { useState } from 'react';
import { formatDate } from '../../lib/format.js';
import { avatarStyle } from '../../lib/avatar.js';

//[본인 설명] 날짜별 메모 화면 조각들. 메모 한 줄, 쓰기 칸, 고른 날짜의 메모(DayMemos), 메모 모아보기(MemoBoard)
const MAX = 200;

// DB 시각(UTC, '2026-12-01 07:20:00') → 한국 시각 '12/1 16:20'
function formatTime(utc) {
  const d = new Date(`${utc.replace(' ', 'T')}Z`);
  if (Number.isNaN(d.getTime())) return '';
  const k = new Date(d.getTime() + 9 * 3600e3);
  return `${k.getUTCMonth() + 1}/${k.getUTCDate()} ${String(k.getUTCHours()).padStart(2, '0')}:${String(k.getUTCMinutes()).padStart(2, '0')}`;
}

/** 메모 한 줄 (쓴 사람, 내용, 시각, 지우기) */
function MemoItem({ memo, canDelete, onDelete }) {
  return (
    <li className="memo-item">
      <span className="avatar avatar-sm" style={avatarStyle({ id: memo.memberId ?? 0 })}>{memo.nickname.slice(0, 1)}</span>
      <div className="grow memo-body">
        <p className="memo-meta">
          <strong>{memo.nickname}</strong> <small className="muted">{formatTime(memo.createdAt)}</small>
        </p>
        <p className="memo-text">{memo.content}</p>
      </div>
      {canDelete && (
        <button type="button" className="memo-del" onClick={() => onDelete(memo.id)} aria-label="메모 지우기" title="지우기">×</button>
      )}
    </li>
  );
}

/** 메모 쓰기 칸. date 를 정해서 주면 그 날짜로, dates 를 주면 날짜 고르는 칸도 보여줌 */
function MemoForm({ date, dates, defaultDate, onAdd }) {
  const [pick, setPick] = useState(defaultDate ?? dates?.[0]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const target = date ?? pick;

  async function submit(e) {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    setError('');
    try {
      await onAdd(target, text.trim());
      setText('');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="memo-form" onSubmit={submit}>
      {!date && (
        <select value={pick} onChange={(e) => setPick(e.target.value)} aria-label="메모 날짜">
          {dates.map((d) => <option key={d} value={d}>{formatDate(d)}</option>)}
        </select>
      )}
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        maxLength={MAX}
        placeholder={date ? `${formatDate(date)} 메모 남기기` : '예) 이날은 저녁만 돼요 / 장소 후보: 강남'}
        aria-label="메모 내용"
      />
      <button className="btn btn-primary btn-sm" disabled={busy || !text.trim()}>남기기</button>
      {error && <p className="error memo-error">{error}</p>}
    </form>
  );
}

/** 전체 현황에서 고른 날짜의 메모 (SlotDetail 아래) */
//[본인 설명] 전체 현황에서 고른 날짜의 메모와 쓰기 칸
export function DayMemos({ date, memos, me, onAdd, onDelete }) {
  const list = memos.filter((m) => m.date === date);
  return (
    <div className="day-memos">
      <p className="day-memos-title">📝 {formatDate(date)} 메모 {list.length > 0 && <small className="muted">{list.length}</small>}</p>
      {list.length > 0 && (
        <ul className="memo-list">
          {list.map((m) => (
            <MemoItem key={m.id} memo={m} canDelete={m.memberId === me.id || me.role === 'admin'} onDelete={onDelete} />
          ))}
        </ul>
      )}
      <MemoForm date={date} onAdd={onAdd} />
    </div>
  );
}

/** 📝 메모 모아보기 탭: 날짜별로 묶어서 전체 메모 + 아무 날짜에나 새 메모 */
//[본인 설명] 메모 모아보기 탭. 메모를 날짜별로 묶어 보여주고, 날짜를 골라 아무 날에나 쓸 수 있다. 날짜 제목을 누르면 달력에서 그 날짜를 보여준다.
export function MemoBoard({ dates, memos, me, defaultDate, onAdd, onDelete, onPickDate }) {
  const byDate = new Map();
  for (const m of memos) {
    if (!byDate.has(m.date)) byDate.set(m.date, []);
    byDate.get(m.date).push(m);
  }
  return (
    <section className="card memo-board">
      <div className="card-head">
        <h2 className="card-title">📝 날짜별 메모</h2>
        <small className="muted">{memos.length}개</small>
      </div>
      <p className="hint">날짜마다 짧은 메모를 남길 수 있어요. 메모가 있는 날은 달력에 작은 점이 찍혀요.</p>
      <MemoForm dates={dates} defaultDate={defaultDate} onAdd={onAdd} />
      {byDate.size === 0 && <p className="empty">아직 메모가 없어요.</p>}
      {[...byDate.entries()].map(([date, list]) => (
        <div key={date} className="memo-day">
          <button type="button" className="memo-day-head" onClick={() => onPickDate(date)} title="달력에서 이 날짜 보기">
            {formatDate(date)} <small className="muted">{list.length}개 · 달력에서 보기 ›</small>
          </button>
          <ul className="memo-list">
            {list.map((m) => (
              <MemoItem key={m.id} memo={m} canDelete={m.memberId === me.id || me.role === 'admin'} onDelete={onDelete} />
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
