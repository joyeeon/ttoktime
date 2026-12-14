/* [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { api } from '../../api/client.js';
import { formatPollDates, formatRange, POLL_STATUS_LABEL } from '../../lib/format.js';
import { buildTimes, respondentIds, summarize } from '../../lib/pollGrid.js';
import AvailabilityGrid from './AvailabilityGrid.jsx';
import GroupGrid from './GroupGrid.jsx';
import DateGrid from './DateGrid.jsx';
import SlotDetail from './SlotDetail.jsx';
import AdminPanel from './AdminPanel.jsx';
import RecommendationList from './RecommendationList.jsx';
import { usePollRealtime } from '../../hooks/useRealtime.js';
import { avatarStyle } from '../../lib/avatar.js';
import { googleAddUrl } from '../../lib/calendar.js';
import { MemoDatesContext } from '../../lib/memoContext.js';
import { MemoBoard } from './Memos.jsx';

// 실시간 연결이 끊겼을 때만 쓰는 대체 새로고침 간격
//[본인 설명] 투표 화면 전체를 담당하는 컴포넌트. 투표 페이지와 방 홈의 고정 투표(embedded)가 같이 쓴다.
//[본인 설명] 실시간 연결이 끊겼을 때 대신 새로고침하는 간격 (10초)
const FALLBACK_REFRESH_MS = 10_000;

/**
 * 일정 투표 한 개의 전체 화면 (추천, 내 시간 칠하기, 전체 현황, 방장 메뉴)
 * - 투표 화면(PollPage)과 방 홈의 "고정한 투표"(FeaturedPoll) 가 같이 씀
 * - embedded = true (방 홈에 들어갈 때): 제목을 작게, 방장 메뉴 숨김,
 *   확정된 투표는 내 시간 없이 전체 현황만
 * - headerExtra: 제목 옆에 붙일 버튼 (고정 버튼, 크게 보기 등)
 */
