import { useState } from 'react';
import { Link } from 'react-router-dom';
import { getRecentRooms } from '../lib/recentRooms.js';
import { ROOM_TYPE_LABEL } from '../lib/format.js';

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
              <span className="badge">{ROOM_TYPE_LABEL[r.type] ?? '방'}</span>
              <strong className="grow">{r.name}</strong>
              <small className="muted">{r.nickname}</small>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
