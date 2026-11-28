const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const DEFAULT_SECRET = 'dev-only-secret-change-me';

const config = {
  port: Number(process.env.PORT) || 3000,
  isProduction: process.env.NODE_ENV === 'production',
  jwtSecret: process.env.JWT_SECRET || DEFAULT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '30d',
  dbPath: path.resolve(__dirname, '..', process.env.DB_PATH || 'data/ttoktime.db'),
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  clientDistDir: path.join(__dirname, '..', 'client', 'dist'),
};

if (config.jwtSecret === DEFAULT_SECRET) {
  const msg = 'JWT_SECRET이 설정되지 않아 개발용 기본값을 사용합니다. 배포 전에 .env에 꼭 설정하세요.';
  if (config.isProduction) {
    throw new Error(msg);
  }
  console.warn(`⚠️  ${msg}`);
}

module.exports = config;
