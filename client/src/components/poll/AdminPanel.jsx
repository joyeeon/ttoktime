/* [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함 */
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../../api/client.js';
import { formatDate, formatRange } from '../../lib/format.js';
import { buildTimes, fromMinutes, toMinutes } from '../../lib/pollGrid.js';

// 방장 전용: 일정 확정 / 다시 열기 / 마감 / 삭제
//[본인 설명] 방장 메뉴. 날짜와 시간을 직접 골라 확정, 다시 열기, 마감, 투표 삭제를 한다. 전체 현황에서 칸을 고르면 그 칸으로 자동으로 맞춰진다.
export default function AdminPanel({ roomId, poll, selected, onChanged }) {
  const navigate = useNavigate();
  const step = poll.slotMinutes;
  const defaultLength = Math.max(poll.minDurationMinutes || 0, step);

  const [date, setDate] = useState(poll.dates[0]);
  const [start, setStart] = useState(poll.startTime);
  const [end, setEnd] = useState(fromMinutes(Math.min(toMinutes(poll.startTime) + defaultLength, toMinutes(poll.endTime))));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // 전체 현황에서 칸을 고르면 그 칸부터 (최소 연속 시간만큼) 자동으로 채움
  useEffect(() => {
    if (!selected) return;
    const [d, t] = selected.split('T');
    setDate(d);
    setStart(t);
    setEnd(fromMinutes(Math.min(toMinutes(t) + defaultLength, toMinutes(poll.endTime))));
  }, [selected, defaultLength, poll.endTime]);

  const startOptions = buildTimes(poll.startTime, poll.endTime, step);
  const endOptions = buildTimes(fromMinutes(toMinutes(start) + step), fromMinutes(toMinutes(poll.endTime) + step), step);

  async function run(action) {
    setError('');
    setBusy(true);
    try {
      await action();
      await onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const dateMode = poll.mode === 'date';
  // 날짜만 투표는 그날 하루 전체(00:00~24:00)로 확정
  const confirm = () =>
    run(() =>
      api.post(
        `/polls/${poll.id}/confirm`,
        dateMode ? { start: `${date}T00:00`, end: `${date}T24:00` } : { start: `${date}T${start}`, end: `${date}T${end}` },
        { roomId }
      )
    );
  const reopen = () => run(() => api.post(`/polls/${poll.id}/reopen`, {}, { roomId }));
  const close = () => {
    if (window.confirm('확정하지 않고 투표를 마감할까요?')) run(() => api.post(`/polls/${poll.id}/close`, {}, { roomId }));
  };
  const remove = () => {
    if (!window.confirm('이 투표를 삭제할까요? 모든 응답이 사라져요.')) return;
    run(async () => {
      await api.delete(`/polls/${poll.id}`, { roomId });
      navigate(`/r/${roomId}`);
    });
  };

  return (
    <section className="card admin-panel">
      <h2 className="card-title">방장 메뉴</h2>

      {poll.status === 'open' && (
        <>
          <div className="field-row">
            <label className="field">
              <span>날짜</span>
              <select value={date} onChange={(e) => setDate(e.target.value)}>
                {poll.dates.map((d) => <option key={d} value={d}>{formatDate(d)}</option>)}
              </select>
            </label>
            {!dateMode && (
            <>
            <label className="field">
              <span>시작</span>
              <select
                value={start}
                onChange={(e) => {
                  const s = e.target.value;
                  setStart(s);
                  if (toMinutes(end) <= toMinutes(s)) setEnd(fromMinutes(toMinutes(s) + step));
                }}
              >
                {startOptions.map((t) => <option key={t}>{t}</option>)}
              </select>
            </label>
            <label className="field">
              <span>끝</span>
              <select value={end} onChange={(e) => setEnd(e.target.value)}>
                {endOptions.map((t) => <option key={t}>{t}</option>)}
              </select>
            </label>
            </>
            )}
          </div>
          <button type="button" className="btn btn-primary btn-block" onClick={confirm} disabled={busy}>
            {dateMode ? `${formatDate(date)} 로 확정` : `${formatDate(date)} ${start}~${end} 로 확정`}
          </button>
        </>
      )}

      {poll.status === 'confirmed' && (
        <p className="success">확정됨: {formatRange(poll.confirmedStart, poll.confirmedEnd)}</p>
      )}

      {error && <p className="error">{error}</p>}
      <div className="actions wrap">
        {poll.status !== 'open' && <button type="button" className="btn btn-ghost btn-sm" onClick={reopen} disabled={busy}>다시 열기</button>}
        {poll.status === 'open' && <button type="button" className="btn btn-ghost btn-sm" onClick={close} disabled={busy}>마감</button>}
        <button type="button" className="btn btn-ghost btn-sm danger-text" onClick={remove} disabled={busy}>투표 삭제</button>
      </div>
    </section>
  );
}
