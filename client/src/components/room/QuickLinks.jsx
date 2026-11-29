import { useEffect, useState } from 'react';
import { api } from '../../api/client.js';
import { useRoomEvents } from '../../hooks/useRealtime.js';

const SHOW = 6; // 홈에서는 최근 링크 몇 개만

const ICON = { notion: 'N', github: 'GH', figma: 'F', gdrive: 'D', discord: 'DC', etc: '🔗' };

/**
 * 방 홈 맨 위 "바로가기" 줄: 노션 + 최근 링크를 칩으로. 누르면 바로 열림
 * 전체 관리(추가/삭제)는 링크 탭 / 노션 탭에서 (onOpenTab)
 */
export default function QuickLinks({ roomId, room, onOpenTab }) {
  const showLinks = room.features.includes('links');
  const showNotion = room.features.includes('notion');
  const [links, setLinks] = useState([]);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!showLinks) return undefined;
    let cancelled = false;
    api
      .get(`/rooms/${roomId}/links`, { roomId })
      .then((res) => !cancelled && setLinks(res.links))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [roomId, showLinks, version]);

  const refresh = () => setVersion((n) => n + 1);
  useRoomEvents(roomId, { 'link:created': refresh, 'link:deleted': refresh });

  if (!showLinks && !showNotion) return null;

  return (
    <section className="quick-links" aria-label="바로가기">
      {showNotion && (
        <button type="button" className="quick-chip notion" onClick={() => onOpenTab('notion')}>
          <span className="quick-icon">N</span>
          {room.notionUrl ? '노션 보기' : '노션 연결'}
        </button>
      )}
      {links.slice(0, SHOW).map((l) => (
        <a key={l.id} href={l.url} target="_blank" rel="noopener noreferrer" className="quick-chip" title={l.url}>
          <span className="quick-icon">{ICON[l.service] || ICON.etc}</span>
          <span className="quick-title">{l.title}</span>
        </a>
      ))}
      {showLinks && (
        <button type="button" className="quick-chip more" onClick={() => onOpenTab('links')}>
          {links.length === 0 ? '+ 링크 추가' : links.length > SHOW ? `전체 ${links.length}개 ›` : '+ 링크'}
        </button>
      )}
    </section>
  );
}
