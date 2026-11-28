import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/client.js';
import { formatDate, formatDuration } from '../lib/format.js';
import MiniCalendar from './MiniCalendar.jsx';
import InlineTitle from './InlineTitle.jsx';

// 00:00 ~ 24:00, 1시간 단위 (투표 칸은 1시간 고정)
const HOURS = Array.from({ length: 25 }, (_, h) => `${String(h).padStart(2, '0')}:00`);
const DURATIONS = [60, 120, 180, 240];

export default function CreatePollForm({ roomId, members, defaultTitle, onCancel }) {
  const navigate = useNavigate();
  const [title, setTitle] = useState(defaultTitle);
  const [dates, setDates] = useState([]);
  const [startTime, setStartTime] = useState('18:00');
  const [endTime, setEndTime] = useState('23:00');
  const [minDuration, setMinDuration] = useState('');
  const [required, setRequired] = useState([]);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const toggleRequired = (id) =>
    setRequired((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]));

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    if (dates.length === 0) return setError('달력에서 후보 날짜를 하나 이상 골라 주세요.');
    if (startTime >= endTime) return setError('끝 시각은 시작 시각보다 늦어야 해요.');

    setSubmitting(true);
    try {
      const data = await api.post(
        `/rooms/${roomId}/polls`,
        {
          title: title.trim() || defaultTitle,
          dates,
          startTime,
          endTime,
          minDurationMinutes: minDuration ? Number(minDuration) : null,
          requiredMemberIds: required,
        },
        { roomId }
      );
      navigate(`/r/${roomId}/p/${data.poll.id}`);
    } catch (err) {
      setError(err.message);
      setSubmitting(false);
    }
  }

  return (
    <form className="card form" onSubmit={handleSubmit}>
      <p className="eyebrow">새 일정 투표</p>
      <InlineTitle value={title} onChange={setTitle} placeholder={defaultTitle} />

      <div className="field">
        <span>후보 날짜 <small className="muted">({dates.length}/14)</small></span>
        <MiniCalendar selected={dates} onChange={setDates} />
        {dates.length > 0 && <p className="hint">{dates.map(formatDate).join(', ')}</p>}
      </div>

      <div className="field-row">
        <label className="field">
          <span>하루 시작</span>
          <select value={startTime} onChange={(e) => setStartTime(e.target.value)}>
            {HOURS.slice(0, 24).map((h) => <option key={h}>{h}</option>)}
          </select>
        </label>
        <label className="field">
          <span>하루 끝</span>
          <select value={endTime} onChange={(e) => setEndTime(e.target.value)}>
            {HOURS.slice(1).map((h) => <option key={h}>{h}</option>)}
          </select>
        </label>
      </div>
      <p className="hint">시간은 1시간 단위로 칠해요.</p>

      <details className="advanced">
        <summary>추천 조건 (선택)</summary>
        <label className="field">
          <span>최소 연속 시간</span>
          <select value={minDuration} onChange={(e) => setMinDuration(e.target.value)}>
            <option value="">상관없음</option>
            {DURATIONS.map((d) => (
              <option key={d} value={d}>{formatDuration(d)} 이상</option>
            ))}
          </select>
        </label>
        <div className="field">
          <span>꼭 와야 하는 사람</span>
          <div className="chips">
            {members.map((m) => (
              <button
                type="button"
                key={m.id}
                className={`chip ${required.includes(m.id) ? 'is-active' : ''}`}
                aria-pressed={required.includes(m.id)}
                onClick={() => toggleRequired(m.id)}
              >
                {m.nickname}
              </button>
            ))}
          </div>
        </div>
      </details>

      {error && <p className="error">{error}</p>}
      <div className="actions">
        <button type="button" className="btn btn-ghost" onClick={onCancel}>취소</button>
        <button className="btn btn-primary" disabled={submitting}>{submitting ? '만드는 중…' : '투표 만들기'}</button>
      </div>
    </form>
  );
}
