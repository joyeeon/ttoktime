/* [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함 */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { getRecentRooms } from '../lib/recentRooms.js';

//[본인 설명] 이 브라우저에서 최근 들어간 방 목록. 누르면 바로 그 방으로 간다. 방에서 '나가기'를 하면 목록에서도 빠진다.
export default function RecentRooms() {
  // useState 의 초기값 함수: 처음 그릴 때 한 번만 localStorage 를 읽음
  const [rooms] = useState(getRecentRooms);
  if (rooms.length === 0) return null;

  return (
    <section className="card">
      <h2 className="card-title">최근 들어간 방</h2>
      <ul className="list">
        {rooms.map((r) => (
          <li key={r.id}>
            <Link to={`/r/${r.id}`} className="list-item">
              <strong className="grow">{r.name}</strong>
              <small className="muted">{r.nickname}</small>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
