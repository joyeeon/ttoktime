import { Link, Navigate, useParams } from 'react-router-dom';
import { roomToken } from '../api/client.js';
import PollBoard from '../components/poll/PollBoard.jsx';

// 일정 투표 화면 (/r/:roomId/p/:pollId)
// 실제 내용은 PollBoard 컴포넌트. 방 홈의 "고정된 투표" 에서도 같은 컴포넌트를 씀
export default function PollPage() {
  const { roomId, pollId } = useParams();

  // 입장 안 했으면 → 방 입장 화면으로
  if (!roomToken.get(roomId)) return <Navigate to={`/r/${roomId}`} replace />;

  return (
    <div className="stack">
      <Link to={`/r/${roomId}`} className="back">‹ 방으로</Link>
      {/* key: 다른 투표로 이동하면 상태를 새로 시작 */}
      <PollBoard key={pollId} roomId={roomId} pollId={pollId} />
    </div>
  );
}
