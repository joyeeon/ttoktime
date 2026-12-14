/* [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함 */
//[본인 설명] npm run test:discord. 진짜 디스코드 대신 가짜 수신 서버를 띄워서 알림 메시지와 리마인더가 제때, 한 번만 가는지 검사한다.
/* 디스코드 알림 + 리마인더 테스트 (실제 디스코드로는 보내지 않음)
 * 사용법: npm run test:discord   (서버를 따로 켤 필요 없음. 이 스크립트가 테스트용 서버를 직접 띄움)
 *
 * 1) 가짜 디스코드(받은 메시지를 모아두는 작은 서버)를 띄움
 * 2) 똑타임 서버를 임시 DB + "DISCORD_TEST_SINK_URL=가짜 디스코드" 로 띄움
 * 3) API 로 웹훅 등록 → 테스트 메시지 / 투표 생성 / 확정 → 가짜 디스코드에 도착했는지 확인
 * 4) 리마인더: 예약이 저장됐는지, 시각이 되면 한 번만 보내는지, 확정 취소 시 지워지는지
 */
const http = require('http');
const os = require('os');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');

const SINK_PORT = 4999;
const APP_PORT = 3199;
const DB_FILE = path.join(os.tmpdir(), `ttoktime-discord-test-${Date.now()}.db`);
const SINK_URL = `http://127.0.0.1:${SINK_PORT}/webhook`;

// 이 프로세스에서 불러올 src 모듈도 같은 임시 DB / 가짜 디스코드를 쓰게
process.env.DB_PATH = DB_FILE;
process.env.DISCORD_TEST_SINK_URL = SINK_URL;
process.env.JWT_SECRET = 'discord-test-secret';

let passed = 0;
let failed = 0;
const check = (name, ok, detail) => {
  if (ok) {
    passed += 1;
    console.log(`  ✅ ${name}`);
  } else {
    failed += 1;
    console.log(`  ❌ ${name}`);
    if (detail !== undefined) console.log('     →', JSON.stringify(detail).slice(0, 400));
  }
};

// ── 가짜 디스코드 ──
const received = [];
const sink = http.createServer((req, res) => {
  let body = '';
  req.on('data', (c) => (body += c));
  req.on('end', () => {
    try {
      received.push(JSON.parse(body));
    } catch {
      received.push({ raw: body });
    }
    res.writeHead(204).end();
  });
});
const waitMessage = async (predicate, ms = 3000) => {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    const found = received.find(predicate);
    if (found) return found;
    await new Promise((r) => setTimeout(r, 50));
  }
  return null;
};
const title = (m) => m?.embeds?.[0]?.title ?? '';

