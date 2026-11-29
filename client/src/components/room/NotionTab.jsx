import { useState } from 'react';
import { api } from '../../api/client.js';

// 웹에 게시된 노션 페이지(*.notion.site)만 화면 안에 띄울 수 있음.
// notion.so 주소(게시 안 된 페이지)는 로그인한 사람만 볼 수 있어서 iframe 에 안 나옴 → 새 탭으로 열기 안내
function embedInfo(url) {
  try {
    const u = new URL(url);
    return { canEmbed: u.protocol === 'https:' && u.hostname.endsWith('.notion.site'), host: u.hostname };
  } catch {
    return { canEmbed: false, host: '' };
  }
}

export default function NotionTab({ roomId, room, me, onChanged }) {
  const isAdmin = me.role === 'admin';
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function save(notionUrl) {
    setError('');
    setSaving(true);
    try {
      await api.patch(`/rooms/${roomId}`, { notionUrl }, { roomId });
      setValue('');
      await onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  // 아직 연결 안 됨
  if (!room.notionUrl) {
    if (!isAdmin) {
      return (
        <section className="card">
          <p className="empty">방장이 아직 노션 페이지를 연결하지 않았어요.</p>
        </section>
      );
    }
    return (
      <form
        className="card form"
        onSubmit={(e) => {
          e.preventDefault();
          save(value.trim());
        }}
      >
        <h2 className="card-title">노션 페이지 연결</h2>
        <div className="link-add">
          <input value={value} onChange={(e) => setValue(e.target.value)} placeholder="https://xxx.notion.site/…" inputMode="url" required />
          <button className="btn btn-primary" disabled={saving}>연결</button>
        </div>
        <NotionGuide />
        {error && <p className="error">{error}</p>}
      </form>
    );
  }

  const { canEmbed, host } = embedInfo(room.notionUrl);

  return (
    <div className="stack">
      <div className="notion-bar">
        <span className="grow muted notion-host">{host}</span>
        <a href={room.notionUrl} target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-sm">새 탭에서 열기 ↗</a>
        {isAdmin && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => window.confirm('노션 연결을 해제할까요?') && save(null)} disabled={saving}>
            연결 해제
          </button>
        )}
      </div>

      {canEmbed ? (
        <div className="notion-frame">
          <iframe
            src={room.notionUrl}
            title="노션 페이지"
            loading="lazy"
            // 노션 페이지가 동작할 만큼만 허용 (우리 사이트의 토큰 등에는 접근 못 함: 다른 도메인이라)
            sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-forms"
            referrerPolicy="no-referrer"
          />
        </div>
      ) : (
        <section className="card">
          <p>
            이 노션 페이지는 <strong>웹에 게시되지 않아서</strong> 여기에 바로 보여줄 수 없어요. 위의 "새 탭에서 열기"로 볼 수 있어요.
          </p>
          {isAdmin && <NotionGuide />}
        </section>
      )}
      {error && <p className="error">{error}</p>}
    </div>
  );
}

function NotionGuide() {
  return (
    <details className="howto">
      <summary>노션 페이지를 여기에 띄우려면?</summary>
      <ol>
        <li>노션에서 페이지 오른쪽 위 <strong>공유</strong> → <strong>게시</strong> 탭</li>
        <li><strong>웹에 게시</strong> 켜기</li>
        <li>나오는 <strong>…notion.site</strong> 주소를 복사해서 연결</li>
      </ol>
      <p className="hint">게시된 페이지는 링크를 아는 누구나 볼 수 있어요. 공개해도 되는 페이지만 연결하세요.</p>
    </details>
  );
}
