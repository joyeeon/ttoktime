import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, roomToken } from '../api/client.js';
import { saveRecentRoom } from '../lib/recentRooms.js';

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
