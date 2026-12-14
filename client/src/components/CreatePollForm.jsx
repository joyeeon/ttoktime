/* [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함 */
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/client.js';
import { formatDate, formatDuration } from '../lib/format.js';
import MiniCalendar from './MiniCalendar.jsx';
import InlineTitle from './InlineTitle.jsx';

// 00:00 ~ 24:00, 1시간 단위 (투표 칸은 1시간 고정)
//[본인 설명] 새 투표 만들기 화면. 방식(시간까지/날짜만), 제목, 후보 날짜, 시간 범위, 최소 연속 시간, 꼭 와야 하는 사람을 정한다.
const HOURS = Array.from({ length: 25 }, (_, h) => `${String(h).padStart(2, '0')}:00`);
const DURATIONS = [60, 120, 180, 240];
// 후보 날짜 최대 개수: 시간까지 정하면 칸이 많아서 3주(21개), 날짜만 정하면 세 달치(92개) (서버와 같음)
//[본인 설명] 후보 날짜 최대 개수. 서버(poll.controller)와 같은 값이다. 시간까지는 칸이 많아서 3주, 날짜만은 세 달.
const MAX_DATES = { time: 21, date: 92 };

export default function CreatePollForm({ roomId, members, defaultTitle, onCancel }) {
  const navigate = useNavigate();
  const [title, setTitle] = useState(defaultTitle);
  const [mode, setMode] = useState('time'); // time = 시간까지 / date = 날짜만
  const [dates, setDates] = useState([]);
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('22:00');
  const [minDuration, setMinDuration] = useState('');
  const [required, setRequired] = useState([]);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const toggleRequired = (id) =>
    setRequired((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]));

  /*
  [본인 설명] 만들기 버튼. 화면에서 먼저 검사하고(날짜 없음, 끝 시각이 더 빠름, 개수 초과) 서버에 보낸다.
  날짜만 투표면 시간 관련 값은 보내지 않는다(...(조건 && {})로 조건부로 넣음).
  성공하면 만든 투표 화면으로 이동한다.
  */
  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    if (dates.length === 0) return setError('달력에서 후보 날짜를 하나 이상 골라 주세요.');
    if (mode === 'time' && startTime >= endTime) return setError('끝 시각은 시작 시각보다 늦어야 해요.');
    if (dates.length > MAX_DATES[mode]) return setError(`시간까지 정하는 투표는 날짜를 ${MAX_DATES.time}개까지 고를 수 있어요. 날짜를 줄이거나 "날짜만"으로 바꿔 주세요.`);

    setSubmitting(true);
    try {
      const data = await api.post(
        `/rooms/${roomId}/polls`,
        {
          title: title.trim() || defaultTitle,
          mode,
          dates,
          ...(mode === 'time' && {
            startTime,
            endTime,
            minDurationMinutes: minDuration ? Number(minDuration) : null,
          }),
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

      <div className="segmented mode-switch" role="radiogroup" aria-label="투표 방식">
        {[
          { value: 'time', label: '⏰ 시간까지', desc: '회의처럼 몇 시에 할지까지 (3주까지)' },
          { value: 'date', label: '📅 날짜만', desc: '약속처럼 무슨 날인지만 (세 달까지)' },
        ].map((o) => (
          <label key={o.value} className={`segment ${mode === o.value ? 'is-active' : ''}`}>
            <input type="radio" name="poll-mode" value={o.value} checked={mode === o.value} onChange={() => setMode(o.value)} />
            <strong>{o.label}</strong>
            <small>{o.desc}</small>
          </label>
        ))}
      </div>

      <div className="field">
        <span>
          후보 날짜{' '}
          <small className={dates.length > MAX_DATES[mode] ? 'error' : 'muted'}>({dates.length}/{MAX_DATES[mode]})</small>
        </span>
        <MiniCalendar selected={dates} onChange={setDates} maxSelect={MAX_DATES[mode]} monthSelect={mode === 'date'} />
        {dates.length > 0 && (
          <p className="hint">
            {dates.length <= 6
              ? dates.map(formatDate).join(', ')
              : `${formatDate(dates[0])} ~ ${formatDate(dates[dates.length - 1])} 중 ${dates.length}일`}
          </p>
        )}
      </div>

      {mode === 'time' && (
      <>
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
      </>
      )}

      <details className="advanced">
        <summary>추천 조건 (선택)</summary>
        {mode === 'time' && (
        <label className="field">
          <span>최소 연속 시간</span>
          <select value={minDuration} onChange={(e) => setMinDuration(e.target.value)}>
            <option value="">상관없음</option>
            {DURATIONS.map((d) => (
              <option key={d} value={d}>{formatDuration(d)} 이상</option>
            ))}
          </select>
        </label>
        )}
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
