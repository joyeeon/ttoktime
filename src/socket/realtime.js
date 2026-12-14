/* [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함 */
// 실시간 알림 보내기 도우미.
// 컨트롤러(API)에서 "이 투표를 보는 사람들에게 알려줘" 할 때 사용합니다.
// io 객체는 서버가 켜질 때 socket/index.js 에서 setIO 로 넣어줍니다.


//[본인 설명] 
// 실시간 알림을 보내기 위해 파일 안에 딱 하나 있는 변수. 
// 서버가 켜질 때 socket/index.js가 만든 Socket.io 객체를 넣는다. 
let io = null;

// [본인 설명] 방에 접속한 모든 연결
const pollChannel = (pollId) => `poll:${pollId}`;

// [본인 설명] 투표 화면을 보고 있는 연결 
const roomChannel = (roomId) => `room:${roomId}`;

function setIO(instance) {
  io = instance;
}

// [본인 설명] 이 투표 화면을 보고 있는 사람들에게
function toPoll(pollId, event, payload) {
  io?.to(pollChannel(pollId)).emit(event, payload);
}

// [본인 설명] 이 방에 접속해 있는 모든 사람에게 (방 대시보드, 투표 화면 모두)
function toRoom(roomId, event, payload) {
  io?.to(roomChannel(roomId)).emit(event, payload);
}

// [본인 설명] 내보낸 멤버의 실시간 연결 끊기 (토큰이 남아 있어도 더 이상 알림을 받지 못하게)
//폰과 pc로 동시에 접속한 경우 연결을 모두 끊기 위해 for 구문을 사용한다.
//REST API는 요청마다 DB에서 멤버를 조회하지만, 소켓은 연결이 끊기기 전까지는 계속 남아있다.
// 따라서 방에 접속한 모든 연결을 가져와서, 내보낸 멤버의 연결만 끊어야 한다.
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
