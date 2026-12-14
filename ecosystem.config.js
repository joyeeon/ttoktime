/* [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함 */
// PM2 설정: EC2에서 서버를 백그라운드로 실행하고, 죽으면 자동으로 다시 띄움
// 실행: pm2 start ecosystem.config.js
//[본인 설명] PM2 설정 파일. 서버 이름, 실행할 파일, 자동 재시작, 환경 변수를 정한다.
module.exports = {
  apps: [
    {
      name: 'ttoktime',
      script: 'server.js',
      //[본인 설명] SQLite 파일과 메모리 rate limit을 쓰기 때문에 프로세스는 하나만 띄운다. 여러 개면 서로 기록이 따로 놀게 된다.
      instances: 1, // SQLite + 메모리 rate limit 을 쓰므로 프로세스는 하나만
      autorestart: true,
      //[본인 설명] 메모리를 300MB 넘게 쓰면 재시작한다. 메모리가 작은 프리티어를 보호한다.
      max_memory_restart: '300M',
      //[본인 설명] NODE_ENV=production이면 config.js가 기본 비밀키를 막고, 에러 메시지도 감춘다.
      env: {
        NODE_ENV: 'production',
        PORT: 3000,
      },
    },
  ],
};
