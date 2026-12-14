/* [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함 */
import { useState } from 'react';
import { api } from '../../api/client.js';
import { extractNotionUrl, notionEmbedInfo } from '../../lib/notion.js';

// 웹에 게시된 노션 페이지(*.notion.site)만 화면 안에 띄울 수 있음 → 임베드용 주소(/ebd/페이지ID)로 바꿔서 iframe
// notion.so 주소(게시 안 된 페이지)는 로그인한 사람만 볼 수 있어서 iframe 에 안 나옴 → 새 탭으로 열기 안내

// compact: 방 화면의 링크/노션 영역 안에 들어갈 때 (바깥 카드 없이, iframe 높이 낮게)
//[본인 설명] 노션 페이지 임베드. 방장이 주소를 등록하면 lib/notion.js로 임베드 주소로 바꿔 iframe에 띄운다. 띄울 수 없으면 이유를 안내한다.
export default function NotionTab({ roomId, room, me, onChanged, compact = false }) {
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
        <section className={compact ? '' : 'card'}>
          <p className="empty">방장이 아직 노션 페이지를 연결하지 않았어요.</p>
        </section>
      );
    }
    return (
      <form
        className={compact ? 'form' : 'card form'}
        onSubmit={(e) => {
          e.preventDefault();
          save(extractNotionUrl(value)); // 노션의 <iframe> 코드를 통째로 붙여넣어도 주소만 꺼냄
        }}
      >
        {!compact && <h2 className="card-title">노션 페이지 연결</h2>}
        <div className="link-add">
          <input value={value} onChange={(e) => setValue(e.target.value)} placeholder="게시된 주소 (https://xxx.notion.site/…) 또는 임베드 코드" required />
          <button className="btn btn-primary" disabled={saving}>연결</button>
        </div>
        <NotionGuide />
        {error && <p className="error">{error}</p>}
      </form>
    );
  }

  const { canEmbed, embedUrl, reason, host } = notionEmbedInfo(room.notionUrl);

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
        <div className={`notion-frame ${compact ? 'compact' : ''}`}>
          <iframe
            src={embedUrl}
            title="노션 페이지"
            loading="lazy"
            // 노션 페이지가 동작할 만큼만 허용 (우리 사이트의 토큰 등에는 접근 못 함: 다른 도메인이라)
            sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-forms"
            referrerPolicy="no-referrer"
          />
        </div>
      ) : (
        <section className={compact ? 'stack-sm' : 'card'}>
          {reason === 'no-page-id' ? (
            <p>
              이 주소에서 <strong>노션 페이지 ID</strong>를 찾지 못했어요. 노션의 <strong>"이 페이지 임베드"</strong> 코드를 복사해서 다시 연결해 주세요.
            </p>
          ) : (
            <p>
              이 노션 페이지는 <strong>웹에 게시되지 않아서</strong> 여기에 바로 보여줄 수 없어요. 위의 "새 탭에서 열기"로 볼 수 있어요.
            </p>
          )}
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
        <li>나오는 <strong>…notion.site</strong> 주소를 복사해서 연결 (자동으로 임베드용 주소로 바꿔요)</li>
      </ol>
      <p className="hint">
        그래도 안 보이면: 게시된 페이지의 <strong>"이 페이지 임베드"</strong>(Embed this page) → <strong>코드 복사</strong> → 그 코드를 통째로 붙여넣어도 돼요.
      </p>
      <p className="hint">게시된 페이지는 링크를 아는 누구나 볼 수 있어요. 공개해도 되는 페이지만 연결하세요.</p>
    </details>
  );
}
