/* [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함 */
/*
[본인 설명] 서버 설정을 한 곳에 모은다. 값은 .env 파일(환경 변수)에서 읽고, 없으면 기본값을 쓴다.
비밀키 같은 값을 코드에 직접 쓰지 않고 .env로 빼면 git에 올라가지 않는다. (.gitignore에 .env 포함)
*/
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

//[본인 설명] 개발용 기본 비밀키. 배포 서버에서 이 값을 쓰면 안 된다.
const DEFAULT_SECRET = 'dev-only-secret-change-me';

const config = {
  port: Number(process.env.PORT) || 3000,
  isProduction: process.env.NODE_ENV === 'production',
  jwtSecret: process.env.JWT_SECRET || DEFAULT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '30d',
  dbPath: path.resolve(__dirname, '..', process.env.DB_PATH || 'data/ttoktime.db'),
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  clientDistDir: path.join(__dirname, '..', 'client', 'dist'),
  // 디스코드 메시지에 넣을 사이트 주소 (예: http://3.39.184.125). 없으면 요청 주소로 추정
  publicUrl: (process.env.PUBLIC_URL || '').replace(/\/$/, ''),
  // 개발/테스트 전용: 디스코드 대신 이 주소로 웹훅을 보냄 (실제 디스코드에 메시지 안 보내고 확인할 때)
  discordTestSinkUrl: process.env.DISCORD_TEST_SINK_URL || '',
};

/*
[본인 설명] JWT 비밀키가 기본값이면 경고한다.
배포 환경(production)에서는 아예 에러를 던져서 서버가 켜지지 않게 막는다.
기본 비밀키는 코드에 공개돼 있어서, 그대로 쓰면 누구나 가짜 토큰을 만들 수 있기 때문이다.
*/
if (config.jwtSecret === DEFAULT_SECRET) {
  const msg = 'JWT_SECRET이 설정되지 않아 개발용 기본값을 사용합니다. 배포 전에 .env에 꼭 설정하세요.';
  if (config.isProduction) {
    throw new Error(msg);
  }
  console.warn(`⚠️  ${msg}`);
}

module.exports = config;
