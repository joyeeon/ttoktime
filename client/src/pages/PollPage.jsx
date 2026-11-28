import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { api, roomToken } from '../api/client.js';
import { formatDate, formatRange, POLL_STATUS_LABEL } from '../lib/format.js';
import { buildTimes, respondentIds, summarize } from '../lib/pollGrid.js';
import AvailabilityGrid from '../components/poll/AvailabilityGrid.jsx';
import GroupGrid from '../components/poll/GroupGrid.jsx';
import SlotDetail from '../components/poll/SlotDetail.jsx';
import AdminPanel from '../components/poll/AdminPanel.jsx';

// 다른 사람 응답을 다시 받아오는 간격 (7단계 실시간 기능을 붙이면 없앨 예정)
const REFRESH_MS = 10_000;

export default function PollPage() {
  const { roomId, pollId } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [mine, setMine] = useState({}); // 내 응답 { 칸: 1|2 }
  const [view, setView] = useState('mine'); // 좁은 화면에서 보이는 쪽
  const [selected, setSelected] = useState(null); // 전체 현황에서 고른 칸
  const [saveState, setSaveState] = useState('idle'); // idle | saving | saved | error
  const mineLoaded = useRef(false);
  const mineRef = useRef({}); // 저장할 때 쓸 최신 내 응답 (state 는 다음 렌더링 때 바뀌어서 ref 에도 보관)
  const saveSeq = useRef(0);

  const updateMine = useCallback((next) => {
    mineRef.current = next;
    setMine(next);
  }, []);

  const load = useCallback(async () => {
    try {
      const res = await api.get(`/polls/${pollId}`, { roomId });
      setData(res);
      // 내 응답은 처음 한 번만 서버 값으로 채움 (그 뒤엔 내가 칠한 화면 값이 기준)
      if (!mineLoaded.current) {
        updateMine(res.responses[res.me.id] || {});
        mineLoaded.current = true;
      }
    } catch (err) {
      setError(err);
    }
  }, [roomId, pollId, updateMine]);

  useEffect(() => {
    mineLoaded.current = false;
    load();
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') load();
    }, REFRESH_MS);
    return () => clearInterval(timer);
  }, [load]);

  // 손을 뗄 때마다 저장. 저장이 겹치면 마지막 요청 결과만 화면에 반영
  const save = useCallback(
    async (slots) => {
      const seq = ++saveSeq.current;
      setSaveState('saving');
      try {
        await api.put(`/polls/${pollId}/availability`, { slots }, { roomId });
        if (seq === saveSeq.current) setSaveState('saved');
      } catch (err) {
        if (seq === saveSeq.current) setSaveState('error');
        if (err.status === 409) load(); // 그 사이 방장이 확정/마감함
      }
    },
    [roomId, pollId, load]
  );

  // 그리드 계산 (data 나 내 응답이 바뀔 때만 다시 계산)
  const grid = useMemo(() => {
    if (!data) return null;
    const { poll, members, responses, me } = data;
    const times = buildTimes(poll.startTime, poll.endTime, poll.slotMinutes);
    const summary = summarize({ dates: poll.dates, times, members, responses, mine, meId: me.id });
    const answered = respondentIds({ members, responses, mine, meId: me.id });
    return { times, summary, answered };
  }, [data, mine]);

  if (!roomToken.get(roomId) || error?.status === 401 || error?.status === 403) {
    return <Navigate to={`/r/${roomId}`} replace />;
  }
  if (error) return <p className="error">{error.message}</p>;
  if (!data) return <p className="muted">불러오는 중…</p>;

  const { poll, members, me, requiredMemberIds } = data;
  const editable = poll.status === 'open';
  const confirmed = poll.status === 'confirmed' ? { start: poll.confirmedStart, end: poll.confirmedEnd } : null;

  return (
    <div className="stack poll-page">
      <Link to={`/r/${roomId}`} className="back">‹ 방으로</Link>

      <header className="stack-sm">
        <span className={`badge badge-${poll.status}`}>{POLL_STATUS_LABEL[poll.status]}</span>
        <h1 className="page-title">{poll.title}</h1>
        <p className="muted">
          {poll.dates.map(formatDate).join(', ')} · {poll.startTime}~{poll.endTime}
        </p>
        {confirmed && <p className="confirmed-banner">📌 {formatRange(confirmed.start, confirmed.end)} 로 확정됐어요</p>}
        {poll.status === 'closed' && <p className="muted">마감된 투표예요.</p>}
      </header>

      <div className="respondents">
        {members.map((m) => {
          const done = grid.answered.includes(m.id);
          return (
            <span key={m.id} className={`respondent ${done ? 'done' : ''}`} title={done ? '응답함' : '아직 응답 안 함'}>
              <span className="avatar" style={{ background: m.color }}>{m.nickname.slice(0, 1)}</span>
              {m.nickname}
              {requiredMemberIds.includes(m.id) && <small className="required">필수</small>}
            </span>
          );
        })}
        <small className="muted">{grid.answered.length}/{members.length}명 응답</small>
      </div>

      {/* 좁은 화면: 내 시간 / 전체 현황 전환 */}
      <div className="segmented view-switch">
        <button type="button" className={`segment ${view === 'mine' ? 'is-active' : ''}`} onClick={() => setView('mine')}>내 시간 입력</button>
        <button type="button" className={`segment ${view === 'group' ? 'is-active' : ''}`} onClick={() => setView('group')}>전체 현황</button>
      </div>

      <div className={`poll-columns show-${view}`}>
        <section className="card poll-mine">
          <div className="card-head">
            <h2 className="card-title">{me.nickname}님의 시간</h2>
            <SaveBadge state={saveState} />
          </div>
          {editable ? (
            <p className="hint">
              <span className="legend-swatch yes" /> 되는 시간을 드래그해서 칠하세요. 칠한 칸에서 다시 드래그하면 지워져요.
            </p>
          ) : (
            <p className="hint">{poll.status === 'confirmed' ? '확정된 투표라 더 이상 바꿀 수 없어요.' : '마감된 투표예요.'}</p>
          )}
          <AvailabilityGrid
            dates={poll.dates}
            times={grid.times}
            slotMinutes={poll.slotMinutes}
            value={mine}
            onChange={updateMine}
            onCommit={() => save(mineRef.current)}
            brush={2}
            disabled={!editable}
          />
        </section>

        <section className="card poll-group">
          <div className="card-head">
            <h2 className="card-title">전체 현황</h2>
            <span className="legend">
              <i className="legend-swatch low" />적음 <i className="legend-swatch high" />많음
            </span>
          </div>
          <GroupGrid
            dates={poll.dates}
            times={grid.times}
            slotMinutes={poll.slotMinutes}
            summary={grid.summary}
            total={members.length}
            selected={selected}
            confirmed={confirmed}
            onSelect={setSelected}
          />
          <SlotDetail slot={selected} slotMinutes={poll.slotMinutes} summary={grid.summary} members={members} />
        </section>
      </div>

      {me.role === 'admin' && <AdminPanel roomId={roomId} poll={poll} selected={selected} onChanged={load} />}
    </div>
  );
}

function SaveBadge({ state }) {
  if (state === 'saving') return <small className="muted">저장 중…</small>;
  if (state === 'saved') return <small className="success">저장됨</small>;
  if (state === 'error') return <small className="error">저장 실패</small>;
  return null;
}