export default function PollBoard({ roomId, pollId, embedded = false, headerExtra = null, onDeleted }) {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [notice, setNotice] = useState(null); // 잠깐 떴다 사라지는 알림
  const [error, setError] = useState(null);
  const [mine, setMine] = useState({}); // 내 응답 { 칸: 1|2 }
  const [view, setView] = useState('mine'); // 좁은 화면에서 보이는 쪽
  const [selected, setSelected] = useState(null); // 전체 현황에서 고른 칸
  const [saveState, setSaveState] = useState('idle'); // idle | saving | saved | error
  const mineLoaded = useRef(false);
  const mineRef = useRef({}); // 저장할 때 쓸 최신 내 응답 (state 는 다음 렌더링 때 바뀌어서 ref 에도 보관)
  const saveSeq = useRef(0);
  const [recos, setRecos] = useState(null); // 스마트 추천 결과
  const [recoVersion, setRecoVersion] = useState(0); // 응답이 바뀔 때마다 +1 → 추천 다시 계산
  const [confirming, setConfirming] = useState(false);
  const dataRef = useRef(null); // 실시간 이벤트 처리할 때 최신 data 를 보기 위해
  const [memos, setMemos] = useState([]); // 날짜별 메모
  const [tab, setTab] = useState('calendar'); // calendar = 달력(칠하기/현황) / memo = 메모 모아보기
  const noticeTimer = useRef(null);

  //[본인 설명] 내 응답은 state(화면 그리기용)와 ref(최신 값을 바로 읽기용) 두 곳에 같이 저장한다. 저장 함수가 항상 최신 값을 보내게 하려고 ref도 쓴다.
  const updateMine = useCallback((next) => {
    mineRef.current = next;
    setMine(next);
  }, []);

  //[본인 설명] 투표 정보, 멤버, 모든 응답을 서버에서 받는다. 내 응답은 처음 한 번만 서버 값으로 채우고, 그 뒤엔 내가 칠한 화면 값을 기준으로 한다.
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
    dataRef.current = data;
  }, [data]);

  // 메모 받아오기 (처음 + 누가 메모를 쓰거나 지울 때마다)
  //[본인 설명] 날짜별 메모 받아오기, 쓰기, 지우기. 쓰거나 지우면 목록을 다시 받는다.
  const loadMemos = useCallback(async () => {
    try {
      const res = await api.get(`/polls/${pollId}/memos`, { roomId });
      setMemos(res.memos);
    } catch {
      /* 메모는 부가 기능이라 실패해도 화면은 그대로 */
    }
  }, [roomId, pollId]);
  useEffect(() => {
    loadMemos();
  }, [loadMemos]);
  const addMemo = async (date, content) => {
    await api.post(`/polls/${pollId}/memos`, { date, content }, { roomId });
    await loadMemos();
  };
  const deleteMemo = async (memoId) => {
    if (!window.confirm('이 메모를 지울까요?')) return;
    try {
      await api.delete(`/polls/${pollId}/memos/${memoId}`, { roomId });
      await loadMemos();
    } catch (err) {
      showNotice(err.message);
    }
  };

  const showNotice = useCallback((text) => {
    setNotice(text);
    clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(null), 4000);
  }, []);
  useEffect(() => () => clearTimeout(noticeTimer.current), []);

  // ── 실시간 ──────────────────────────────
  /*
  [본인 설명] 실시간 이벤트 처리.
  onAvailability: 다른 사람이 칠하면 그 사람 응답만 바꾼다. 내 응답은 화면 값이 기준이라 무시한다. 모르는 멤버면 방금 들어온 사람이라 전체를 다시 받는다.
  onPollUpdated: 방장이 확정/다시 열기/마감하면 상태를 바꾸고 알림을 띄운다.
  onPollDeleted: 투표가 삭제되면 방 화면으로 보낸다.
  onMemoChanged: 메모가 바뀌면 메모를 다시 받는다.
  */
  const { connected, viewers } = usePollRealtime(roomId, pollId, {
    // 다른 사람이 시간을 칠함 → 그 사람 응답만 교체
    onAvailability: ({ memberId, slots }) => {
      const current = dataRef.current;
      if (!current || memberId === current.me.id) return; // 내 응답은 내 화면 값이 기준
      if (!current.members.some((m) => m.id === memberId)) {
        load(); // 방금 새로 들어온 멤버 → 멤버 목록부터 다시 받기
        return;
      }
      setData((d) => ({ ...d, responses: { ...d.responses, [memberId]: slots } }));
      setRecoVersion((n) => n + 1);
    },
    // 방장이 확정 / 다시 열기 / 마감
    onPollUpdated: (poll) => {
      const prev = dataRef.current?.poll;
      setData((d) => (d ? { ...d, poll } : d));
      setRecoVersion((n) => n + 1);
      if (prev && prev.status !== poll.status) {
        if (poll.status === 'confirmed') showNotice(`📌 ${formatRange(poll.confirmedStart, poll.confirmedEnd)} 로 확정됐어요`);
        else if (poll.status === 'open') showNotice('투표가 다시 열렸어요. 시간을 바꿀 수 있어요.');
        else showNotice('투표가 마감됐어요.');
      }
    },
    onPollDeleted: () => (embedded ? onDeleted?.() : navigate(`/r/${roomId}`, { replace: true })),
    onMemoChanged: () => loadMemos(), // 다른 사람이 메모를 쓰거나 지움
  });

  //[본인 설명] 실시간이 끊겼다가 다시 연결되면 전체를 다시 받아서, 끊겨 있던 동안 놓친 변경도 반영한다.
  // 처음 들어올 때 + 실시간 연결이 (다시) 될 때 전체를 받아옴 → 끊겨 있던 동안 놓친 변경도 반영
  useEffect(() => {
    mineLoaded.current = false;
    load();
  }, [load]);
  useEffect(() => {
    if (connected) {
      load();
      loadMemos(); // 끊겨 있던 동안 바뀐 메모도 다시
    }
  }, [connected, load, loadMemos]);

  //[본인 설명] 연결이 안 될 때만 10초마다 새로고침한다. 화면이 안 보이는 탭이면 요청하지 않는다.
  // 실시간 연결이 안 될 때만 10초마다 새로고침 (대체 수단)
  useEffect(() => {
    if (connected) return undefined;
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') load();
    }, FALLBACK_REFRESH_MS);
    return () => clearInterval(timer);
  }, [connected, load]);

  // 손을 뗄 때마다 저장. 저장이 겹치면 마지막 요청 결과만 화면에 반영
  /*
  [본인 설명] 손을 뗄 때마다 내 응답 전체를 저장한다.
  saveSeq 번호로 저장이 겹쳐도 마지막 요청의 결과만 화면에 표시한다. (먼저 보낸 요청이 늦게 돌아와도 '저장됨'이 잘못 뜨지 않게)
  409면 그 사이 방장이 확정/마감한 거라 다시 받는다.
  */
  const save = useCallback(
    async (slots) => {
      const seq = ++saveSeq.current;
      setSaveState('saving');
      try {
        await api.put(`/polls/${pollId}/availability`, { slots }, { roomId });
        if (seq === saveSeq.current) setSaveState('saved');
        setRecoVersion((n) => n + 1); // 내 응답이 바뀌었으니 추천도 다시
      } catch (err) {
        if (seq === saveSeq.current) setSaveState('error');
        if (err.status === 409) load(); // 그 사이 방장이 확정/마감함
      }
    },
    [roomId, pollId, load]
  );

  //[본인 설명] 응답이 바뀔 때마다 추천을 다시 받는다. 여러 사람이 연달아 칠해도 0.4초 모았다가 한 번만 요청한다(디바운스). 타이머가 다시 걸리면 이전 타이머는 취소된다.
  // 추천 다시 받기. 여러 사람이 연달아 칠해도 요청이 몰리지 않게 0.4초 모았다가 한 번만
  useEffect(() => {
    const timer = setTimeout(() => {
      api
        .get(`/polls/${pollId}/recommendations`, { roomId })
        .then(setRecos)
        .catch(() => {}); // 추천은 부가 기능이라 실패해도 화면은 그대로
    }, recoVersion === 0 ? 0 : 400);
    return () => clearTimeout(timer);
  }, [roomId, pollId, recoVersion]);

  // 추천 항목의 "확정" 버튼 (방장)
  async function confirmRecommendation(r) {
    setConfirming(true);
    try {
      await api.post(`/polls/${pollId}/confirm`, { start: r.start, end: r.end }, { roomId });
      await load();
    } catch (err) {
      showNotice(err.message);
    } finally {
      setConfirming(false);
    }
  }

  // 그리드 계산 (data 나 내 응답이 바뀔 때만 다시 계산)
  //[본인 설명] 시간표 줄(times), 칸별 가능한 사람(summary), 응답한 사람을 계산한다. useMemo로 data나 내 응답이 바뀔 때만 다시 계산한다.
  const grid = useMemo(() => {
    if (!data) return null;
    const { poll, members, responses, me } = data;
    const times = buildTimes(poll.startTime, poll.endTime, poll.slotMinutes);
    const summary = summarize({ dates: poll.dates, times, members, responses, mine, meId: me.id });
    const answered = respondentIds({ members, responses, mine, meId: me.id });
    return { times, summary, answered };
  }, [data, mine]);
  const memoDates = useMemo(() => new Set(memos.map((m) => m.date)), [memos]); // 달력에 점 찍을 날짜

  //[본인 설명] 토큰이 없거나 다른 방이면 입장 화면으로 보낸다.
  if (error?.status === 401 || error?.status === 403) {
    return embedded ? null : <Navigate to={`/r/${roomId}`} replace />;
  }
  if (error) return <p className="error">{error.message}</p>;
  if (!data) return <p className="muted">불러오는 중…</p>;

  const { poll, members, me, requiredMemberIds } = data;
  const editable = poll.status === 'open';
  const confirmed = poll.status === 'confirmed' ? { start: poll.confirmedStart, end: poll.confirmedEnd } : null;
  const groupOnly = embedded && poll.status !== 'open'; // 방 홈에서 확정/마감된 투표는 전체 현황만
  const dateMode = poll.mode === 'date'; // 날짜만 투표 → 달력 모양 그리드

  return (
    <div className={`stack poll-page ${embedded ? 'is-embedded' : ''}`}>
      <header className="stack-sm poll-head">
        <div className="poll-head-row">
          <span className={`badge badge-${poll.status}`}>{POLL_STATUS_LABEL[poll.status]}</span>
          {headerExtra}
        </div>
        {embedded ? (
          <h2 className="page-title">
            <Link to={`/r/${roomId}/p/${poll.id}`} className="plain-link">{poll.title}</Link>
          </h2>
        ) : (
          <h1 className="page-title">{poll.title}</h1>
        )}
        <p className="muted">{formatPollDates(poll)}</p>
        {confirmed && (
          <div className="confirmed-row">
            <p className="confirmed-banner">📌 {formatRange(confirmed.start, confirmed.end)} 로 확정됐어요</p>
            <a
              className="gcal-btn"
              href={googleAddUrl({ title: poll.title, start: confirmed.start, end: confirmed.end, details: `똑타임 일정\n${window.location.origin}/r/${roomId}/p/${poll.id}` })}
              target="_blank"
              rel="noreferrer"
            >
              ＋ 구글 캘린더에 추가
            </a>
          </div>
        )}
        {poll.status === 'closed' && <p className="muted">마감된 투표예요.</p>}
      </header>

      <div className="live-bar" aria-live="polite">
        <span className={`live-dot ${connected ? 'on' : ''}`} aria-hidden />
        {connected ? (
          <span>
            지금 <strong>{viewers.length}명</strong> 보는 중
            {viewers.length > 0 && <span className="muted"> · {viewers.map((v) => v.nickname).join(', ')}</span>}
          </span>
        ) : (
          <span className="muted">실시간 연결 중… (연결 전에는 10초마다 새로고침해요)</span>
        )}
      </div>

      <div className="respondents">
        {members.map((m) => {
          const done = grid.answered.includes(m.id);
          const viewing = viewers.some((v) => v.id === m.id);
          return (
            <span key={m.id} className={`respondent ${done ? 'done' : ''} ${viewing ? 'is-viewing' : ''}`} title={`${done ? '응답함' : '아직 응답 안 함'}${viewing ? ' · 보는 중' : ''}`}>
              <span className="avatar" style={avatarStyle(m)}>{m.nickname.slice(0, 1)}</span>
              {m.nickname}
              {requiredMemberIds.includes(m.id) && <small className="required">필수</small>}
            </span>
          );
        })}
        <small className="muted">{grid.answered.length}/{members.length}명 응답</small>
      </div>

      {!groupOnly && (
      <section className="card">
        <div className="card-head">
          <h2 className="card-title">✨ {dateMode ? '추천 날짜' : '추천 시간'}</h2>
          <small className="muted">많이 모이는 순</small>
        </div>
        <RecommendationList
          data={recos}
          members={members}
          isAdmin={me.role === 'admin'}
          canConfirm={editable}
          busy={confirming}
          dateMode={dateMode}
          onSelect={(slot) => {
            setSelected(slot);
            setView('group'); // 폰에서는 전체 현황으로 넘어가서 보여주기
          }}
          onConfirm={confirmRecommendation}
        />
      </section>
      )}

      {/* 달력 / 메모 모아보기 탭 */}
      <div className="board-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'calendar'} className={`board-tab ${tab === 'calendar' ? 'is-active' : ''}`} onClick={() => setTab('calendar')}>
          📅 달력
        </button>
        <button type="button" role="tab" aria-selected={tab === 'memo'} className={`board-tab ${tab === 'memo' ? 'is-active' : ''}`} onClick={() => setTab('memo')}>
          📝 메모 모아보기{memos.length > 0 && <span className="tab-count">{memos.length}</span>}
        </button>
      </div>

      {tab === 'memo' ? (
        <MemoBoard
          dates={poll.dates}
          memos={memos}
          me={me}
          defaultDate={selected?.slice(0, 10)}
          onAdd={addMemo}
          onDelete={deleteMemo}
          onPickDate={(date) => {
            // 달력으로 돌아가서 그 날짜를 전체 현황에서 선택 (아래에 그날 메모가 보임)
            setTab('calendar');
            setSelected(`${date}T${poll.startTime}`);
            setView('group');
          }}
        />
      ) : (
      <MemoDatesContext.Provider value={memoDates}>
      {/* 좁은 화면: 내 시간 / 전체 현황 전환 */}
      {!groupOnly && (
        <div className="segmented view-switch">
          <button type="button" className={`segment ${view === 'mine' ? 'is-active' : ''}`} onClick={() => setView('mine')}>{dateMode ? '내 날짜 입력' : '내 시간 입력'}</button>
          <button type="button" className={`segment ${view === 'group' ? 'is-active' : ''}`} onClick={() => setView('group')}>전체 현황</button>
        </div>
      )}

      <div className={`poll-columns ${groupOnly ? 'group-only' : `show-${view}`}`}>
        {!groupOnly && (
        <section className="card poll-mine">
          <div className="card-head">
            <h2 className="card-title">{me.nickname}님의 {dateMode ? '날짜' : '시간'}</h2>
            <SaveBadge state={saveState} />
          </div>
          {editable ? (
            <p className="hint">
              <span className="legend-swatch yes" />{' '}
              {dateMode
                ? '되는 날을 누르거나 드래그해서 칠하세요. 칠한 날을 다시 누르면 지워져요.'
                : '되는 시간을 드래그해서 칠하세요. 칠한 칸에서 다시 드래그하면 지워져요.'}
            </p>
          ) : (
            <p className="hint">{poll.status === 'confirmed' ? '확정된 투표라 더 이상 바꿀 수 없어요.' : '마감된 투표예요.'}</p>
          )}
          {dateMode ? (
            <DateGrid
              mode="edit"
              dates={poll.dates}
              value={mine}
              onChange={updateMine}
              onCommit={() => save(mineRef.current)}
              disabled={!editable}
            />
          ) : (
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
          )}
        </section>
        )}

        <section className="card poll-group">
          <div className="card-head">
            <h2 className="card-title">전체 현황</h2>
            <span className="legend">
              <i className="legend-swatch low" />적음 <i className="legend-swatch high" />많음
            </span>
          </div>
          {dateMode ? (
            <DateGrid
              mode="group"
              dates={poll.dates}
              summary={grid.summary}
              total={members.length}
              selected={selected}
              confirmed={confirmed}
              onSelect={setSelected}
            />
          ) : (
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
          )}
          <SlotDetail
            slot={selected}
            slotMinutes={poll.slotMinutes}
            summary={grid.summary}
            members={members}
            memo={{ memos, me, onAdd: addMemo, onDelete: deleteMemo }}
          />
        </section>
      </div>
      </MemoDatesContext.Provider>
      )}

      {!embedded && me.role === 'admin' && <AdminPanel roomId={roomId} poll={poll} selected={selected} onChanged={load} />}

      {notice && (
        <div className="toast" role="status">
          {notice}
        </div>
      )}
    </div>
  );
}

function SaveBadge({ state }) {
  if (state === 'saving') return <small className="muted">저장 중…</small>;
  if (state === 'saved') return <small className="success">저장됨</small>;
  if (state === 'error') return <small className="error">저장 실패</small>;
  return null;
}
