/* [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함 */
//[본인 설명] npm run test:api. 실제 서버에 요청을 보내서 방, 입장, 권한(401/403), 투표, 추천, 확정, 메모, 캘린더 구독이 기대대로 동작하는지 검사한다.
/* 방/투표 API 통합 테스트
 * 사용법: 서버를 켠 상태에서  npm run test:api
 * 다른 주소로 테스트:  BASE_URL=http://13.124.x.x npm run test:api  (Windows: set BASE_URL=... && npm run test:api)
 */
const BASE = (process.env.BASE_URL || 'http://localhost:3000') + '/api';

let passed = 0;
let failed = 0;

async function call(method, path, { body, token } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(BASE + path, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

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

// 오늘부터 n일 뒤 날짜 (YYYY-MM-DD, 한국 시간)
function day(n) {
  return new Date(Date.now() + 9 * 3600e3 + n * 86400e3).toISOString().slice(0, 10);
}

async function main() {
  console.log(`\n🧪 똑타임 API 테스트 → ${BASE}\n`);

  console.log('[방 만들기 / 입장]');
  // 화면에서 방 종류(팀플/모임)를 고르지 않으므로 type 없이 보냄 → 기본값(team, 모든 기능)
  let r = await call('POST', '/rooms', { body: { name: '클컴 팀플', nickname: '희연', password: '1234' } });
  check('방 만들기 → 201 + 방 ID + 토큰', r.status === 201 && r.data.roomId && r.data.token, r.data);
  {
    const pub = await call('GET', `/rooms/${r.data.roomId}/public`);
    check('방 종류 없이 만들면 기본 team', pub.data.room?.type === 'team', pub.data);
  }
  check('만든 사람은 방장(admin)', r.data.member?.role === 'admin', r.data.member);
  const roomId = r.data.roomId;
  const adminToken = r.data.token;
  const adminId = r.data.member?.id;

  r = await call('POST', '/rooms', { body: { name: '', type: 'team', nickname: 'a', password: '1234' } });
  check('방 이름이 비면 → 400', r.status === 400, r.data);
  r = await call('POST', '/rooms', { body: { name: '방', type: 'party', nickname: 'a', password: '1234' } });
  check('없는 방 종류 → 400', r.status === 400, r.data);
  r = await call('POST', '/rooms', { body: { name: '방', type: 'team', nickname: 'a', password: '12' } });
  check('비밀번호 4자 미만 → 400', r.status === 400, r.data);

  r = await call('GET', `/rooms/${roomId}/public`);
  check('공개 정보 조회 (토큰 없이)', r.status === 200 && r.data.room?.name === '클컴 팀플' && r.data.memberCount === 1, r.data);
  r = await call('GET', '/rooms/NOPE1234/public');
  check('없는 방 → 404', r.status === 404, r.data);

  r = await call('POST', `/rooms/${roomId}/join`, { body: { nickname: '민수', password: 'abcd' } });
  check('새 닉네임으로 입장 → 201, isNew', r.status === 201 && r.data.isNew === true, r.data);
  const memberToken = r.data.token;
  const memberId = r.data.member?.id;

  r = await call('POST', `/rooms/${roomId}/join`, { body: { nickname: '민수', password: 'abcd' } });
  check('같은 닉네임 + 맞는 비밀번호 → 다시 로그인', r.status === 200 && r.data.isNew === false && r.data.member?.id === memberId, r.data);
  r = await call('POST', `/rooms/${roomId}/join`, { body: { nickname: '민수', password: 'wrong' } });
  check('같은 닉네임 + 틀린 비밀번호 → 401', r.status === 401, r.data);
  r = await call('POST', `/rooms/${roomId}/join`, { body: { nickname: '민수' } });
  check('비밀번호 정한 닉네임을 비밀번호 없이 → 401', r.status === 401, r.data);
  r = await call('POST', `/rooms/${roomId}/join`, { body: { nickname: '지우' } });
  check('비밀번호 없이 새 멤버 입장 → 201', r.status === 201 && r.data.isNew === true, r.data);
  const noPwId = r.data.member?.id;
  r = await call('POST', `/rooms/${roomId}/join`, { body: { nickname: '지우', password: '' } });
  check('비밀번호 없는 멤버는 닉네임만으로 재입장', r.status === 200 && r.data.member?.id === noPwId, r.data);
  r = await call('POST', `/rooms/${roomId}/join`, { body: { nickname: '하늘', password: '12' } });
  check('비밀번호를 넣는다면 4자 이상 → 400', r.status === 400, r.data);

  console.log('\n[방 정보 / 권한]');
  r = await call('GET', `/rooms/${roomId}`);
  check('토큰 없이 방 상세 → 401', r.status === 401, r.data);
  r = await call('GET', `/rooms/${roomId}`, { token: 'garbage.token.value' });
  check('가짜 토큰 → 401', r.status === 401, r.data);
  r = await call('GET', `/rooms/${roomId}`, { token: memberToken });
  check('멤버 토큰으로 방 상세 → 멤버 3명', r.status === 200 && r.data.members?.length === 3, r.data);
  check('기본 기능 목록 (팀플)', JSON.stringify(r.data.room?.features) === JSON.stringify(['schedule', 'links', 'notion', 'discord']), r.data.room);

  r = await call('POST', '/rooms', { body: { name: '다른 방', type: 'meetup', nickname: '외부인', password: '1234' } });
  const otherRoomId = r.data.roomId;
  const outsiderToken = r.data.token;
  r = await call('GET', `/rooms/${roomId}`, { token: outsiderToken });
  check('다른 방 토큰으로 접근 → 403', r.status === 403, r.data);

  r = await call('PATCH', `/rooms/${roomId}`, { token: memberToken, body: { name: '바꿈' } });
  check('멤버가 방 설정 변경 → 403', r.status === 403, r.data);
  r = await call('PATCH', `/rooms/${roomId}`, { token: adminToken, body: { discordWebhookUrl: 'https://evil.com/hook' } });
  check('디스코드 웹훅 형식 아님 → 400', r.status === 400, r.data);
  r = await call('PATCH', `/rooms/${roomId}`, {
    token: adminToken,
    body: { name: '클컴 4조', discordWebhookUrl: 'https://discord.com/api/webhooks/123456789/abcDEF_secret-token', features: ['links'] },
  });
  check('방장이 설정 변경 → 이름 바뀜', r.status === 200 && r.data.room?.name === '클컴 4조', r.data);
  check('웹훅 주소는 가려서 응답', r.data.room?.discord?.connected === true && !JSON.stringify(r.data).includes('secret-token'), r.data.room?.discord);
  check('일정(schedule) 기능은 항상 켜짐', r.data.room?.features?.includes('schedule'), r.data.room?.features);

  console.log('\n[일정 투표]');
  const d1 = day(1);
  const d2 = day(2);
  r = await call('POST', `/rooms/${roomId}/polls`, {
    token: memberToken,
    body: { title: '3차 회의', dates: [d2, d1, d1], startTime: '18:00', endTime: '22:00', minDurationMinutes: 120, requiredMemberIds: [adminId] },
  });
  check('투표 만들기 → 201', r.status === 201 && r.data.poll?.id, r.data);
  check('날짜 중복 제거 + 정렬', JSON.stringify(r.data.poll?.dates) === JSON.stringify([d1, d2]), r.data.poll?.dates);
  check('칸 단위는 항상 1시간', r.data.poll?.slotMinutes === 60, r.data.poll);
  const pollId = r.data.poll?.id;

  r = await call('POST', `/rooms/${roomId}/polls`, { token: memberToken, body: { title: 'x', dates: [d1], startTime: '22:00', endTime: '18:00' } });
  check('끝 시각이 시작보다 빠르면 → 400', r.status === 400, r.data);
  r = await call('POST', `/rooms/${roomId}/polls`, { token: memberToken, body: { title: 'x', dates: [d1], startTime: '18:30', endTime: '22:00' } });
  check('시작 시각이 정각이 아니면 → 400', r.status === 400, r.data);
  r = await call('POST', `/rooms/${roomId}/polls`, { token: memberToken, body: { title: 'x', dates: ['2026-02-30'] } });
  check('없는 날짜 → 400', r.status === 400, r.data);
  r = await call('POST', `/rooms/${roomId}/polls`, { token: memberToken, body: { title: 'x', dates: [d1], requiredMemberIds: [999999] } });
  check('다른 방 멤버를 필수 참석자로 → 400', r.status === 400, r.data);

  r = await call('PUT', `/polls/${pollId}/availability`, {
    token: adminToken,
    body: { slots: { [`${d1}T19:00`]: 2, [`${d1}T20:00`]: 2, [`${d1}T21:00`]: 0 } },
  });
  check('방장 응답 저장 (0은 불가라 제외) → 2칸', r.status === 200 && r.data.saved === 2, r.data);
  r = await call('PUT', `/polls/${pollId}/availability`, { token: memberToken, body: { slots: { [`${d1}T19:00`]: 1 } } });
  check('애매(1)는 받지 않음 → 400', r.status === 400, r.data);
  r = await call('PUT', `/polls/${pollId}/availability`, { token: memberToken, body: { slots: { [`${d1}T19:30`]: 2 } } });
  check('정각이 아닌 칸 → 400', r.status === 400, r.data);
  r = await call('PUT', `/polls/${pollId}/availability`, { token: memberToken, body: { slots: { [`${d1}T19:00`]: 2, [`${d1}T20:00`]: 2 } } });
  check('멤버 응답 저장 → 2칸', r.status === 200 && r.data.saved === 2, r.data);
  r = await call('PUT', `/polls/${pollId}/availability`, { token: memberToken, body: { slots: { [`${d1}T08:00`]: 2 } } });
  check('투표 범위 밖 시간 → 400', r.status === 400, r.data);
  r = await call('PUT', `/polls/${pollId}/availability`, { token: memberToken, body: { slots: { [`${d1}T19:00`]: 5 } } });
  check('잘못된 단계 값 → 400', r.status === 400, r.data);
  r = await call('PUT', `/polls/${pollId}/availability`, { token: outsiderToken, body: { slots: {} } });
  check('다른 방 사람이 응답 → 403', r.status === 403, r.data);

  r = await call('PUT', `/polls/${pollId}/availability`, { token: adminToken, body: { slots: { [`${d1}T19:00`]: 2, [`${d1}T20:00`]: 2, [`${d1}T21:00`]: 2 } } });
  check('다시 저장하면 덮어쓰기 (중복 없음)', r.status === 200 && r.data.saved === 3, r.data);

  r = await call('GET', `/polls/${pollId}`, { token: memberToken });
  check('투표 상세 → 응답자 2명', r.status === 200 && Object.keys(r.data.responses || {}).length === 2, r.data);
  check('방장 응답 내용 확인', r.data.responses?.[adminId]?.[`${d1}T21:00`] === 2, r.data.responses);
  check('필수 참석자 = 방장', JSON.stringify(r.data.requiredMemberIds) === JSON.stringify([adminId]), r.data.requiredMemberIds);

  r = await call('GET', `/rooms/${roomId}/polls`, { token: memberToken });
  check('투표 목록 → 응답자 수 2', r.status === 200 && r.data.polls?.[0]?.respondentCount === 2, r.data);

  console.log('\n[스마트 추천]');
  // 방장: 19, 20, 21시 / 멤버: 19, 20시 / 최소 2시간 / 필수: 방장
  r = await call('GET', `/polls/${pollId}/recommendations`, { token: memberToken });
  const recos = r.data.recommendations || [];
  check('1순위: 19~21시, 2명 모두', r.status === 200 && recos[0]?.start === `${d1}T19:00` && recos[0]?.end === `${d1}T21:00` && recos[0]?.count === 2, recos);
  check('2순위: 20~22시, 1명 (멤버는 21시 안 됨)', recos[1]?.start === `${d1}T20:00` && recos[1]?.count === 1 && recos[1]?.missingIds?.length === 2, recos);
  check('필수 참석자(방장)가 안 되는 18~20시는 제외', !recos.some((x) => x.start === `${d1}T18:00`), recos);
  check('조건 함께 응답 (최소 2시간, 필수 1명)', r.data.conditions?.minDurationMinutes === 120 && r.data.conditions?.requiredMemberIds?.length === 1, r.data.conditions);
  r = await call('GET', `/polls/${pollId}/recommendations`, { token: outsiderToken });
  check('다른 방 사람 추천 조회 → 403', r.status === 403, r.data);

  r = await call('GET', '/polls/999999', { token: memberToken });
  check('없는 투표 → 404', r.status === 404, r.data);

  console.log('\n[확정 / 마감]');
  r = await call('POST', `/polls/${pollId}/confirm`, { token: memberToken, body: { start: `${d1}T19:00`, end: `${d1}T20:00` } });
  check('멤버가 확정 → 403', r.status === 403, r.data);
  r = await call('POST', `/polls/${pollId}/confirm`, { token: adminToken, body: { start: `${d1}T19:15`, end: `${d1}T20:00` } });
  check('칸 단위가 안 맞으면 → 400', r.status === 400, r.data);
  r = await call('POST', `/polls/${pollId}/confirm`, { token: adminToken, body: { start: `${d1}T21:00`, end: `${d1}T23:00` } });
  check('투표 시간 범위 밖 → 400', r.status === 400, r.data);
  r = await call('POST', `/polls/${pollId}/confirm`, { token: adminToken, body: { start: `${d1}T19:00`, end: `${d1}T20:00` } });
  check('방장이 확정 → confirmed', r.status === 200 && r.data.poll?.status === 'confirmed' && r.data.poll?.confirmedEnd === `${d1}T20:00`, r.data);

  r = await call('PUT', `/polls/${pollId}/availability`, { token: memberToken, body: { slots: {} } });
  check('확정된 투표에 응답 → 409', r.status === 409, r.data);

  r = await call('GET', `/rooms/${roomId}`, { token: memberToken });
  check('방 상세에 다가오는 일정 표시', r.data.upcoming?.length === 1 && r.data.upcoming[0].pollId === pollId, r.data.upcoming);

  r = await call('POST', `/polls/${pollId}/reopen`, { token: adminToken });
  check('다시 열기 → open', r.status === 200 && r.data.poll?.status === 'open' && r.data.poll?.confirmedStart === null, r.data);
  r = await call('POST', `/polls/${pollId}/close`, { token: adminToken });
  check('마감 → closed', r.status === 200 && r.data.poll?.status === 'closed', r.data);

  console.log('\n[링크보드 / 노션]');
  r = await call('POST', `/rooms/${roomId}/links`, { token: adminToken, body: { url: 'https://github.com/joyeeon/ttoktime' } });
  check('링크 추가 → 201, 서비스 자동 구분', r.status === 201 && r.data.link?.service === 'github', r.data);
  const adminLinkId = r.data.link?.id;
  r = await call('POST', `/rooms/${roomId}/links`, { token: memberToken, body: { url: 'http://169.254.169.254/latest/meta-data/' } });
  check('내부 주소 링크: 저장은 되지만 미리보기는 차단', r.status === 201 && r.data.preview?.blocked === true && r.data.link?.title === '169.254.169.254', r.data);
  const memberLinkId = r.data.link?.id;
  r = await call('POST', `/rooms/${roomId}/links`, { token: memberToken, body: { url: 'javascript:alert(1)' } });
  check('javascript: 링크 → 400', r.status === 400, r.data);
  r = await call('GET', `/rooms/${roomId}/links`, { token: memberToken });
  check('링크 목록 2개 (최근 것 먼저, 등록한 사람 이름)', r.data.links?.length === 2 && r.data.links[0].id === memberLinkId && r.data.links[0].createdByName === '민수', r.data);
  r = await call('DELETE', `/links/${adminLinkId}`, { token: memberToken });
  check('남이 올린 링크는 멤버가 못 지움 → 403', r.status === 403, r.data);
  r = await call('DELETE', `/links/${adminLinkId}`, { token: outsiderToken });
  check('다른 방 사람이 지우기 → 404', r.status === 404, r.data);
  r = await call('DELETE', `/links/${memberLinkId}`, { token: adminToken });
  check('방장은 남의 링크도 지울 수 있음', r.status === 200, r.data);
  r = await call('PATCH', `/rooms/${roomId}`, { token: adminToken, body: { notionUrl: 'https://evil.com/notion.site' } });
  check('노션이 아닌 주소 → 400', r.status === 400, r.data);
  r = await call('PATCH', `/rooms/${roomId}`, { token: adminToken, body: { notionUrl: 'https://team4.notion.site/Page-abc123' } });
  check('게시된 노션 주소 등록', r.status === 200 && r.data.room?.notionUrl === 'https://team4.notion.site/Page-abc123', r.data);

  console.log('\n[방 홈: 고정한 투표]');
  r = await call('GET', `/rooms/${roomId}`, { token: memberToken });
  check('고정 안 했으면 홈에 크게 보일 투표 없음', r.status === 200 && r.data.featured === null, r.data.featured);
  r = await call('POST', `/rooms/${roomId}/polls`, { token: memberToken, body: { title: '다음 회의', dates: [d2], startTime: '18:00', endTime: '20:00' } });
  const nextPollId = r.data.poll?.id;
  r = await call('GET', `/rooms/${roomId}`, { token: memberToken });
  check('진행 중 투표가 있어도 고정 전에는 자동으로 올라가지 않음', r.data.featured === null, r.data.featured);
  r = await call('PATCH', `/rooms/${roomId}`, { token: memberToken, body: { pinnedPollId: pollId } });
  check('멤버는 투표 고정 못 함 → 403', r.status === 403, r.data);
  r = await call('PATCH', `/rooms/${roomId}`, { token: adminToken, body: { pinnedPollId: 999999 } });
  check('없는/다른 방 투표 고정 → 400', r.status === 400, r.data);
  r = await call('PATCH', `/rooms/${roomId}`, { token: adminToken, body: { pinnedPollId: pollId } });
  check('방장이 투표 고정', r.status === 200 && r.data.room?.pinnedPollId === pollId, r.data.room);
  r = await call('GET', `/rooms/${roomId}`, { token: memberToken });
  check('고정한 투표가 홈에 크게 보임', r.data.featured?.pollId === pollId && r.data.featured?.reason === 'pinned', r.data.featured);
  r = await call('PATCH', `/rooms/${roomId}`, { token: adminToken, body: { pinnedPollId: nextPollId } });
  r = await call('GET', `/rooms/${roomId}`, { token: memberToken });
  check('다른 투표를 고정하면 그 투표로 바뀜 (하나만)', r.data.featured?.pollId === nextPollId, r.data.featured);
  r = await call('PATCH', `/rooms/${roomId}`, { token: adminToken, body: { pinnedPollId: null } });
  r = await call('GET', `/rooms/${roomId}`, { token: memberToken });
  check('고정 해제 → 크게 보일 투표 없음', r.data.featured === null, r.data.featured);
  await call('PATCH', `/rooms/${roomId}`, { token: adminToken, body: { pinnedPollId: pollId } });

  console.log('\n[날짜만 투표]');
  const manyDays = Array.from({ length: 40 }, (_, i) => day(i + 1));
  r = await call('POST', `/rooms/${roomId}/polls`, { token: memberToken, body: { title: '송년회', mode: 'time', dates: manyDays } });
  check('시간 투표는 날짜 22개 이상 → 400', r.status === 400, r.data);
  r = await call('POST', `/rooms/${roomId}/polls`, { token: memberToken, body: { title: '3주 회의', mode: 'time', dates: manyDays.slice(0, 21), startTime: '09:00', endTime: '22:00' } });
  check('시간 투표는 3주(21개)까지 가능', r.status === 201 && r.data.poll?.dates.length === 21, r.data);
  if (r.data.poll) await call('DELETE', `/polls/${r.data.poll.id}`, { token: adminToken });
  r = await call('POST', `/rooms/${roomId}/polls`, { token: memberToken, body: { title: '송년회', mode: 'date', dates: manyDays, startTime: '18:00', endTime: '20:00' } });
  const datePoll = r.data.poll;
  check('날짜만 투표: 날짜 40개 가능, 시간은 하루 한 칸으로 고정', r.status === 201 && datePoll?.mode === 'date' && datePoll.dates.length === 40 && datePoll.slotMinutes === 1440 && datePoll.startTime === '00:00' && datePoll.endTime === '24:00', datePoll);
  r = await call('POST', `/rooms/${roomId}/polls`, { token: memberToken, body: { title: 'x', mode: 'date', dates: Array.from({ length: 92 }, (_, i) => day(i + 1)) } });
  check('날짜만 투표는 세 달(92개)까지 가능', r.status === 201, r.data);
  if (r.data.poll) await call('DELETE', `/polls/${r.data.poll.id}`, { token: adminToken });
  r = await call('POST', `/rooms/${roomId}/polls`, { token: memberToken, body: { title: 'x', mode: 'date', dates: Array.from({ length: 93 }, (_, i) => day(i + 1)) } });
  check('날짜만 투표도 93개 이상 → 400', r.status === 400, r.data);
  r = await call('POST', `/rooms/${roomId}/polls`, { token: memberToken, body: { title: 'x', mode: 'week', dates: [d1] } });
  check('없는 투표 방식 → 400', r.status === 400, r.data);
  r = await call('PUT', `/polls/${datePoll.id}/availability`, { token: memberToken, body: { slots: { [`${manyDays[2]}T19:00`]: 2 } } });
  check('날짜만 투표에 시간 칸 저장 → 400', r.status === 400, r.data);
  r = await call('PUT', `/polls/${datePoll.id}/availability`, { token: memberToken, body: { slots: { [`${manyDays[2]}T00:00`]: 2, [`${manyDays[30]}T00:00`]: 2 } } });
  check('날짜 칸 저장', r.status === 200 && r.data.saved === 2, r.data);
  r = await call('PUT', `/polls/${datePoll.id}/availability`, { token: adminToken, body: { slots: { [`${manyDays[30]}T00:00`]: 2 } } });
  r = await call('GET', `/polls/${datePoll.id}/recommendations`, { token: adminToken });
  const top = r.data.recommendations?.[0];
  check('추천 1순위 = 둘 다 되는 날 (하루 전체)', top?.start === `${manyDays[30]}T00:00` && top?.end === `${manyDays[30]}T24:00` && top?.count === 2, r.data.recommendations);
  r = await call('POST', `/polls/${datePoll.id}/confirm`, { token: adminToken, body: { start: `${manyDays[30]}T00:00`, end: `${manyDays[30]}T24:00` } });
  check('날짜로 확정', r.status === 200 && r.data.poll?.confirmedStart === `${manyDays[30]}T00:00` && r.data.poll?.confirmedEnd === `${manyDays[30]}T24:00`, r.data);

  console.log('\n[날짜별 메모]');
  r = await call('POST', `/polls/${datePoll.id}/memos`, { token: memberToken, body: { date: manyDays[30], content: '이날은 저녁만 돼요' } });
  const memoA = r.data.memo;
  check('멤버가 후보 날짜에 메모 쓰기 → 201', r.status === 201 && memoA?.date === manyDays[30] && memoA?.nickname, r.data);
  r = await call('POST', `/polls/${datePoll.id}/memos`, { token: adminToken, body: { date: manyDays[2], content: '장소 후보: 강남' } });
  const memoB = r.data.memo;
  r = await call('POST', `/polls/${datePoll.id}/memos`, { token: memberToken, body: { date: day(200), content: 'x' } });
  check('후보 날짜가 아니면 → 400', r.status === 400, r.data);
  r = await call('POST', `/polls/${datePoll.id}/memos`, { token: memberToken, body: { date: manyDays[2], content: '가'.repeat(201) } });
  check('200자 넘으면 → 400', r.status === 400, r.data);
  r = await call('POST', `/polls/${datePoll.id}/memos`, { token: memberToken, body: { date: manyDays[2], content: '   ' } });
  check('빈 메모 → 400', r.status === 400, r.data);
  r = await call('GET', `/polls/${datePoll.id}/memos`, { token: outsiderToken });
  check('다른 방 사람은 메모 못 봄 → 403', r.status === 403, r.data);
  r = await call('GET', `/polls/${datePoll.id}/memos`, { token: memberToken });
  check('메모 목록: 날짜순', r.status === 200 && r.data.memos?.length === 2 && r.data.memos[0].id === memoB?.id, r.data.memos);
  r = await call('DELETE', `/polls/${datePoll.id}/memos/${memoB?.id}`, { token: memberToken });
  check('남의 메모 지우기 → 403', r.status === 403, r.data);
  r = await call('DELETE', `/polls/${datePoll.id}/memos/${memoA?.id}`, { token: memberToken });
  check('내 메모 지우기 → 200', r.status === 200, r.data);
  r = await call('DELETE', `/polls/${datePoll.id}/memos/${memoB?.id}`, { token: adminToken });
  check('방장은 지울 수 있음 → 200', r.status === 200, r.data);
  r = await call('DELETE', `/polls/${datePoll.id}/memos/${memoB?.id}`, { token: adminToken });
  check('이미 지운 메모 → 404', r.status === 404, r.data);
  await call('POST', `/polls/${datePoll.id}/memos`, { token: memberToken, body: { date: manyDays[30], content: '투표 지우면 같이 지워짐' } });

  console.log('\n[캘린더 구독 (.ics)]');
  const ROOT = BASE.replace(/\/api$/, '');
  r = await call('GET', `/rooms/${roomId}`, { token: memberToken });
  const calPath = r.data.calendarPath;
  check('방 상세에 구독 주소가 있다', typeof calPath === 'string' && calPath.includes('/calendar.ics?key='), calPath);
  let res = await fetch(`${ROOT}/api/rooms/${roomId}/calendar.ics`);
  check('키 없이 → 404', res.status === 404, res.status);
  res = await fetch(`${ROOT}/api/rooms/${roomId}/calendar.ics?key=wrongkey`);
  check('틀린 키 → 404', res.status === 404, res.status);
  res = await fetch(ROOT + calPath);
  const ics = await res.text();
  check('맞는 키 → text/calendar', res.status === 200 && res.headers.get('content-type').startsWith('text/calendar') && ics.startsWith('BEGIN:VCALENDAR'), res.status);
  const dayStamp = manyDays[30].replace(/-/g, '');
  check('날짜만 확정 일정 → 종일 일정', ics.includes(`DTSTART;VALUE=DATE:${dayStamp}`) && ics.includes('SUMMARY:송년회'), ics.slice(0, 400));
  check('모든 줄이 75바이트 이하 + CRLF', ics.split('\r\n').every((l) => Buffer.byteLength(l) <= 75) && !/[^\r]\n/.test(ics));
  r = await call('POST', `/rooms/${roomId}/calendar/reset`, { token: memberToken });
  check('멤버는 키 재발급 못 함 → 403', r.status === 403, r.data);
  r = await call('POST', `/rooms/${roomId}/calendar/reset`, { token: adminToken });
  check('방장 키 재발급 → 새 주소', r.status === 200 && r.data.calendarPath !== calPath, r.data);
  res = await fetch(ROOT + calPath);
  check('예전 구독 주소 → 404', res.status === 404, res.status);
  res = await fetch(ROOT + r.data.calendarPath);
  check('새 구독 주소 → 200', res.status === 200, res.status);

  r = await call('DELETE', `/polls/${datePoll.id}`, { token: adminToken });

  console.log('\n[멤버 내보내기 / 삭제]');
  r = await call('DELETE', `/rooms/${roomId}/members/${adminId}`, { token: adminToken });
  check('자기 자신 내보내기 → 400', r.status === 400, r.data);
  r = await call('DELETE', `/rooms/${roomId}/members/${memberId}`, { token: adminToken });
  check('멤버 내보내기 → 200', r.status === 200, r.data);
  r = await call('GET', `/rooms/${roomId}`, { token: memberToken });
  check('내보내진 멤버의 토큰 → 401', r.status === 401, r.data);

  r = await call('DELETE', `/polls/${pollId}`, { token: adminToken });
  check('투표 삭제 → 200', r.status === 200, r.data);
  r = await call('GET', `/rooms/${roomId}`, { token: adminToken });
  check('고정한 투표를 지우면 고정이 풀리고 큰 투표 없음', r.data.room?.pinnedPollId === null && r.data.featured === null, { room: r.data.room?.pinnedPollId, featured: r.data.featured });
  r = await call('DELETE', `/rooms/${roomId}`, { token: adminToken });
  check('방 삭제 → 200', r.status === 200, r.data);
  r = await call('GET', `/rooms/${roomId}/public`);
  check('삭제된 방 → 404', r.status === 404, r.data);

  // 테스트로 만든 다른 방 정리
  await call('DELETE', `/rooms/${otherRoomId}`, { token: outsiderToken });

  console.log(`\n결과: ✅ ${passed}개 통과 / ❌ ${failed}개 실패\n`);
  process.exit(failed > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error('\n테스트 실행 중 오류 (서버가 켜져 있나요?):', err.message);
  process.exit(1);
});
