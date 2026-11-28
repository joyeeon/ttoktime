// PM2 설정: EC2에서 서버를 백그라운드로 실행하고, 죽으면 자동으로 다시 띄움
// 실행: pm2 start ecosystem.config.js
module.exports = {
  apps: [
    {
      name: 'ttoktime',
      script: 'server.js',
      instances: 1, // SQLite + 메모리 rate limit 을 쓰므로 프로세스는 하나만
      autorestart: true,
      max_memory_restart: '300M',
      env: {
        NODE_ENV: 'production',
        PORT: 3000,
      },
    },
  ],
};
