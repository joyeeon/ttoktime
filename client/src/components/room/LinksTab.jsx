/* [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함 */
import { useEffect, useState } from 'react';
import { api } from '../../api/client.js';
import { useRoomEvents } from '../../hooks/useRealtime.js';

// 서비스별 표시 (썸네일이 없을 때 아이콘 대신)
const SERVICE = {
// 색은 테마 팔레트 안에서. 흰 글자 대비가 낮은 밝은 색에는 검정 글자(text)
  notion: { label: 'Notion', short: 'N', color: '#000000' },
  github: { label: 'GitHub', short: 'GH', color: '#624cab' },
  figma: { label: 'Figma', short: 'F', color: '#7189ff', text: '#000000' },
  gdrive: { label: 'Google Drive', short: 'D', color: '#758ecd', text: '#000000' },
  discord: { label: 'Discord', short: 'DC', color: '#a0ddff', text: '#000000' },
  etc: { label: '링크', short: '🔗', color: '#c1cefe' },
};

const hostOf = (url) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
};

// 썸네일: 이미지가 없거나 불러오기 실패하면 서비스 아이콘으로
function LinkThumb({ imageUrl, service }) {
  const [failed, setFailed] = useState(false);
  const showImage = imageUrl && !failed;
  return (
    <span className="link-thumb" style={showImage ? undefined : { background: service.color, color: service.text || '#ffffff' }}>
      {showImage ? (
        <img src={imageUrl} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)} />
      ) : (
        <span>{service.short}</span>
      )}
    </span>
  );
}

// embedded: 방 화면의 링크/노션 영역 안에 들어갈 때 (바깥 카드 없이)
//[본인 설명] 링크 보드. 목록, 추가, 삭제. 다른 사람이 추가/삭제하면 실시간 이벤트(link:created/deleted)로 바로 반영한다.
export default function LinksTab({ roomId, me, embedded = false }) {
  const [links, setLinks] = useState(null);
  const [url, setUrl] = useState('');
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState('');
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let cancelled = false;
    api
      .get(`/rooms/${roomId}/links`, { roomId })
      .then((res) => !cancelled && setLinks(res.links))
      .catch((err) => !cancelled && setError(err.message));
    return () => {
      cancelled = true;
    };
  }, [roomId, version]);

  // 다른 사람이 추가/삭제하면 바로 반영
  const refresh = () => setVersion((n) => n + 1);
  useRoomEvents(roomId, { 'link:created': refresh, 'link:deleted': refresh });

  async function handleAdd(e) {
    e.preventDefault();
    setError('');
    let value = url.trim();
    if (value && !/^https?:\/\//i.test(value)) value = `https://${value}`; // "notion.so/…" 처럼 붙여넣어도 되게
    setAdding(true);
    try {
      const res = await api.post(`/rooms/${roomId}/links`, { url: value }, { roomId });
      setLinks((list) => [res.link, ...(list || []).filter((l) => l.id !== res.link.id)]);
      setUrl('');
    } catch (err) {
      setError(err.message);
    } finally {
      setAdding(false);
    }
  }

  async function handleDelete(link) {
    if (!window.confirm(`"${link.title}" 링크를 지울까요?`)) return;
    try {
      await api.delete(`/links/${link.id}`, { roomId });
      setLinks((list) => list.filter((l) => l.id !== link.id));
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="stack">
      <form className={embedded ? 'form' : 'card form'} onSubmit={handleAdd}>
        {!embedded && <h2 className="card-title">링크 추가</h2>}
        <div className="link-add">
          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="노션, 구글 드라이브, 깃허브, 피그마 링크를 붙여넣으세요"
            inputMode="url"
            required
          />
          <button className="btn btn-primary" disabled={adding}>{adding ? '가져오는 중…' : '추가'}</button>
        </div>
        <p className="hint">제목과 썸네일은 자동으로 가져와요. 비공개 페이지는 주소만 저장돼요.</p>
        {error && <p className="error">{error}</p>}
      </form>

      {!links && !error && <p className="muted">불러오는 중…</p>}
      {links?.length === 0 && <p className="empty">아직 링크가 없어요. 팀이 자주 쓰는 링크를 모아두세요.</p>}

      <ul className="link-grid">
        {links?.map((l) => {
          const service = SERVICE[l.service] || SERVICE.etc;
          const canDelete = l.createdBy === me.id || me.role === 'admin';
          return (
            <li key={l.id} className="card link-card">
              <a href={l.url} target="_blank" rel="noopener noreferrer" className="link-main">
                <LinkThumb imageUrl={l.imageUrl} service={service} />
                <span className="link-text">
                  <strong>{l.title}</strong>
                  {l.description && <small className="muted link-desc">{l.description}</small>}
                  <small className="muted">
                    {service.label === '링크' ? l.siteName || hostOf(l.url) : service.label}
                    {l.createdByName && ` · ${l.createdByName}`}
                  </small>
                </span>
              </a>
              {canDelete && (
                <button type="button" className="link-delete" onClick={() => handleDelete(l)} aria-label={`${l.title} 삭제`}>
                  ✕
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
