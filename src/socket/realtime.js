// 실시간 알림 보내기 도우미.
// 컨트롤러(API)에서 "이 투표를 보는 사람들에게 알려줘" 할 때 사용합니다.
// io 객체는 서버가 켜질 때 socket/index.js 에서 setIO 로 넣어줍니다.

let io = null;

const pollChannel = (pollId) => `poll:${pollId}`;
const roomChannel = (roomId) => `room:${roomId}`;

function setIO(instance) {
  io = instance;
}

// 이 투표 화면을 보고 있는 사람들에게
function toPoll(pollId, event, payload) {
  io?.to(pollChannel(pollId)).emit(event, payload);
}

// 이 방에 접속해 있는 모든 사람에게 (방 대시보드, 투표 화면 모두)
function toRoom(roomId, event, payload) {
  io?.to(roomChannel(roomId)).emit(event, payload);
}

// 내보낸 멤버의 실시간 연결 끊기 (토큰이 남아 있어도 더 이상 알림을 받지 못하게)
async function disconnectMember(roomId, memberId) {
  if (!io) return;
  const sockets = await io.in(roomChannel(roomId)).fetchSockets();
  for (const s of sockets) {
    if (s.data.member?.id === memberId) s.disconnect(true);
  }
}

// 방이 삭제되면 그 방 연결 전부 끊기
async function disconnectRoom(roomId) {
  if (!io) return;
  io.in(roomChannel(roomId)).disconnectSockets(true);
}

module.exports = { setIO, toPoll, toRoom, disconnectMember, disconnectRoom, pollChannel, roomChannel };
