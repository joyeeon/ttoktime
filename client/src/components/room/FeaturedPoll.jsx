/* [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함 */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api/client.js';
import PollBoard from '../poll/PollBoard.jsx';

/**
 * 방 홈의 큰 투표: 방장이 투표 목록에서 📌 고정한 투표 하나 (고정 없으면 안 보임)
 * 들어가지 않아도 바로 시간 칠하기 + 전체 현황 (확정된 투표는 전체 현황만)
 */
//[본인 설명] 방 홈 위쪽에 크게 보이는 고정 투표. 들어가지 않아도 바로 칠하고 현황을 볼 수 있게 PollBoard를 embedded로 넣는다.
export default function FeaturedPoll({ roomId, featured, me, onChanged }) {
  const [busy, setBusy] = useState(false);
  if (!featured) return null;

  const isAdmin = me.role === 'admin';

  async function togglePin() {
    setBusy(true);
    try {
      await api.patch(`/rooms/${roomId}`, { pinnedPollId: null }, { roomId });
      await onChanged();
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="featured-poll">
      <PollBoard
        key={featured.pollId} // 다른 투표가 올라오면 새로 시작
        roomId={roomId}
        pollId={featured.pollId}
        embedded
        onDeleted={onChanged}
        headerExtra={
          <span className="featured-tools">
            <span className="featured-label">📌 고정된 투표</span>
            {isAdmin && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={togglePin} disabled={busy}>
                고정 해제
              </button>
            )}
            <Link to={`/r/${roomId}/p/${featured.pollId}`} className="btn btn-ghost btn-sm">크게 보기 ›</Link>
          </span>
        }
      />
    </section>
  );
}
