/* [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함 */
//[본인 설명] npm run test:realtime. 두 사람이 동시에 접속한 상황을 만들어 칠하기, 확정, 접속자 표시가 실시간으로 전달되는지 검사한다.
/* 실시간 협업(Socket.io) 통합 테스트
 * 사용법: 서버를 켠 상태에서  npm run test:realtime
 * 배포 서버 검사:  BASE_URL=http://서버주소 npm run test:realtime
 */
const { io } = require('socket.io-client');

const BASE_URL = process.env.BASE_URL || 'http://localhost:3000';
const API = `${BASE_URL}/api`;

let passed = 0;
let failed = 0;
const sockets = [];

function check(name, condition, detail) {
  if (condition) {
    passed += 1;
    console.log(`  ✅ ${name}`);
  } else {
    failed += 1;
    console.log(`  ❌ ${name}`);
    if (detail !== undefined) console.log('     →', JSON.stringify(detail));
  }
}

async function call(method, path, { body, token } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(API + path, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}

function connect(token) {
  const socket = io(BASE_URL, { auth: { token }, transports: ['websocket'], reconnection: false });
  sockets.push(socket);
  return socket;
}

// 이벤트가 올 때까지 기다리기 (조건에 맞는 것만, 시간 넘으면 null)
function waitFor(socket, event, predicate = () => true, ms = 3000) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      socket.off(event, handler);
      resolve(null);
    }, ms);
    function handler(payload) {
      if (!predicate(payload)) return;
      clearTimeout(timer);
      socket.off(event, handler);
      resolve(payload);
    }
    socket.on(event, handler);
  });
}

// 이벤트가 오지 않아야 하는 경우 확인
async function expectNo(socket, event, predicate = () => true, ms = 800) {
  return (await waitFor(socket, event, predicate, ms)) === null;
}

const connected = (socket) =>
  new Promise((resolve) => {
    socket.once('connect', () => resolve(true));
    socket.once('connect_error', (err) => resolve(err.message));
  });

const joinPoll = (socket, pollId) => new Promise((resolve) => socket.emit('poll:join', { pollId }, resolve));

const day = (n) => new Date(Date.now() + 9 * 3600e3 + n * 86400e3).toISOString().slice(0, 10);

