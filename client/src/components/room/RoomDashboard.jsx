/* [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함 */
import { useEffect, useState } from 'react';
import { hasSeenTutorial, openTutorial } from '../../lib/tutorial.js';
import { avatarStyle } from '../../lib/avatar.js';
import InviteCard from './InviteCard.jsx';
import WorkspacePanel from './WorkspacePanel.jsx';
import FeaturedPoll from './FeaturedPoll.jsx';
import ScheduleTab from './ScheduleTab.jsx';
import SettingsTab from './SettingsTab.jsx';

/**
 * 방에 들어온 뒤 보이는 화면. 탭 없이 한 화면에
 *   방 이름 / 멤버 → 초대 링크 → [링크 | 노션] 영역 → 고정한 투표 → 일정 투표 목록
 * 방장 설정은 위쪽 "⚙ 설정" 버튼으로 따로 열기
 * (방의 features 목록으로 링크/노션 영역을 켜고 끔 → 나중에 커플용 기능도 같은 방식으로 추가)
 */
//[본인 설명] 방 화면 전체 구성. 방 이름과 멤버 -> 초대 카드 -> 링크/노션 영역 -> 고정 투표 -> 일정 목록. 처음 들어온 사람에게는 튜토리얼을 자동으로 띄운다.
export default function RoomDashboard({ roomId, data, onReload, onLeave }) {
  const { room, me, members } = data;
  const [showSettings, setShowSettings] = useState(false);
  const isAdmin = me.role === 'admin';

  // 처음 방에 들어온 사람에게 사용법 자동으로 한 번 보여주기
  useEffect(() => {
    if (!hasSeenTutorial()) openTutorial();
  }, []);

  if (showSettings && isAdmin) {
    return (
      <div className="stack">
        <button type="button" className="back plain-button" onClick={() => setShowSettings(false)}>‹ 방으로</button>
        <h1 className="page-title">{room.name} 설정</h1>
        <SettingsTab roomId={roomId} data={data} onChanged={onReload} />
      </div>
    );
  }

  return (
    <div className="stack">
      <header className="room-head">
        <div className="grow">
          <h1 className="page-title">{room.name}</h1>
        </div>
        {isAdmin && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowSettings(true)}>⚙ 설정</button>
        )}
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

      <WorkspacePanel roomId={roomId} room={room} me={me} onChanged={onReload} />

      <FeaturedPoll roomId={roomId} featured={data.featured} me={me} onChanged={onReload} />
      <ScheduleTab roomId={roomId} data={data} onRoomChanged={onReload} />
    </div>
  );
}