const API = `http://127.0.0.1:${APP_PORT}/api`;
async function call(method, p, { body, token } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(API + p, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}
const day = (n) => new Date(Date.now() + 9 * 3600e3 + n * 86400e3).toISOString().slice(0, 10);

let app;
async function main() {
  await new Promise((r) => sink.listen(SINK_PORT, '127.0.0.1', r));
  app = spawn(process.execPath, ['server.js'], {
    cwd: path.join(__dirname, '..'),
    env: { ...process.env, PORT: String(APP_PORT), NODE_ENV: 'development' },
    stdio: ['ignore', 'ignore', 'pipe'],
  });
  for (let i = 0; i < 50; i += 1) {
    const ok = await fetch(`${API}/health`).then((r) => r.ok).catch(() => false);
    if (ok) break;
    await new Promise((r) => setTimeout(r, 100));
  }
  console.log('\n🔔 디스코드 알림 테스트 (가짜 디스코드 사용)\n');

  let r = await call('POST', '/rooms', { body: { name: '클컴 4조', type: 'team', nickname: '희연', password: '1234' } });
  const roomId = r.data.roomId;
  const admin = r.data.token;
  r = await call('POST', `/rooms/${roomId}/join`, { body: { nickname: '민수' } });
  const member = r.data.token;

  console.log('[연결]');
  r = await call('POST', `/rooms/${roomId}/discord/test`, { token: admin });
  check('웹훅 없이 테스트 → 400', r.status === 400, r.data);
  r = await call('PATCH', `/rooms/${roomId}`, { token: admin, body: { discordWebhookUrl: 'https://discord.com/api/webhooks/123/abc_DEF-ghi' } });
  check('웹훅 등록', r.status === 200 && r.data.room?.discord?.connected, r.data);
  r = await call('POST', `/rooms/${roomId}/discord/test`, { token: member });
  check('멤버는 테스트 메시지 못 보냄 → 403', r.status === 403, r.data);
  r = await call('POST', `/rooms/${roomId}/discord/test`, { token: admin });
  check('방장 테스트 메시지 → 200', r.status === 200, r.data);
  check('가짜 디스코드에 테스트 메시지 도착', Boolean(await waitMessage((m) => title(m).includes('연결 테스트'))), received);

  console.log('\n[투표 생성 / 확정 알림]');
  const d2 = day(2);
  r = await call('POST', `/rooms/${roomId}/polls`, { token: member, body: { title: '3차 회의', dates: [d2], startTime: '18:00', endTime: '22:00' } });
  const pollId = r.data.poll.id;
  const created = await waitMessage((m) => title(m).includes('새 일정 투표'));
  check('투표 생성 알림 (제목, 만든 사람)', title(created).includes('3차 회의') && created.embeds[0].description.includes('민수'), created);
  check('알림에 투표 링크 포함', created?.embeds?.[0]?.url?.endsWith(`/r/${roomId}/p/${pollId}`), created?.embeds?.[0]?.url);
  check('멘션(@everyone 등) 막기 설정', created?.allowed_mentions?.parse?.length === 0, created?.allowed_mentions);

  await call('PUT', `/polls/${pollId}/availability`, { token: admin, body: { slots: { [`${d2}T19:00`]: 2, [`${d2}T20:00`]: 2 } } });
  await call('PUT', `/polls/${pollId}/availability`, { token: member, body: { slots: { [`${d2}T19:00`]: 2 } } });
  r = await call('POST', `/polls/${pollId}/confirm`, { token: admin, body: { start: `${d2}T19:00`, end: `${d2}T21:00` } });
  const confirmed = await waitMessage((m) => title(m).includes('일정 확정'));
  check('확정 알림', Boolean(confirmed), received.map(title));
  const field = confirmed?.embeds?.[0]?.fields?.[0];
  check('확정 시간 전체가 되는 사람만 참석으로 (희연만, 민수는 20시 안 됨)', field?.name === '참석 가능 (1명)' && field?.value === '희연', field);

  console.log('\n[리마인더]');
  const db = require('../src/db');
  const reminders = require('../src/services/reminders');
  let rows = await db.all('SELECT kind, fire_at, sent_at FROM reminders WHERE poll_id = ? ORDER BY fire_at', [pollId]);
  check('확정하면 하루 전 / 1시간 전 예약 2개 저장', rows.length === 2 && rows[0].kind === '1d' && rows[0].fire_at === `${day(1)}T19:00` && rows[1].fire_at === `${d2}T18:00`, rows);

  const before = received.length;
  let res = await reminders.processDueReminders(`${day(1)}T18:59`);
  check('보낼 시각 전에는 안 보냄', res.length === 0 && received.length === before, res);
  res = await reminders.processDueReminders(`${day(1)}T19:00`);
  const remind = await waitMessage((m) => title(m).includes('내일 일정'));
  check('하루 전 시각이 되면 "내일 일정" 알림', res.length === 1 && Boolean(remind), res);
  res = await reminders.processDueReminders(`${day(1)}T19:05`);
  check('같은 알림을 두 번 보내지 않음', res.length === 0, res);

  r = await call('POST', `/polls/${pollId}/reopen`, { token: admin });
  rows = await db.all('SELECT kind FROM reminders WHERE poll_id = ? AND sent_at IS NULL', [pollId]);
  check('확정 취소하면 안 보낸 예약(1시간 전)은 삭제', rows.length === 0, rows);

  r = await call('POST', `/rooms/${roomId}/polls`, { token: admin, body: { title: '오늘 밤', dates: [day(0)], startTime: '22:00', endTime: '24:00' } });
  const tonight = r.data.poll.id;
  r = await call('POST', `/polls/${tonight}/confirm`, { token: admin, body: { start: `${day(0)}T23:00`, end: `${day(0)}T24:00` } });
  rows = await db.all('SELECT kind FROM reminders WHERE poll_id = ? AND sent_at IS NULL', [tonight]);
  // 오늘 23시 일정: 하루 전은 이미 지남 → 예약 안 함 (1시간 전은 지금 시각에 따라 있을 수도)
  check('이미 지난 "하루 전" 알림은 예약하지 않음', !rows.some((x) => x.kind === '1d'), rows);

  console.log('\n[기능 끄면 안 보냄]');
  await call('PATCH', `/rooms/${roomId}`, { token: admin, body: { features: ['links'] } });
  const n = received.length;
  await call('POST', `/rooms/${roomId}/polls`, { token: admin, body: { title: '조용한 투표', dates: [d2], startTime: '18:00', endTime: '20:00' } });
  await new Promise((res2) => setTimeout(res2, 500));
  check('디스코드 알림 기능을 끄면 투표 생성 알림 안 감', received.length === n, received.slice(n).map(title));

  await db.close();
  console.log(`\n결과: ✅ ${passed}개 통과 / ❌ ${failed}개 실패\n`);
}

main()
  .catch((err) => {
    console.error('테스트 실행 오류:', err);
    failed += 1;
  })
  .finally(() => {
    app?.kill();
    sink.close();
    try {
      fs.unlinkSync(DB_FILE);
    } catch {
      /* 이미 없음 */
    }
    process.exit(failed > 0 ? 1 : 0);
  });