async function main() {
  console.log(`\n⚡ 똑타임 실시간 테스트 → ${BASE_URL}\n`);

  // 준비: 방 + 멤버 2명 + 투표
  let r = await call('POST', '/rooms', { body: { name: '실시간 테스트', type: 'team', nickname: '방장', password: '1234' } });
  const roomId = r.data.roomId;
  const admin = { token: r.data.token, id: r.data.member.id };
  r = await call('POST', `/rooms/${roomId}/join`, { body: { nickname: '민수' } });
  const minsu = { token: r.data.token, id: r.data.member.id };
  r = await call('POST', `/rooms/${roomId}/join`, { body: { nickname: '지우' } });
  const jiwoo = { token: r.data.token, id: r.data.member.id };
  const d1 = day(1);
  r = await call('POST', `/rooms/${roomId}/polls`, { token: admin.token, body: { title: '회의', dates: [d1], startTime: '18:00', endTime: '22:00' } });
  const pollId = r.data.poll.id;

  console.log('[연결 / 인증]');
  const sA = connect(admin.token);
  const sM = connect(minsu.token);
  check('방장 연결', (await connected(sA)) === true);
  check('멤버 연결', (await connected(sM)) === true);
  const sBad = connect('garbage.token');
  check('가짜 토큰 → 연결 거부', (await connected(sBad)) === 'unauthorized');

  r = await call('POST', '/rooms', { body: { name: '다른 방', type: 'meetup', nickname: '외부인', password: '1234' } });
  const otherRoom = r.data.roomId;
  const outsider = connect(r.data.token);
  await connected(outsider);
  const outsiderJoin = await joinPoll(outsider, pollId);
  check('다른 방 사람은 이 투표에 못 들어옴', outsiderJoin?.ok === false, outsiderJoin);

  console.log('\n[접속자 표시]');
  let presence = waitFor(sA, 'presence:update', (p) => p.pollId === pollId && p.viewers.length === 1);
  check('방장 투표 입장', (await joinPoll(sA, pollId))?.ok === true);
  check('접속자 1명 (방장)', (await presence)?.viewers?.[0]?.nickname === '방장', await presence);

  presence = waitFor(sA, 'presence:update', (p) => p.pollId === pollId && p.viewers.length === 2);
  await joinPoll(sM, pollId);
  const p2 = await presence;
  check('멤버가 들어오면 방장 화면에 2명', p2?.viewers?.map((v) => v.nickname).sort().join(',') === '민수,방장', p2);

  const sM2 = connect(minsu.token); // 같은 사람이 다른 기기로
  await connected(sM2);
  presence = waitFor(sA, 'presence:update', (p) => p.pollId === pollId);
  await joinPoll(sM2, pollId);
  check('같은 사람이 기기 2개로 봐도 2명', (await presence)?.viewers?.length === 2);

  console.log('\n[시간 칠하기 실시간 반영]');
  const gotAvail = waitFor(sA, 'availability:updated', (p) => p.memberId === minsu.id);
  r = await call('PUT', `/polls/${pollId}/availability`, { token: minsu.token, body: { slots: { [`${d1}T19:00`]: 2, [`${d1}T20:00`]: 2 } } });
  const avail = await gotAvail;
  check('멤버가 저장하면 방장에게 바로 전달', avail?.pollId === pollId && avail?.slots?.[`${d1}T19:00`] === 2 && Object.keys(avail.slots).length === 2, avail);
  check('다른 방 사람에게는 안 감', await expectNo(outsider, 'availability:updated'));

  console.log('\n[투표 상태 변경]');
  const gotConfirm = waitFor(sM, 'poll:updated', (p) => p.poll?.id === pollId && p.poll.status === 'confirmed');
  await call('POST', `/polls/${pollId}/confirm`, { token: admin.token, body: { start: `${d1}T19:00`, end: `${d1}T21:00` } });
  const conf = await gotConfirm;
  check('확정 알림 → 멤버에게 확정 시간 전달', conf?.poll?.confirmedStart === `${d1}T19:00` && conf?.poll?.confirmedEnd === `${d1}T21:00`, conf);

  const gotReopen = waitFor(sM, 'poll:updated', (p) => p.poll?.status === 'open');
  await call('POST', `/polls/${pollId}/reopen`, { token: admin.token });
  check('다시 열기 알림', Boolean(await gotReopen));

  const sJ = connect(jiwoo.token); // 투표 화면 말고 방 대시보드에만 있는 사람
  await connected(sJ);
  const gotCreated = waitFor(sJ, 'poll:created');
  r = await call('POST', `/rooms/${roomId}/polls`, { token: minsu.token, body: { title: '두 번째', dates: [d1], startTime: '18:00', endTime: '20:00' } });
  const poll2 = r.data.poll.id;
  check('새 투표 알림 → 방에 있는 모두에게', (await gotCreated)?.poll?.id === poll2);

  const gotDeleted = waitFor(sJ, 'poll:deleted', (p) => p.pollId === poll2);
  await call('DELETE', `/polls/${poll2}`, { token: admin.token });
  check('투표 삭제 알림', Boolean(await gotDeleted));

  console.log('\n[나가기 / 내보내기]');
  presence = waitFor(sA, 'presence:update', (p) => p.pollId === pollId && p.viewers.length === 1);
  sM.disconnect();
  sM2.disconnect();
  check('멤버가 나가면 접속자 1명으로', Boolean(await presence));

  const jDisconnected = new Promise((resolve) => sJ.once('disconnect', () => resolve(true)));
  await call('DELETE', `/rooms/${roomId}/members/${jiwoo.id}`, { token: admin.token });
  check('내보낸 멤버는 실시간 연결도 끊김', await Promise.race([jDisconnected, new Promise((res) => setTimeout(() => res(false), 3000))]));
  const sJ2 = connect(jiwoo.token);
  check('내보낸 멤버의 토큰으로 다시 연결 → 거부', (await connected(sJ2)) === 'unauthorized');

  const gotRoomDeleted = waitFor(sA, 'room:deleted');
  await call('DELETE', `/rooms/${roomId}`, { token: admin.token });
  check('방 삭제 알림', Boolean(await gotRoomDeleted));

  await call('DELETE', `/rooms/${otherRoom}`, { token: outsider.auth.token });

  console.log(`\n결과: ✅ ${passed}개 통과 / ❌ ${failed}개 실패\n`);
}

main()
  .catch((err) => {
    console.error('\n테스트 실행 중 오류 (서버가 켜져 있나요?):', err.message);
    failed += 1;
  })
  .finally(() => {
    sockets.forEach((s) => s.disconnect());
    process.exit(failed > 0 ? 1 : 0);
  });
