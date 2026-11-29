const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const config = require('../config');
const db = require('../db');
const realtime = require('./realtime');

/**
 * [AI] 실시간 협업 (Socket.io)
 *
 * 채널(socket.io 의 room) 두 종류
 *  - room:<방ID>   : 방에 접속한 모든 연결. 투표 생성/확정/삭제 알림
 *  - poll:<투표ID> : 그 투표 화면을 보고 있는 연결. 시간 칠하기 변경, 접속자 표시
 *
 * 클라이언트 → 서버: poll:join, poll:leave
 * 서버 → 클라이언트: presence:update, availability:updated, poll:created, poll:updated, poll:deleted, room:deleted
 */

// [본인 설명] 실시간 협업 (Socket.io)
// poll은 일정 투표 하나를 뜻한다.
// room은 방 전체를 뜻한다. (투표 여러 개, 방 대시보드 등)
//viewrs는 투표별 접속자를 기록.
//leavePoll 함수는 투표 화면에서 나가기를 처리한다. 
//io.on은 연결할 때 토큰을 검사하고, io.on('connection')에서 연결된 소켓에 대해 poll:join, poll:leave, disconnect 이벤트를 처리한다.
function initSocket(httpServer) {
  const io = new Server(httpServer, {
    cors: config.isProduction ? undefined : { origin: config.clientOrigin },
    serveClient: false,
  });
  realtime.setIO(io);

  // 투표별 접속자: pollId → Map(socketId → 멤버)
  const viewers = new Map();

  function broadcastViewers(pollId) {
    const bySocket = viewers.get(pollId);
    // 한 사람이 폰과 PC 로 동시에 보고 있으면 한 명으로 셈
    const unique = new Map();
    for (const m of bySocket?.values() ?? []) unique.set(m.id, m);
    io.to(realtime.pollChannel(pollId)).emit('presence:update', { pollId, viewers: [...unique.values()] });
  }

  function leavePoll(socket) {
    const pollId = socket.data.pollId;
    if (!pollId) return;
    socket.leave(realtime.pollChannel(pollId));
    socket.data.pollId = null;
    const bySocket = viewers.get(pollId);
    if (bySocket) {
      bySocket.delete(socket.id);
      if (bySocket.size === 0) viewers.delete(pollId);
    }
    broadcastViewers(pollId);
  }

  // 연결할 때 방 토큰(JWT) 확인 → REST API 와 같은 기준
  io.use(async (socket, next) => {
    try {
      const payload = jwt.verify(socket.handshake.auth?.token ?? '', config.jwtSecret);
      const member = await db.get('SELECT id, room_id, nickname, color, role FROM members WHERE id = ?', [
        Number(payload.sub),
      ]);
      if (!member || member.room_id !== payload.rid) throw new Error('no member');
      socket.data.member = { id: member.id, roomId: member.room_id, nickname: member.nickname, color: member.color };
      next();
    } catch {
      next(new Error('unauthorized'));
    }
  });

  io.on('connection', (socket) => {
    const me = socket.data.member;
    socket.join(realtime.roomChannel(me.roomId));

    // 투표 화면에 들어옴
    socket.on('poll:join', async (msg, ack) => {
      try {
        const pollId = Number(msg?.pollId);
        const poll = await db.get('SELECT room_id FROM polls WHERE id = ?', [pollId]);
        if (!poll || poll.room_id !== me.roomId) return ack?.({ ok: false }); // 다른 방 투표는 못 들어감
        if (socket.data.pollId !== pollId) leavePoll(socket); // 다른 투표 보던 중이면 나가기
        socket.join(realtime.pollChannel(pollId));
        socket.data.pollId = pollId;
        if (!viewers.has(pollId)) viewers.set(pollId, new Map());
        viewers.get(pollId).set(socket.id, { id: me.id, nickname: me.nickname, color: me.color });
        broadcastViewers(pollId);
        ack?.({ ok: true });
      } catch (err) {
        console.error('poll:join 오류', err);
        ack?.({ ok: false });
      }
    });

    // 투표 화면에서 나감
    socket.on('poll:leave', () => leavePoll(socket));
    socket.on('disconnect', () => leavePoll(socket));
  });

  return io;
}

module.exports = initSocket;
