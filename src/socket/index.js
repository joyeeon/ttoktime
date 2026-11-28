const { Server } = require('socket.io');
const config = require('../config');

// 실시간 협업은 7단계에서 구현합니다. 지금은 연결만 받아둡니다.
function initSocket(httpServer) {
  const io = new Server(httpServer, {
    cors: config.isProduction ? undefined : { origin: config.clientOrigin },
  });

  io.on('connection', (socket) => {
    socket.on('disconnect', () => {});
  });

  return io;
}

module.exports = initSocket;
