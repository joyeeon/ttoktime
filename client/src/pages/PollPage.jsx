/* [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함 */
import { Link, Navigate, useParams } from 'react-router-dom';
import { roomToken } from '../api/client.js';
import PollBoard from '../components/poll/PollBoard.jsx';

// 일정 투표 화면 (/r/:roomId/p/:pollId)
// 실제 내용은 PollBoard 컴포넌트. 방 홈의 "고정된 투표" 에서도 같은 컴포넌트를 씀
//[본인 설명] 투표 화면. 주소에서 방 ID와 투표 ID를 꺼내 PollBoard에 넘기기만 한다.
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
