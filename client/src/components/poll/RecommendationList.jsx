/* [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함 */
import { formatDuration, formatRange } from '../../lib/format.js';

/**
 * 스마트 추천 목록
 * - 누구나: 순위, 시간, 참석 인원, 못 오는 사람
 * - 방장: "이 시간으로 확정" 버튼
 * - 항목을 누르면 전체 현황에서 그 시간이 선택됨 (onSelect)
 */
//[본인 설명] 서버가 계산한 추천 목록을 보여준다. 항목을 누르면 현황에서 그 시간이 선택되고, 방장은 바로 확정할 수 있다. 못 오는 사람과 조건도 같이 보여준다.
export default function RecommendationList({ data, members, isAdmin, canConfirm, onSelect, onConfirm, busy, dateMode = false }) {
  if (!data) return <p className="muted">추천을 계산하는 중…</p>;

  const nameOf = (id) => members.find((m) => m.id === id)?.nickname ?? '?';
  const { conditions, recommendations, respondentCount } = data;

  return (
    <div className="stack-sm reco">
      <p className="hint">
        {dateMode ? '날짜만 투표 · 많이 되는 날 순' : `조건: ${formatDuration(conditions.minDurationMinutes)} 이상 연속`}
        {conditions.requiredMemberIds.length > 0 && ` · 꼭 와야 하는 사람: ${conditions.requiredMemberIds.map(nameOf).join(', ')}`}
      </p>

      {respondentCount === 0 && <p className="empty">아직 응답한 사람이 없어요. {dateMode ? '날짜' : '시간'}을 칠하면 여기에 추천이 떠요.</p>}
      {respondentCount > 0 && recommendations.length === 0 && (
        <p className="empty">
          {dateMode
            ? '조건에 맞는 날이 없어요. 꼭 와야 하는 사람이 되는 날이 없어요.'
            : `조건에 맞는 시간이 없어요. 꼭 와야 하는 사람이 되는 시간이 ${formatDuration(conditions.minDurationMinutes)} 이상 이어지지 않아요.`}
        </p>
      )}

      <ol className="reco-list">
        {recommendations.map((r, i) => {
          const everyone = r.count === r.total;
          return (
            <li key={r.start} className={`reco-item ${i === 0 ? 'is-best' : ''}`}>
              <button type="button" className="reco-main" onClick={() => onSelect(r.start)}>
                <span className="reco-rank">{i + 1}</span>
                <span className="grow">
                  <strong>{formatRange(r.start, r.end)}</strong>
                  {!dateMode && <small className="muted"> · {formatDuration(r.durationMinutes)}</small>}
                  <span className="reco-people">
                    <span className={`reco-count ${everyone ? 'all' : ''}`}>
                      {everyone ? '전원 가능' : `${r.count}/${r.total}명`}
                    </span>
                    {!everyone && <small className="muted"> 못 오는 사람: {r.missingIds.map(nameOf).join(', ')}</small>}
                  </span>
                </span>
              </button>
              {isAdmin && canConfirm && (
                <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => onConfirm(r)}>
                  확정
                </button>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
