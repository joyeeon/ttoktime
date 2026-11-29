// 디스코드 웹훅 알림
// 웹훅 = 디스코드 채널에 메시지를 올릴 수 있는 비밀 주소. 이 주소로 POST 만 하면 메시지가 올라감
// (봇 계정이나 로그인 없이 가능 → 구현이 간단하고, 주소는 방장만 등록/조회 가능하게 보호)

const config = require('../config');
const { formatRange, formatDates } = require('./format');

const TIMEOUT_MS = 5000;
const COLORS = { created: 0x2f6bff, confirmed: 0x22b573, reminder: 0xffb020, test: 0x8b95a7 };

function features(room) {
  try {
    return JSON.parse(room.features);
  } catch {
    return [];
  }
}

// 이 방이 디스코드 알림을 쓰는지 (웹훅이 등록돼 있고, 기능이 켜져 있을 때)
function isEnabled(room) {
  return Boolean(room?.discord_webhook_url) && features(room).includes('discord');
}

// 웹훅으로 보내기. 실패해도 서비스는 계속 돌아가야 하므로 에러를 던지지 않고 결과만 돌려줌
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
function sendInBackground(room, body, label) {
  if (!isEnabled(room)) return;
  send(room.discord_webhook_url, body).then((result) => {
    if (!result.ok) console.warn(`⚠️ 디스코드 알림 실패 (${label}, 방 ${room.id}):`, result.status ?? '', result.error);
  });
}

const pollLink = (baseUrl, poll) => (baseUrl ? `${baseUrl}/r/${poll.room_id}/p/${poll.id}` : undefined);

// ── 메시지 모양 ──────────────────────────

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
