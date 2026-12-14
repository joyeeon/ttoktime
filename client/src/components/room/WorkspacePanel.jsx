/* [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함 */
import { useState } from 'react';
import LinksTab from './LinksTab.jsx';
import NotionTab from './NotionTab.jsx';

// 브라우저에 기억해 두는 값 (방마다): 마지막으로 본 쪽(링크/노션), 접어둔 상태
//[본인 설명] 링크/노션 중 무엇을 보고 있었는지, 접혀 있었는지를 방마다 localStorage에 기억한다.
const KEY = (roomId) => `ttoktime:panel:${roomId}`;
function loadPref(roomId) {
  try {
    return JSON.parse(localStorage.getItem(KEY(roomId))) || {};
  } catch {
    return {};
  }
}
function savePref(roomId, pref) {
  try {
    localStorage.setItem(KEY(roomId), JSON.stringify(pref));
  } catch {
    /* 저장 못 해도 동작에는 문제 없음 */
  }
}

/**
 * 초대 카드와 일정 사이에 있는 "링크 / 노션" 영역
 * 위쪽 작은 전환 버튼으로 링크 ↔ 노션을 바꿔 보고, 아래 일정은 그대로 같이 보임
 * (방 설정에서 꺼진 기능은 버튼이 안 보임. 둘 다 꺼지면 영역 자체가 없음)
 */
//[본인 설명] 초대 카드 아래의 [링크 | 노션] 영역. 버튼으로 바꿔 보고, 접고 펼 수 있다. 꺼진 기능은 버튼이 안 보인다.
export default function WorkspacePanel({ roomId, room, me, onChanged }) {
  const options = [
    room.features.includes('links') && { key: 'links', label: '링크', icon: '🔗' },
    room.features.includes('notion') && { key: 'notion', label: '노션', icon: 'N' },
  ].filter(Boolean);

  const [pref, setPref] = useState(() => loadPref(roomId));
  const update = (patch) => {
    const next = { ...pref, ...patch };
    setPref(next);
    savePref(roomId, next);
  };

  if (options.length === 0) return null;
  const current = options.some((o) => o.key === pref.view) ? pref.view : options[0].key;
  const collapsed = Boolean(pref.collapsed);

  return (
    <section className={`card workspace ${collapsed ? 'is-collapsed' : ''}`}>
      <div className="workspace-head">
        <div className="workspace-switch" role="tablist" aria-label="링크 / 노션">
          {options.map((o) => (
            <button
              key={o.key}
              type="button"
              role="tab"
              aria-selected={current === o.key}
              className={`workspace-tab ${current === o.key ? 'is-active' : ''}`}
              onClick={() => update({ view: o.key, collapsed: false })}
            >
              <span className={`workspace-icon ${o.key}`}>{o.icon}</span>
              {o.label}
            </button>
          ))}
        </div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => update({ collapsed: !collapsed })} aria-expanded={!collapsed}>
          {collapsed ? '펼치기 ▾' : '접기 ▴'}
        </button>
      </div>

      {!collapsed && current === 'links' && <LinksTab roomId={roomId} me={me} embedded />}
      {!collapsed && current === 'notion' && <NotionTab roomId={roomId} room={room} me={me} onChanged={onChanged} compact />}
    </section>
  );
}
