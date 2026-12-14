/* [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함 */
import { useState } from 'react';
import { api } from '../../api/client.js';
import { copyText } from '../../lib/clipboard.js';
import { subscribeUrls } from '../../lib/calendar.js';

/**
 * 📅 캘린더 구독: 이 방에서 확정된 일정이 내 캘린더(구글/애플/아웃룩 → 노션 캘린더)에 자동으로 들어오게
 * - 구독 주소에는 비밀키가 들어 있어서 방 멤버에게만 보여줌
 * - 방장은 주소를 새로 만들어 예전 주소를 막을 수 있음 (주소가 밖으로 퍼졌을 때)
 * - 여는 버튼은 일정 투표 카드 머리에 있음 (ScheduleTab)
 */
//[본인 설명] 캘린더 구독 안내 상자. 구글 캘린더 구독, 애플/아웃룩(webcal), 주소 복사 버튼. 방장은 구독 주소를 새로 만들어 예전 주소를 막을 수 있다.
export default function CalendarSubscribe({ roomId, calendarPath, isAdmin, onChanged }) {
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!calendarPath) return null;
  const urls = subscribeUrls(calendarPath);

  async function copy() {
    if (await copyText(urls.http)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }

  async function reset() {
    if (!window.confirm('구독 주소를 새로 만들까요? 지금까지 구독한 사람들은 새 주소로 다시 구독해야 해요.')) return;
    setBusy(true);
    try {
      await api.post(`/rooms/${roomId}/calendar/reset`, {}, { roomId });
      await onChanged?.();
    } finally {
      setBusy(false);
    }
  }

  return (
        <div className="cal-sub" id="cal-sub" role="region" aria-label="캘린더 구독">
          <p className="cal-sub-title">확정된 일정을 내 캘린더로</p>
          <p className="hint">
            한 번 구독하면 이 방에서 확정되는 일정이 자동으로 들어가요. 구글 캘린더를 연결한 <strong>노션 캘린더</strong>에도 같이 보여요.
          </p>
          <div className="actions wrap">
            <a className="btn btn-primary btn-sm" href={urls.google} target="_blank" rel="noreferrer">구글 캘린더에 구독</a>
            <a className="btn btn-ghost btn-sm" href={urls.webcal}>애플 · 아웃룩</a>
            <button type="button" className="btn btn-ghost btn-sm" onClick={copy}>{copied ? '복사됨 ✓' : '주소 복사'}</button>
          </div>
          <p className="hint">캘린더 앱이 몇 시간마다 다시 읽어 가서, 새로 확정된 일정은 조금 늦게 보일 수 있어요. 바로 넣으려면 일정 옆 <strong>＋ 구글 캘린더</strong>를 누르세요.</p>
          {isAdmin && (
            <button type="button" className="link-button danger-text" onClick={reset} disabled={busy}>
              구독 주소 새로 만들기 (예전 주소 막기)
            </button>
          )}
        </div>
  );
}
