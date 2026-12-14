/* [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함 */
const fs = require('fs');
const path = require('path');
const http = require('http');
const express = require('express');
const cors = require('cors');

const config = require('./src/config');
const initDB = require('./src/db/init');
const apiRoutes = require('./src/routes');
const initSocket = require('./src/socket');
const { startReminderScheduler } = require('./src/services/reminders');
const { notFound, errorHandler } = require('./src/middlewares/errorHandler');

const app = express();
const server = http.createServer(app);

// Nginx 뒤에서 실행될 때 실제 접속자 IP를 알기 위해 (rate limit 등)
app.set('trust proxy', 1);

// [본인 설명] 개발 중에는 Vite 개발 서버에서 오는 요청 허용
if (!config.isProduction) {
  app.use(cors({ origin: config.clientOrigin }));
}
app.use(express.json({ limit: '1mb' }));

// API
app.use('/api', apiRoutes);
app.use('/api', notFound);

// React 빌드 결과물 제공 (npm run build 후)
// [본인 설명] React 빌드 결과물이 있는지 판단한다. 있는 경우, 즉 배포한 경우에는 API에 React 빌드 결과물을 제공하고, 없는 경우에는 개발 중이라는 안내 메시지를 제공한다.
const hasClientBuild = fs.existsSync(path.join(config.clientDistDir, 'index.html'));
if (hasClientBuild) {
  app.use(express.static(config.clientDistDir));
  // SPA: /r/abc 같은 주소로 바로 들어와도 index.html을 돌려줌
  app.get('*', (req, res) => {
    res.sendFile(path.join(config.clientDistDir, 'index.html'));
  });
} else {
  app.get('/', (req, res) => {
    res.type('text').send(
      '똑타임 API 서버가 실행 중이에요.\n개발 중에는 http://localhost:5173 (npm run client) 에서 화면을 보세요.'
    );
  });
}

app.use(errorHandler);


//[본인 설명] 서버 시작 함수 정의
async function start() {
  try {
    await initDB();
    initSocket(server); // 실시간 협업 (src/socket)
    startReminderScheduler(); // 확정 일정 리마인더 (src/services/reminders.js)
    server.listen(config.port, () => {
      console.log('⏰ 똑타임 서버가 시작되었어요!');
      console.log(`🚀 API: http://localhost:${config.port}/api/health`);
      if (!hasClientBuild) {
        console.log(`💻 화면(개발): ${config.clientOrigin}  ← 다른 터미널에서 npm run client`);
      }
    });
  } catch (err) {
    console.error('❌ 서버 시작 실패:', err);
    process.exit(1);
  }
}

start();
