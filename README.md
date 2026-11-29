# 똑타임 (TtokTime)

> 우리 시간, 똑 맞춰드릴게요.

팀플과 모임을 위한 일정 조율 서비스입니다. 회원가입 없이 링크 하나로 입장하고, 방 안에서 일정 투표, 링크보드, 노션, 디스코드 알림을 함께 사용할 수 있습니다.

- 기능 명세서: [docs/spec.md](docs/spec.md)
- DB 설계: [docs/db-design.md](docs/db-design.md)
- 배포 가이드 (EC2 + VPC): [docs/deploy.md](docs/deploy.md)
- 테스트 가이드 (기능별 확인 방법 + 자동 테스트): [docs/testing.md](docs/testing.md)

## 기술 스택

| 구분 | 기술 |
|---|---|
| Frontend | React 18 (JSX) + Vite, React Router |
| Backend | Node.js, Express, Socket.io |
| Database | SQLite3 |
| 인증 | bcryptjs + jsonwebtoken (방 단위 토큰) |

## 폴더 구조

```text
ttoktime/
├── server.js              # 서버 시작점 (Express + Socket.io)
├── src/
│   ├── config.js          # 환경변수 (.env)
│   ├── db/                # SQLite 연결, 테이블 생성
│   ├── routes/            # API 라우터 (/api/...)
│   ├── controllers/       # 요청 처리 로직
│   ├── middlewares/       # 인증, 에러 처리
│   ├── socket/            # 실시간 협업 (Socket.io)
│   └── utils/             # 검증, 시간 계산, 랜덤 ID
├── scripts/               # API / 실시간 자동 테스트
├── client/                # React 프론트엔드 (Vite)
│   ├── src/
│   │   ├── pages/         # 화면 (홈, 방, 투표)
│   │   ├── components/
│   │   ├── api/           # fetch 래퍼, 방 토큰 관리
│   │   └── styles/
│   └── vite.config.js     # 개발 중 /api → 3000 프록시
├── data/                  # SQLite 파일 (자동 생성)
└── docs/                  # 기획 문서
```

## 실행 방법 (개발)

터미널 두 개를 엽니다.

```bash
# 처음 한 번
npm install
npm --prefix client install
copy .env.example .env      # macOS/Linux: cp .env.example .env

# 터미널 1: 백엔드 (http://localhost:3000)
npm run dev

# 터미널 2: 프론트엔드 (http://localhost:5173)
npm run client
```

브라우저에서 **http://localhost:5173** 에 접속합니다.

## API 자동 테스트

서버를 켠 상태에서 다른 터미널에서 실행합니다.

```bash
npm run test:api
```

방 만들기, 입장, 권한 검사, 일정 투표 생성/응답/확정, 삭제까지 58개 시나리오를 검사합니다.

```bash
npm run test:realtime
```

실시간 협업(Socket.io) 18개 시나리오: 토큰 인증, 접속자 표시, 시간 칠하기 즉시 반영, 확정 알림, 내보낸 멤버 연결 끊기 등.

```bash
npm run test:discord
```

디스코드 알림 + 리마인더 17개 시나리오. 서버를 켤 필요 없이 스스로 테스트 서버와 가짜 디스코드를 띄워서 검사합니다 (실제 디스코드로는 보내지 않음).

```bash
npm run test:links
```

링크 미리보기 SSRF 방어 19개 시나리오: EC2 메타데이터(169.254.169.254), localhost, 사설망, IP 숫자/16진수 우회 주소 차단, 미리보기 정보 추출.
배포한 서버를 검사하려면 주소를 넘겨주세요. (Windows PowerShell: `$env:BASE_URL="http://서버주소"; npm run test:api`)

## 실행 방법 (배포)

AWS EC2 배포 전체 과정은 [docs/deploy.md](docs/deploy.md)를 보세요.

```bash
npm install
npm run build                    # React 빌드 → client/dist
pm2 start ecosystem.config.js    # NODE_ENV=production 으로 실행
```

서버 하나(3000번 포트)가 API와 화면을 함께 제공하고, 앞에 Nginx(80번)가 붙습니다.
