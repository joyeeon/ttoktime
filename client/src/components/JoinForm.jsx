import { useState } from 'react';
import { api } from '../api/client.js';
import { ROOM_TYPE_LABEL } from '../lib/format.js';

// 초대 링크로 들어왔을 때 보이는 입장 화면
export default function JoinForm({ publicInfo, onJoined }) {
  const { room, memberCount } = publicInfo;
  const [form, setForm] = useState({ nickname: '', password: '' });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const update = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const data = await api.post(`/rooms/${room.id}/join`, form);
      onJoined(data);
    } catch (err) {
      setError(err.message);
      setSubmitting(false);
    }
  }

  return (
    <form className="card form join" onSubmit={handleSubmit}>
      <p className="eyebrow">{ROOM_TYPE_LABEL[room.type]} · {memberCount}명 참여 중</p>
      <h1 className="page-title">{room.name}</h1>
      <p className="muted">닉네임만 정하면 바로 들어올 수 있어요. 회원가입은 필요 없어요.</p>

      <label className="field">
        <span>닉네임</span>
        <input value={form.nickname} onChange={update('nickname')} maxLength={20} required autoFocus />
      </label>
      <label className="field">
        <span>비밀번호 <small className="muted">(선택)</small></span>
        <input type="password" value={form.password} onChange={update('password')} minLength={4} maxLength={64} placeholder="4자 이상" />
      </label>
      <p className="hint">
        비밀번호를 정하면 다른 사람이 내 닉네임으로 들어올 수 없어요. 이미 들어온 적 있다면 그때와 같은 닉네임과 비밀번호를 입력하세요.
      </p>

      {error && <p className="error">{error}</p>}
      <button className="btn btn-primary btn-block" disabled={submitting}>
        {submitting ? '들어가는 중…' : '입장하기'}
      </button>
    </form>
  );
}
