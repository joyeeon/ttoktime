/* [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함 */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api/client.js';
import { formatPollDates, formatRange, POLL_STATUS_LABEL } from '../../lib/format.js';
import CreatePollForm from '../CreatePollForm.jsx';
import CalendarSubscribe from './CalendarSubscribe.jsx';
import { googleAddUrl } from '../../lib/calendar.js';
import { useRoomEvents } from '../../hooks/useRealtime.js';

//[본인 설명] 방 화면의 일정 부분. 다가오는 확정 일정, 일정 투표 목록, 새 투표 만들기, 고정 버튼, 캘린더 구독을 보여준다.
export default function ScheduleTab({ roomId, data, onRoomChanged }) {
  const [polls, setPolls] = useState(null);
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);
  const [pinBusy, setPinBusy] = useState(false);
  const [calOpen, setCalOpen] = useState(false); // 📅 캘린더 구독 안내 열기
  const isAdmin = data.me.role === 'admin';
  const pinnedId = data.room.pinnedPollId ?? null;

  // 📌 버튼: 이 투표를 방 홈 큰 영역에 고정 (이미 고정된 걸 누르면 해제). 고정은 방에 하나만
  //[본인 설명] 방장이 목록에서 투표를 고정/해제한다. 고정은 방에 하나만이라 다른 걸 고정하면 이전 고정은 풀린다.
  async function togglePin(pollId) {
    setPinBusy(true);
    try {
      await api.patch(`/rooms/${roomId}`, { pinnedPollId: pinnedId === pollId ? null : pollId }, { roomId });
      await onRoomChanged?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setPinBusy(false);
    }
  }

  const [version, setVersion] = useState(0); // 실시간 이벤트가 오면 +1 → 목록 다시 받기

  useEffect(() => {
    let cancelled = false; // 화면을 떠난 뒤 응답이 오면 무시
    api
      .get(`/rooms/${roomId}/polls`, { roomId })
      .then((res) => !cancelled && setPolls(res.polls))
      .catch((err) => !cancelled && setError(err.message));
    return () => {
      cancelled = true;
    };
  }, [roomId, version]);

  // 다른 사람이 투표를 만들거나 확정/삭제하면 목록 새로고침 (다가오는 일정은 onRoomChanged 로 방 정보 갱신)
  //[본인 설명] 다른 사람이 투표를 만들거나 확정/삭제하면 실시간 이벤트로 목록을 다시 받는다.
  const refresh = () => {
    setVersion((n) => n + 1);
    onRoomChanged?.();
  };
  useRoomEvents(roomId, { 'poll:created': refresh, 'poll:updated': refresh, 'poll:deleted': refresh });

  if (creating) {
    // 기본 제목: 이 방의 몇 번째 투표인지 ("1차 일정"). 누르면 바로 고칠 수 있음
    const defaultTitle = `${(polls?.length ?? 0) + 1}차 일정`;
    return <CreatePollForm roomId={roomId} members={data.members} defaultTitle={defaultTitle} onCancel={() => setCreating(false)} />;
  }

  return (
    <div className="stack">
      {data.upcoming.length > 0 && (
        <section className="card">
          <h2 className="card-title">다가오는 일정</h2>
          <ul className="list">
            {data.upcoming.map((u) => (
              <li key={u.pollId} className="list-row">
                <Link to={`/r/${roomId}/p/${u.pollId}`} className="list-item">
                  <span className="dot dot-confirmed" aria-hidden />
                  <strong className="grow">{u.title}</strong>
                  <span className="confirmed-date">{formatRange(u.start, u.end)}</span>
                </Link>
                <a
                  className="gcal-btn"
                  href={googleAddUrl({ title: u.title, start: u.start, end: u.end, details: `${data.room.name} · 똑타임\n${window.location.origin}/r/${roomId}/p/${u.pollId}` })}
                  target="_blank"
                  rel="noreferrer"
                  title="구글 캘린더에 이 일정 추가"
                >
                  ＋<span className="pin-text"> 구글 캘린더</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="card">
        <div className="card-head">
          <h2 className="card-title">일정 투표</h2>
          <span className="actions">
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setCalOpen((v) => !v)} aria-expanded={calOpen} aria-controls="cal-sub" title="캘린더 구독">
              📅<span className="pin-text"> 캘린더 구독</span>
            </button>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setCreating(true)}>+ 새 투표</button>
          </span>
        </div>
        {calOpen && <CalendarSubscribe roomId={roomId} calendarPath={data.calendarPath} isAdmin={isAdmin} onChanged={onRoomChanged} />}

        {error && <p className="error">{error}</p>}
        {!polls && !error && <p className="muted">불러오는 중…</p>}
        {polls?.length === 0 && <p className="empty">아직 투표가 없어요. 첫 일정 투표를 만들어 보세요.</p>}
        {polls?.length > 0 && (
          <ul className="list">
            {/* 고정된 투표를 맨 위로 */}
            {[...polls].sort((a, b) => (b.id === pinnedId) - (a.id === pinnedId)).map((p) => (
              <li key={p.id} className={`list-row ${p.id === pinnedId ? 'is-pinned' : ''}`}>
                <Link to={`/r/${roomId}/p/${p.id}`} className="list-item">
                  <span className={`badge badge-${p.status}`}>{POLL_STATUS_LABEL[p.status]}</span>
                  <span className="grow">
                    <strong>{p.title}</strong>
                    {p.status === 'confirmed' ? (
                      <small className="block confirmed-date">📌 {formatRange(p.confirmedStart, p.confirmedEnd)}</small>
                    ) : (
                      <small className="muted block">
                        {formatPollDates(p)}
                      </small>
                    )}
                  </span>
                  <small className="muted">{p.respondentCount}/{data.members.length}명 응답</small>
                  {!isAdmin && p.id === pinnedId && <span className="badge" title="방 홈 위에 크게 보여요">📌 고정</span>}
                </Link>
                {isAdmin && (
                  <button
                    type="button"
                    className={`pin-btn ${p.id === pinnedId ? 'is-on' : ''}`}
                    onClick={() => togglePin(p.id)}
                    disabled={pinBusy}
                    aria-pressed={p.id === pinnedId}
                    title={p.id === pinnedId ? '고정 해제' : '방 홈 위에 크게 고정'}
                  >
                    📌<span className="pin-text">{p.id === pinnedId ? '고정됨' : '고정'}</span>
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
