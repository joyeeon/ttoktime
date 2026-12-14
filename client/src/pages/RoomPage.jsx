/* [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함 */
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, roomToken } from '../api/client.js';
import { saveRecentRoom, removeRecentRoom } from '../lib/recentRooms.js';
import JoinForm from '../components/JoinForm.jsx';
import RoomDashboard from '../components/room/RoomDashboard.jsx';
import { useRoomEvents } from '../hooks/useRealtime.js';
import { closeRoomSocket } from '../lib/socket.js';

// 방 화면: 토큰이 있으면 대시보드, 없거나 만료됐으면 입장 화면
// state.status: loading → join | ready | notfound | error
//[본인 설명] 방 화면. 토큰이 있으면 방 정보를 받아 대시보드를 보여주고, 없거나(401/403) 만료됐으면 입장 폼을, 없는 방(404)이면 안내를 보여준다.
export default function RoomPage() {
  const { roomId } = useParams();
  const navigate = useNavigate();
  const [state, setState] = useState({ status: 'loading' });

  const load = useCallback(async () => {
    // 1) 토큰이 없으면 공개 정보만 받아서 입장 화면
    if (!roomToken.get(roomId)) {
      try {
        const publicInfo = await api.get(`/rooms/${roomId}/public`);
        setState({ status: 'join', publicInfo });
      } catch (err) {
        setState(err.status === 404 ? { status: 'notfound' } : { status: 'error', message: err.message });
      }
      return;
    }

    // 2) 토큰이 있으면 방 정보
    try {
      const data = await api.get(`/rooms/${roomId}`, { roomId });
      setState({ status: 'ready', data });
      saveRecentRoom({ id: roomId, name: data.room.name, nickname: data.me.nickname });
    } catch (err) {
      if (err.status === 401 || err.status === 403) {
        // 토큰 만료 / 내보내짐 → 토큰 지우고 입장 화면으로
        roomToken.remove(roomId);
        return load();
      }
      if (err.status === 404) {
        roomToken.remove(roomId);
        removeRecentRoom(roomId);
        setState({ status: 'notfound' });
        return;
      }
      setState({ status: 'error', message: err.message });
    }
  }, [roomId]);

  useEffect(() => {
    setState({ status: 'loading' });
    load();
  }, [load]);

  // 방장이 방을 삭제하면 (다른 사람 화면에서도) 바로 "방을 찾을 수 없어요"
  useRoomEvents(state.status === 'ready' ? roomId : null, {
    'room:updated': () => load(), // 방장이 설정(이름, 탭, 노션)을 바꾸면 모두의 화면 갱신
    'room:deleted': () => {
      roomToken.remove(roomId);
      removeRecentRoom(roomId);
      closeRoomSocket(roomId);
      setState({ status: 'notfound' });
    },
  });

  //[본인 설명] 입장에 성공하면 토큰을 저장하고 방 정보를 다시 받는다.
  function handleJoined({ token }) {
    roomToken.set(roomId, token);
    load();
  }

  //[본인 설명] 나가기: 이 방의 토큰과 실시간 연결을 지우고 홈으로 간다.
  function handleLeave() {
    if (!window.confirm('이 기기에서 방을 나갈까요? 같은 닉네임과 비밀번호로 다시 들어올 수 있어요.')) return;
    closeRoomSocket(roomId);
    roomToken.remove(roomId);
    removeRecentRoom(roomId);
    navigate('/');
  }

  if (state.status === 'loading') return <p className="muted">불러오는 중…</p>;
  if (state.status === 'notfound') {
    return (
      <section className="card">
        <h1 className="page-title">방을 찾을 수 없어요</h1>
        <p className="muted">링크가 잘못됐거나 방이 삭제됐어요.</p>
        <Link to="/" className="btn btn-primary">새 방 만들기</Link>
      </section>
    );
  }
  if (state.status === 'error') return <p className="error">{state.message}</p>;
  if (state.status === 'join') return <JoinForm publicInfo={state.publicInfo} onJoined={handleJoined} />;

  return <RoomDashboard roomId={roomId} data={state.data} onReload={load} onLeave={handleLeave} />;
}
