/* [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함 */
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, roomToken } from '../../api/client.js';
import { removeRecentRoom } from '../../lib/recentRooms.js';
import { extractNotionUrl } from '../../lib/notion.js';
import { avatarStyle } from '../../lib/avatar.js';

const OPTIONAL_FEATURES = [
  { key: 'links', label: '링크보드' },
  { key: 'notion', label: '노션' },
  { key: 'discord', label: '디스코드 알림' },
];

// 방장만 보이는 설정 탭
//[본인 설명] 방 설정(방장 전용). 방 이름, 기능 켜기/끄기, 디스코드 웹훅 등록과 테스트, 멤버 내보내기, 방 삭제.
export default function SettingsTab({ roomId, data, onChanged }) {
  const navigate = useNavigate();
  const { room, me, members } = data;
  const [name, setName] = useState(room.name);
  const [notionUrl, setNotionUrl] = useState(room.notionUrl ?? '');
  const [webhook, setWebhook] = useState(''); // 비워두면 기존 값 유지
  const [features, setFeatures] = useState(room.features);
  const [message, setMessage] = useState(null);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  async function sendTest() {
    setTesting(true);
    setMessage(null);
    try {
      await api.post(`/rooms/${roomId}/discord/test`, {}, { roomId });
      setMessage({ type: 'ok', text: '디스코드에 테스트 메시지를 보냈어요. 채널을 확인해 보세요!' });
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    } finally {
      setTesting(false);
    }
  }

  const toggleFeature = (key) =>
    setFeatures((list) => (list.includes(key) ? list.filter((f) => f !== key) : [...list, key]));

  //[본인 설명] 바뀐 항목만 PATCH로 보낸다. (서버도 보낸 항목만 바꿈)
  async function save(patch, successText) {
    setSaving(true);
    setMessage(null);
    try {
      await api.patch(`/rooms/${roomId}`, patch, { roomId });
      setMessage({ type: 'ok', text: successText });
      setWebhook('');
      await onChanged();
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    } finally {
      setSaving(false);
    }
  }

  function handleSubmit(e) {
    e.preventDefault();
    const patch = { name, notionUrl: extractNotionUrl(notionUrl) || null, features };
    if (webhook.trim()) patch.discordWebhookUrl = webhook.trim();
    save(patch, '저장했어요.');
  }

  async function kick(member) {
    if (!window.confirm(`${member.nickname}님을 방에서 내보낼까요? 이 사람의 투표 응답도 지워져요.`)) return;
    try {
      await api.delete(`/rooms/${roomId}/members/${member.id}`, { roomId });
      await onChanged();
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    }
  }

  async function deleteRoom() {
    if (!window.confirm(`"${room.name}" 방을 삭제할까요? 투표와 링크가 모두 사라지고 되돌릴 수 없어요.`)) return;
    try {
      await api.delete(`/rooms/${roomId}`, { roomId });
      roomToken.remove(roomId);
      removeRecentRoom(roomId);
      navigate('/');
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    }
  }

  return (
    <div className="stack">
      <form className="card form" onSubmit={handleSubmit}>
        <h2 className="card-title">방 설정</h2>
        <label className="field">
          <span>방 이름</span>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} required />
        </label>

        <fieldset className="field">
          <legend>사용할 기능</legend>
          <div className="chips">
            {OPTIONAL_FEATURES.map((f) => (
              <button type="button" key={f.key} className={`chip ${features.includes(f.key) ? 'is-active' : ''}`} aria-pressed={features.includes(f.key)} onClick={() => toggleFeature(f.key)}>
                {f.label}
              </button>
            ))}
          </div>
        </fieldset>

        <label className="field">
          <span>노션 페이지 주소</span>
          <input value={notionUrl} onChange={(e) => setNotionUrl(e.target.value)} placeholder="https://xxx.notion.site/..." />
        </label>

        <label className="field">
          <span>디스코드 웹훅 주소</span>
          <input value={webhook} onChange={(e) => setWebhook(e.target.value)} placeholder={room.discord.connected ? `연결됨: ${room.discord.masked}` : 'https://discord.com/api/webhooks/...'} />
        </label>
        <details className="howto">
          <summary>웹훅 주소는 어디서 받나요?</summary>
          <ol>
            <li>디스코드에서 알림 받을 채널 옆 ⚙️(채널 편집) 누르기</li>
            <li><strong>연동</strong> → <strong>웹후크</strong> → <strong>새 웹후크</strong></li>
            <li><strong>웹후크 URL 복사</strong> → 위 칸에 붙여넣고 저장</li>
          </ol>
          <p className="hint">투표가 만들어질 때, 일정이 확정될 때, 확정 일정 하루 전과 1시간 전에 알림이 가요.</p>
        </details>
        {room.discord.connected && (
          <div className="actions wrap">
            <button type="button" className="btn btn-ghost btn-sm" onClick={sendTest} disabled={testing || saving}>
              {testing ? '보내는 중…' : '테스트 메시지 보내기'}
            </button>
            <button type="button" className="btn btn-ghost btn-sm danger-text" onClick={() => save({ discordWebhookUrl: null }, '디스코드 연결을 해제했어요.')} disabled={saving}>
              연결 해제
            </button>
          </div>
        )}
        {room.discord.connected && !features.includes('discord') && (
          <p className="hint">⚠️ 위 "사용할 기능"에서 디스코드 알림이 꺼져 있어서 자동 알림은 가지 않아요.</p>
        )}

        {message && <p className={message.type === 'ok' ? 'success' : 'error'}>{message.text}</p>}
        <button className="btn btn-primary btn-block" disabled={saving}>{saving ? '저장 중…' : '저장'}</button>
      </form>

      <section className="card">
        <h2 className="card-title">멤버 관리</h2>
        <ul className="list">
          {members.map((m) => (
            <li key={m.id} className="list-item">
              <span className="avatar" style={avatarStyle(m)}>{m.nickname.slice(0, 1)}</span>
              <span className="grow">{m.nickname}{m.role === 'admin' && <small className="muted"> · 방장</small>}</span>
              {m.id !== me.id && m.role !== 'admin' && (
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => kick(m)}>내보내기</button>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section className="card danger-zone">
        <h2 className="card-title">방 삭제</h2>
        <p className="muted">모든 투표와 링크가 함께 지워져요.</p>
        <button type="button" className="btn btn-danger" onClick={deleteRoom}>방 삭제하기</button>
      </section>
    </div>
  );
}
