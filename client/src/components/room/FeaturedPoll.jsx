import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api/client.js';
import PollBoard from '../poll/PollBoard.jsx';

/**
 * 방 홈의 큰 투표: 방장이 고정한 투표, 없으면 가장 가까운 투표
 * 들어가지 않아도 바로 시간 칠하기 + 전체 현황 (확정된 투표는 전체 현황만)
 */
export default function FeaturedPoll({ roomId, featured, me, onChanged }) {
  const [busy, setBusy] = useState(false);
  if (!featured) return null;

  const pinned = featured.reason === 'pinned';
  const isAdmin = me.role === 'admin';

  async function togglePin() {
    setBusy(true);
    try {
      await api.patch(`/rooms/${roomId}`, { pinnedPollId: pinned ? null : featured.pollId }, { roomId });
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
            <span className="featured-label">{pinned ? '📌 고정된 투표' : '⏰ 가장 가까운 투표'}</span>
            {isAdmin && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={togglePin} disabled={busy}>
                {pinned ? '고정 해제' : '📌 고정'}
              </button>
            )}
            <Link to={`/r/${roomId}/p/${featured.pollId}`} className="btn btn-ghost btn-sm">크게 보기 ›</Link>
          </span>
        }
      />
    </section>
  );
}
