import { io } from 'socket.io-client';
import { roomToken } from '../api/client.js';

// 방마다 실시간 연결 하나씩 (방 대시보드 ↔ 투표 화면을 오가도 연결을 다시 만들지 않음)
const sockets = new Map();

export function getRoomSocket(roomId) {
  const token = roomToken.get(roomId);
  if (!token) return null;

  let socket = sockets.get(roomId);
  // 다시 입장해서 토큰이 바뀌었으면 새로 연결
  if (socket && socket.auth.token !== token) {
    socket.disconnect();
    socket = null;
  }
  if (!socket) {
    // 주소를 안 쓰면 지금 페이지와 같은 서버로 연결 (개발: Vite 프록시, 배포: Nginx)
    socket = io({ auth: { token } });
    sockets.set(roomId, socket);
  }
  return socket;
}

export function closeRoomSocket(roomId) {
  sockets.get(roomId)?.disconnect();
  sockets.delete(roomId);
}
