import { useState } from 'react';
import { ROOM_TYPE_LABEL } from '../../lib/format.js';
import { avatarStyle } from '../../lib/avatar.js';
import InviteCard from './InviteCard.jsx';
import ScheduleTab from './ScheduleTab.jsx';
import LinksTab from './LinksTab.jsx';
import NotionTab from './NotionTab.jsx';
import SettingsTab from './SettingsTab.jsx';

// 방에 들어온 뒤 보이는 화면. 방의 features 목록을 보고 탭을 만듭니다.
// → 나중에 커플용 'memories' 탭도 여기 한 줄만 추가하면 됩니다.
export default function RoomDashboard({ roomId, data, onReload, onLeave }) {
  const { room, me, members } = data;

  const tabs = [
    { key: 'schedule', label: '일정' },
    room.features.includes('links') && { key: 'links', label: '링크' },
    room.features.includes('notion') && { key: 'notion', label: '노션' },
    me.role === 'admin' && { key: 'settings', label: '설정' },
  ].filter(Boolean);

  const [active, setActive] = useState('schedule');
  const current = tabs.some((t) => t.key === active) ? active : 'schedule';

  return (
    <div className="stack">
      <header className="room-head">
        <div className="grow">
          <p className="eyebrow">{ROOM_TYPE_LABEL[room.type]}</p>
          <h1 className="page-title">{room.name}</h1>
        </div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onLeave}>나가기</button>
      </header>

      <div className="members">
        {members.map((m) => (
          <span key={m.id} className={`avatar ${m.id === me.id ? 'is-me' : ''}`} style={avatarStyle(m)} title={m.nickname}>
            {m.nickname.slice(0, 1)}
          </span>
        ))}
        <small className="muted">{members.length}명 · 나는 {me.nickname}</small>
      </div>

      <InviteCard roomId={roomId} />

      <nav className="tabs" role="tablist">
        {tabs.map((t) => (
          <button key={t.key} role="tab" aria-selected={current === t.key} className={`tab ${current === t.key ? 'is-active' : ''}`} onClick={() => setActive(t.key)}>
            {t.label}
          </button>
        ))}
      </nav>

      {current === 'schedule' && <ScheduleTab roomId={roomId} data={data} onRoomChanged={onReload} />}
      {current === 'links' && <LinksTab roomId={roomId} me={me} />}
      {current === 'notion' && <NotionTab roomId={roomId} room={room} me={me} onChanged={onReload} />}
      {current === 'settings' && <SettingsTab roomId={roomId} data={data} onChanged={onReload} />}
    </div>
  );
}
