/* [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함 */
// 디스코드 웹훅 알림
// 웹훅 = 디스코드 채널에 메시지를 올릴 수 있는 비밀 주소. 이 주소로 POST 만 하면 메시지가 올라감
// (봇 계정이나 로그인 없이 가능 → 구현이 간단하고, 주소는 방장만 등록/조회 가능하게 보호)

/*
[본인 설명] 디스코드 웹훅으로 알림을 보낸다.
웹훅은 디스코드 채널에 메시지를 올릴 수 있는 비밀 주소다. 이 주소로 POST만 보내면 메시지가 올라간다.
봇 계정이나 로그인이 필요 없어서 구현이 간단하다.
*/
const config = require('../config');
const { formatRange, formatDates } = require('./format');

const TIMEOUT_MS = 5000;
const COLORS = { created: 0x2f6bff, confirmed: 0x22b573, reminder: 0xffb020, test: 0x8b95a7 };

//[본인 설명] 방의 기능 목록(JSON 글자)을 배열로 바꾼다. 깨진 값이면 빈 배열.
function features(room) {
  try {
    return JSON.parse(room.features);
  } catch {
    return [];
  }
}

// 이 방이 디스코드 알림을 쓰는지 (웹훅이 등록돼 있고, 기능이 켜져 있을 때)
//[본인 설명] 웹훅이 등록돼 있고 디스코드 기능이 켜진 방인지 확인한다.
function isEnabled(room) {
  return Boolean(room?.discord_webhook_url) && features(room).includes('discord');
}

// 웹훅으로 보내기. 실패해도 서비스는 계속 돌아가야 하므로 에러를 던지지 않고 결과만 돌려줌
/*
[본인 설명] fetch로 웹훅에 POST를 보낸다.
allowed_mentions: { parse: [] } -> 메시지에 @everyone 같은 글자가 있어도 진짜 멘션이 되지 않게 막는다.
AbortSignal.timeout(5000) -> 디스코드가 5초 안에 응답하지 않으면 포기한다.
알림은 부가 기능이라 실패해도 서비스는 계속 돌아가야 한다. 그래서 에러를 던지지 않고 결과(ok, status, error)만 돌려준다.
*/
async function send(webhookUrl, body) {
  const url = config.discordTestSinkUrl || webhookUrl;
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: '똑타임', allowed_mentions: { parse: [] }, ...body }),
      signal: AbortSignal.timeout(TIMEOUT_MS), // 디스코드가 응답이 없으면 5초 뒤 포기
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      return { ok: false, status: res.status, error: text.slice(0, 200) };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.name === 'TimeoutError' ? '시간 초과' : err.message };
  }
}

// API 응답을 기다리게 하지 않고 뒤에서 보내기 (보내기 실패는 로그만)
//[본인 설명] await 없이 보낸다. 그래서 사용자는 디스코드 응답을 기다리지 않고 바로 다음 화면으로 넘어간다. 실패하면 로그만 남긴다.
function sendInBackground(room, body, label) {
  if (!isEnabled(room)) return;
  send(room.discord_webhook_url, body).then((result) => {
    if (!result.ok) console.warn(`⚠️ 디스코드 알림 실패 (${label}, 방 ${room.id}):`, result.status ?? '', result.error);
  });
}

//[본인 설명] 메시지에 넣을 투표 주소를 만든다.
const pollLink = (baseUrl, poll) => (baseUrl ? `${baseUrl}/r/${poll.room_id}/p/${poll.id}` : undefined);

// ── 메시지 모양 ──────────────────────────

//[본인 설명] 새 투표 알림 메시지. embed(디스코드 카드 형식)로 제목, 색, 날짜 필드를 넣는다.
function pollCreatedMessage(room, poll, baseUrl, creatorName) {
  return {
    embeds: [
      {
        title: `🗳️ 새 일정 투표: ${poll.title}`,
        url: pollLink(baseUrl, poll),
        description: `${creatorName}님이 투표를 만들었어요. 되는 시간을 칠해 주세요!`,
        color: COLORS.created,
        fields: [
          { name: '후보 날짜', value: formatDates(JSON.parse(poll.dates)), inline: true },
          { name: '시간', value: poll.slot_minutes === 24 * 60 ? '날짜만 정해요' : `${poll.start_time}~${poll.end_time}`, inline: true },
        ],
        footer: { text: room.name },
      },
    ],
  };
}

//[본인 설명] 확정 알림 메시지. 확정된 시간과 참석 가능한 사람을 넣는다.
function pollConfirmedMessage(room, poll, baseUrl, attendeeNames) {
  return {
    embeds: [
      {
        title: `📌 일정 확정: ${poll.title}`,
        url: pollLink(baseUrl, poll),
        description: `**${formatRange(poll.confirmed_start, poll.confirmed_end)}**`,
        color: COLORS.confirmed,
        fields: attendeeNames.length ? [{ name: `참석 가능 (${attendeeNames.length}명)`, value: attendeeNames.join(', ') }] : [],
        footer: { text: room.name },
      },
    ],
  };
}

//[본인 설명] 리마인더 메시지. kind(1d, 1h)에 따라 '내일' / '1시간 뒤' 문구가 달라진다.
function reminderMessage(room, poll, kind, baseUrl) {
  const when = kind === '1d' ? '내일' : '1시간 뒤';
  return {
    embeds: [
      {
        title: `⏰ ${when} 일정이 있어요: ${poll.title}`,
        url: pollLink(baseUrl, poll),
        description: `**${formatRange(poll.confirmed_start, poll.confirmed_end)}**`,
        color: COLORS.reminder,
        footer: { text: room.name },
      },
    ],
  };
}

//[본인 설명] 방장이 웹훅이 잘 연결됐는지 확인하는 테스트 메시지.
function testMessage(room) {
  return {
    embeds: [
      {
        title: '✅ 똑타임 연결 테스트',
        description: `**${room.name}** 방과 이 채널이 연결됐어요. 투표가 만들어지거나 일정이 확정되면 여기로 알려드릴게요.`,
        color: COLORS.test,
      },
    ],
  };
}

module.exports = {
  isEnabled,
  send,
  sendInBackground,
  pollCreatedMessage,
  pollConfirmedMessage,
  reminderMessage,
  testMessage,
};
