/* [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함 */
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, roomToken } from '../api/client.js';
import { saveRecentRoom } from '../lib/recentRooms.js';

//[본인 설명] 방 만들기 폼. 방 이름, 닉네임, 방장 비밀번호(4자 이상)를 받아 서버에 보내고, 받은 토큰을 저장한 뒤 방으로 이동한다. 최근 방 목록에도 저장한다.
export default function CreateRoomForm() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', nickname: '', password: '' }) // 방 종류(팀플/모임)는 고르지 않음 → 서버 기본값;
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const update = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const data = await api.post('/rooms', form);
      roomToken.set(data.roomId, data.token);
      saveRecentRoom({ id: data.roomId, name: form.name.trim(), nickname: data.member.nickname });
      navigate(`/r/${data.roomId}`);
    } catch (err) {
      setError(err.message);
      setSubmitting(false);
    }
  }

  return (
    <form className="card form" onSubmit={handleSubmit}>
      <h2 className="card-title">새 방 만들기</h2>

      <label className="field">
        <span>방 이름</span>
        <input value={form.name} onChange={update('name')} placeholder="예) 클라우드컴퓨팅 4조" maxLength={40} required />
      </label>

      <div className="field-row">
        <label className="field">
          <span>내 닉네임</span>
          <input value={form.nickname} onChange={update('nickname')} placeholder="예) 희연" maxLength={20} required />
        </label>
        <label className="field">
          <span>비밀번호</span>
          <input type="password" value={form.password} onChange={update('password')} placeholder="4자 이상" minLength={4} maxLength={64} required />
        </label>
      </div>
      <p className="hint">방장은 방 설정과 일정 확정을 할 수 있어서 비밀번호가 꼭 필요해요. 이 방에서만 쓰이고, 다른 기기에서 다시 들어올 때 써요.</p>

      {error && <p className="error">{error}</p>}
      <button className="btn btn-primary btn-block" disabled={submitting}>
        {submitting ? '만드는 중…' : '방 만들고 초대 링크 받기'}
      </button>
    </form>
  );
}
