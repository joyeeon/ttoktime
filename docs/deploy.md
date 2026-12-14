# 똑타임 배포 가이드 (AWS EC2 + 직접 만든 VPC)

- 리전: **서울 (ap-northeast-2)**
- VPC 대역: **70.70.0.0/16** (분반 7)
- 서버: **Amazon Linux 2023** (Ubuntu 24.04 도 가능) + Node.js 20 + Nginx + PM2
- 스크립트(`deploy/*.sh`)는 두 OS 를 자동으로 구분해요. 아래 명령어에서 다른 부분만 따로 표시했어요.

---

## 0. 전체 구조

```
                         인터넷
                            │
                ┌───────────┴───────────┐
                │  인터넷 게이트웨이 (IGW) │
                └───────────┬───────────┘
 VPC 70.70.0.0/16           │
 ┌──────────────────────────┼──────────────────────────┐
 │ 퍼블릭 서브넷 70.70.1.0/24 │  라우팅: 0.0.0.0/0 → IGW   │
 │  ┌───────────────────────┴───────────────────────┐  │
 │  │ EC2 (보안 그룹: 22=내 IP만, 80/443=모두)          │  │
 │  │                                               │  │
 │  │  Nginx :80  ──프록시──▶  Node(Express) :3000    │  │
 │  │                          ├ API (/api)         │  │
 │  │                          ├ React 화면          │  │
 │  │                          ├ Socket.io          │  │
 │  │                          └ SQLite (data/)     │  │
 │  │  PM2: Node 가 죽으면 자동 재시작                 │  │
 │  └───────────────────────────────────────────────┘  │
 └─────────────────────────────────────────────────────┘
```

**3000번 포트는 밖에서 열지 않아요.** 외부 요청은 Nginx(80)를 거쳐서만 Node 서버로 가요.

**백업**: 매일 04:00(한국 시간)에 EC2 → **S3** 로 DB 스냅샷을 올려요. EC2 에 붙인 **IAM 역할**로 권한을 받아서 서버에는 액세스 키가 없어요. (13번)

```
 EC2 ──(IAM 역할: 이 버킷의 ttoktime/ 에만 읽기·쓰기)──▶ S3 버킷 (퍼블릭 차단, 30일 지나면 자동 삭제)
```

---

## 1. VPC 만들기

AWS 콘솔 → 오른쪽 위 리전을 **서울**로 → **VPC** 서비스 → **VPC 생성**

**"VPC 등"**(VPC and more)을 고르면 서브넷, 인터넷 게이트웨이, 라우팅 테이블까지 한 번에 만들어져요.

| 항목 | 값 |
|---|---|
| 생성할 리소스 | **VPC 등** |
| 이름 태그 자동 생성 | `ttoktime` |
| IPv4 CIDR 블록 | **`70.70.0.0/16`** |
| IPv6 CIDR 블록 | 없음 |
| 테넌시 | 기본값 |
| 가용 영역(AZ) 수 | **1** |
| 퍼블릭 서브넷 수 | **1** |
| 프라이빗 서브넷 수 | **0** |
| 서브넷 CIDR 블록 사용자 지정 | 퍼블릭 서브넷: **`70.70.1.0/24`** |
| NAT 게이트웨이 | **없음** (요금 발생하므로 꼭 없음) |
| VPC 엔드포인트 | 없음 |
| DNS 호스트 이름 / DNS 확인 | 둘 다 **활성화** |

→ **VPC 생성** 클릭

### 만들어진 것 확인 (발표 때 설명할 부분)
| 리소스 | 이름(예시) | 역할 |
|---|---|---|
| VPC | `ttoktime-vpc` | 70.70.0.0/16, 나만의 네트워크 공간 |
| 서브넷 | `ttoktime-subnet-public1-ap-northeast-2a` | 70.70.1.0/24, EC2 가 들어갈 곳 |
| 인터넷 게이트웨이 | `ttoktime-igw` | VPC ↔ 인터넷 연결 통로 |
| 라우팅 테이블 | `ttoktime-rtb-public` | `0.0.0.0/0 → igw-...` 규칙이 있어야 인터넷 연결됨 |

**꼭 확인:** VPC → 라우팅 테이블 → `ttoktime-rtb-public` → **라우팅** 탭에 `0.0.0.0/0 → igw-xxxx`가 있는지, **서브넷 연결** 탭에 퍼블릭 서브넷이 연결돼 있는지.

---

## 2. 보안 그룹 만들기

VPC → 보안 그룹 → **보안 그룹 생성**

| 항목 | 값 |
|---|---|
| 이름 | `ttoktime-sg` |
| VPC | **`ttoktime-vpc`** (기본 VPC 아님!) |

**인바운드 규칙**
| 유형 | 포트 | 소스 | 이유 |
|---|---|---|---|
| SSH | 22 | **내 IP** | 서버 접속은 나만 |
| HTTP | 80 | 0.0.0.0/0 | 누구나 웹사이트 접속 |
| HTTPS | 443 | 0.0.0.0/0 | 도메인 + HTTPS 붙일 때 |

아웃바운드는 기본값(전체 허용) 그대로. 나중에 디스코드 알림, 링크 미리보기에서 서버가 밖으로 요청을 보내야 해요.

> 학교 ↔ 집처럼 장소가 바뀌면 내 IP가 바뀌어서 SSH 접속이 안 돼요. 그때는 22번 규칙의 소스를 다시 "내 IP"로 수정하세요.

---

## 3. EC2 만들기

EC2 → **인스턴스 시작**

| 항목 | 값 |
|---|---|
| 이름 | `ttoktime-server` |
| AMI | **Amazon Linux 2023 AMI** (프리 티어 사용 가능) — Ubuntu Server 24.04 LTS 도 가능 |
| 인스턴스 유형 | **t2.micro** 또는 **t3.micro** (프리 티어 표시된 것) |
| 키 페어 | **새 키 페어 생성** → 이름 `ttoktime-key`, RSA, **.pem** → 다운로드된 파일 잘 보관 |

**네트워크 설정 → "편집"** 을 눌러서:
| 항목 | 값 |
|---|---|
| VPC | **`ttoktime-vpc`** |
| 서브넷 | **퍼블릭 서브넷** (`...public1...`) |
| 퍼블릭 IP 자동 할당 | **활성화** |
| 방화벽(보안 그룹) | **기존 보안 그룹 선택** → `ttoktime-sg` |

스토리지: 기본 8GB 그대로 (프리 티어는 30GB까지 무료) → **인스턴스 시작**

---

## 4. 탄력적 IP 붙이기 (IP 고정)

EC2를 껐다 켜면 공인 IP가 바뀌어요. 발표 때 주소가 바뀌면 곤란하니까 고정 IP를 붙여요.

EC2 → 네트워크 및 보안 → **탄력적 IP** → **탄력적 IP 주소 할당** → 할당된 IP 선택 → 작업 → **탄력적 IP 주소 연결** → 인스턴스 `ttoktime-server` 선택

이 IP가 시연 주소예요. 예: `http://3.38.xxx.xxx`

> 탄력적 IP는 **인스턴스에 연결해 두면** 추가 요금이 거의 없지만, 연결 안 한 채로 두면 요금이 나와요. 과제가 끝나면 인스턴스 종료 + 탄력적 IP 릴리스까지 하세요.

---

## 5. 서버 접속 (Windows PowerShell)

다운로드한 `ttoktime-key.pem`을 예를 들어 `C:\Users\PC\.ssh\` 로 옮겨요. **프로젝트 폴더에는 두지 마세요** (`.gitignore`에 `*.pem`을 넣어두긴 했어요).

**처음 한 번: 키 파일 권한 정리** (안 하면 "UNPROTECTED PRIVATE KEY FILE" 에러)
```powershell
icacls C:\Users\PC\.ssh\ttoktime-key.pem /inheritance:r
icacls C:\Users\PC\.ssh\ttoktime-key.pem /grant:r "$($env:USERNAME):R"
```

**접속** (사용자 이름이 OS 마다 달라요)
```powershell
# Amazon Linux
ssh -i C:\Users\PC\.ssh\ttoktime-key.pem ec2-user@탄력적IP

# Ubuntu 라면
ssh -i C:\Users\PC\.ssh\ttoktime-key.pem ubuntu@탄력적IP
```
처음 접속하면 `yes` 입력.

---

## 6. 코드 올리기 (GitHub)

### 내 컴퓨터에서 (처음 한 번)
1. GitHub에서 새 저장소 만들기: 이름 `ttoktime`, **Public** 추천 (Private 이면 EC2에서 받을 때 토큰 필요)
2. 프로젝트 폴더에서:
```powershell
cd D:\School\cloudcom\ttoktime
git init
git add .
git commit -m "똑타임 첫 배포"
git branch -M main
git remote add origin https://github.com/내아이디/ttoktime.git
git push -u origin main
```
> `git add .` 전에 `git status`로 `.env`, `data/*.db`, `node_modules`, `.pem` 이 목록에 **없는지** 확인하세요.

### EC2에서
```bash
# Amazon Linux 는 git 이 없을 수 있어요
sudo dnf install -y git          # (Ubuntu 는 이미 있음)

git clone https://github.com/내아이디/ttoktime.git
cd ttoktime
```

---

## 7. 서버 준비 + 실행 (EC2에서)

```bash
# 1) Node.js, Nginx, PM2 설치 (처음 한 번, 3~5분) - Amazon Linux / Ubuntu 자동 구분
bash deploy/setup-ec2.sh

# 2) 환경 변수: JWT 비밀키를 랜덤으로 만들어서 .env 에 넣기
cp .env.example .env
SECRET=$(node -e "console.log(require('crypto').randomBytes(48).toString('hex'))")
sed -i "s/^JWT_SECRET=.*/JWT_SECRET=$SECRET/" .env
grep JWT_SECRET .env        # 긴 랜덤 문자열이 들어갔는지 확인

# 디스코드 알림 메시지에 들어갈 사이트 주소 (탄력적 IP 또는 도메인, 끝에 / 없이)
sed -i "s#^PUBLIC_URL=.*#PUBLIC_URL=http://탄력적IP#" .env

# 3) 패키지 설치 + React 빌드
npm install
npm run build               # client/dist 생성

# 4) PM2 로 서버 실행
pm2 start ecosystem.config.js
pm2 status                  # ttoktime 이 online 이면 성공
curl localhost:3000/api/health

# 5) 서버가 재부팅돼도 자동으로 켜지게
pm2 save
pm2 startup                 # ← 출력되는 sudo 로 시작하는 명령어를 복사해서 한 번 더 실행

# 6) Nginx 연결 (Amazon Linux: /etc/nginx/conf.d, Ubuntu: sites-enabled 에 자동으로 넣어줌)
bash deploy/install-nginx.sh
#   → "syntax is ok" 가 나오면 성공
#   → Amazon Linux 에서 'conflicting server name "_"' 경고는 무시해도 돼요
#     (기본 설정의 80번 사이트와 이름이 겹친다는 뜻. 우리 설정이 default_server 라서 IP 접속은 우리 앱이 받아요)
```

---

## 8. 확인

1. 브라우저에서 `http://탄력적IP` → 똑타임 홈 화면
2. 방 만들기 → 초대 링크를 폰으로 열기 (와이파이 말고 **LTE로도** 확인)
3. 내 컴퓨터에서 API 자동 테스트:
```powershell
$env:BASE_URL="http://탄력적IP"; npm run test:api
```
→ `❌ 0개 실패`면 배포 완료

---

### 디스코드 알림 확인
방 → 설정 탭 → 디스코드 웹훅 주소 등록 → **테스트 메시지 보내기** → 디스코드 채널에 메시지가 오면 성공.
(EC2 → 디스코드로 나가는 요청이라 보안 그룹 **아웃바운드**가 열려 있어야 해요. 기본값이면 열려 있어요.)

## 9. 수정 반영하기

내 컴퓨터에서 고치고:
```powershell
git add .
git commit -m "무엇을 고쳤는지"
git push
```
EC2에서:
```bash
cd ~/ttoktime
bash deploy/update.sh
```
(`~` 는 Amazon Linux 에서 `/home/ec2-user`, Ubuntu 에서 `/home/ubuntu`)

---

## 10. (선택) 도메인 + HTTPS

도메인이 있으면 DNS의 A 레코드를 탄력적 IP로 설정한 뒤:
```bash
# 설정 파일의 server_name 을 도메인으로 바꾸고 다시 적용
sed -i 's/server_name _;/server_name 도메인주소;/' deploy/nginx-ttoktime.conf
bash deploy/install-nginx.sh

# certbot 설치 후 인증서 발급
sudo dnf install -y certbot python3-certbot-nginx        # Amazon Linux
# sudo apt-get install -y certbot python3-certbot-nginx  # Ubuntu
sudo certbot --nginx -d 도메인주소
```
HTTPS가 되면 초대 링크 복사가 브라우저 기본 방식으로 동작하고, 구글 로그인(보너스 기능)도 가능해져요.

---

## 11. 문제 해결

| 증상 | 확인할 것 |
|---|---|
| SSH 접속이 멈춤(timeout) | 보안 그룹 22번 소스가 **지금 내 IP**인지 / 라우팅 테이블에 `0.0.0.0/0 → IGW` 있는지 / EC2에 퍼블릭 IP 있는지 |
| `Permission denied (publickey)` | 사용자 이름이 맞는지 (Amazon Linux `ec2-user`, Ubuntu `ubuntu`) / 키 파일 경로 |
| 브라우저에서 접속 안 됨 | 보안 그룹 80번 / `sudo systemctl status nginx` / `pm2 status` |
| 접속하면 Nginx 기본 환영 페이지가 뜸 | `bash deploy/install-nginx.sh` 를 실행했는지 / `sudo nginx -T \| grep ttoktime` 으로 설정이 들어갔는지 |
| `502 Bad Gateway` (Amazon Linux, Node 는 정상) | SELinux 차단 가능성 → `sudo setsebool -P httpd_can_network_connect 1` |
| `502 Bad Gateway` | Node 서버가 꺼짐 → `pm2 logs ttoktime` 로 에러 확인 |
| `npm run build` 가 멈춤 | 메모리 부족 → `setup-ec2.sh`의 스왑 설정이 됐는지 `free -h` |
| 서버 시작 시 `JWT_SECRET` 에러 | `.env`에 JWT_SECRET 설정 (배포 환경에서는 일부러 막아둠) |
| sqlite3 설치 에러 | 빌드 도구 설치 후 `npm install` 다시 — Amazon Linux: `sudo dnf install -y gcc-c++ make python3` / Ubuntu: `sudo apt-get install -y build-essential python3` |

로그 보기: `pm2 logs ttoktime` (나가기: Ctrl+C)

---

## 12. 발표 때 설명할 포인트

- **왜 Elastic Beanstalk 이 아니라 EC2 인가**: VPC, 서브넷, 라우팅, 보안 그룹, 웹 서버(Nginx), 프로세스 관리(PM2)를 직접 구성
- **VPC 설계**: 70.70.0.0/16 안에 퍼블릭 서브넷 70.70.1.0/24, IGW + 라우팅 테이블로 인터넷 연결
- **최소 권한 보안 그룹**: SSH는 내 IP만, 앱 포트(3000)는 외부에 열지 않고 Nginx 뒤에 숨김
- **리버스 프록시**: Nginx가 80번에서 받아 Node로 전달, 웹소켓(실시간) 업그레이드 헤더 처리
- **무중단 운영**: PM2 자동 재시작 + 재부팅 후 자동 실행
- **비밀 정보 관리**: JWT 비밀키는 `.env`(git 제외), 배포 환경에서 기본값이면 서버가 아예 안 켜지게 막음
- **S3 자동 백업 + IAM 역할**: 서버에 액세스 키를 저장하지 않고 EC2 인스턴스 역할로 S3 에 접근. 권한은 백업 버킷의 `ttoktime/` 폴더 읽기·쓰기만(최소 권한). 버킷은 퍼블릭 액세스 차단 + 기본 암호화, 수명 주기 규칙으로 30일 지난 백업 자동 삭제(비용 관리). 쓰는 중인 SQLite 를 그냥 복사하면 깨질 수 있어서 `VACUUM INTO` 로 한 시점 스냅샷을 만들고 무결성 검사 후 업로드. 복구 스크립트로 되살리기까지 시연 가능
- **확장할 때 바꿀 것 (지금 안 한 이유)**: 서버를 여러 대(ALB + Auto Scaling)로 늘리면 SQLite 파일과 실시간 접속자 정보가 서버마다 따로라 깨짐 → DB 는 RDS, 실시간은 Redis(Socket.io 어댑터)로 옮긴 뒤 확장. 방 종류(팀플/모임/커플) 칸은 DB 에 남겨 둬서 용도별 기능도 나중에 붙일 수 있음
- **SSRF 방어**: 링크 미리보기는 서버가 외부로 요청을 보내는 기능이라, 내부 주소(특히 EC2 메타데이터 169.254.169.254)로 가는 요청을 차단. IP 직접 입력, 숫자/16진수 우회, DNS rebinding, 리다이렉트까지 검사 (`src/services/linkPreview.js`, `npm run test:links`)

---

## 13. S3 자동 백업 (IAM 역할)

지금 데이터는 EC2 디스크의 SQLite 파일(`data/ttoktime.db`) 하나뿐이라, 인스턴스가 망가지면 다 사라져요. 매일 S3 에 복사해 둬요.

### 13-1. S3 버킷 만들기
AWS 콘솔 → **S3** → **버킷 만들기**
- 리전: **서울 (ap-northeast-2)**
- 버킷 이름: 전 세계에서 하나뿐이어야 해요. 예) `ttoktime-backup-hy1130`
- **모든 퍼블릭 액세스 차단**: 켠 그대로 (기본값)
- 기본 암호화: SSE-S3 그대로 (기본값)
- → **버킷 만들기**

**30일 지난 백업 자동 삭제** (비용 관리)
버킷 → **관리** 탭 → **수명 주기 규칙 생성**
- 규칙 이름: `delete-old-backups`
- 범위: **접두사로 필터링** → `ttoktime/`
- 작업: **객체의 현재 버전 만료** 체크 → **30**일
- → **규칙 생성**

### 13-2. IAM 역할 만들기 (서버에 키를 두지 않기 위해)
AWS 콘솔 → **IAM** → **역할** → **역할 생성**
1. 신뢰할 수 있는 엔터티: **AWS 서비스** → 사용 사례 **EC2** → 다음
2. 권한 추가 화면은 아무것도 고르지 않고 다음 → 역할 이름 `ttoktime-ec2-backup` → **역할 생성**
3. 만든 역할 → **권한 추가** → **인라인 정책 생성** → **JSON** 탭에 붙여넣기 (`YOUR-BUCKET-NAME` 두 곳을 내 버킷 이름으로 바꾸기)
   - ⚠️ 정책에는 **영문/숫자/기호만** 들어가요. 한글이 남아 있으면 "must contain only printable ASCII characters" 에러

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "BackupFilesOnly",
      "Effect": "Allow",
      "Action": ["s3:PutObject", "s3:GetObject"],
      "Resource": "arn:aws:s3:::YOUR-BUCKET-NAME/ttoktime/*"
    },
    {
      "Sid": "ListBackupFolder",
      "Effect": "Allow",
      "Action": "s3:ListBucket",
      "Resource": "arn:aws:s3:::YOUR-BUCKET-NAME",
      "Condition": { "StringLike": { "s3:prefix": ["ttoktime/*"] } }
    }
  ]
}
```
4. 정책 이름 `ttoktime-backup-s3` → **정책 생성**

→ 이 역할은 **그 버킷의 `ttoktime/` 폴더만** 읽고 쓸 수 있어요. 지우기·다른 버킷·다른 서비스는 안 돼요.

### 13-3. EC2 에 역할 붙이기
**EC2** → 인스턴스 선택 → **작업** → **보안** → **IAM 역할 수정** → `ttoktime-ec2-backup` → **IAM 역할 업데이트**
(인스턴스를 껐다 켤 필요 없어요)

### 13-4. 서버에서 설정 (EC2)
```bash
cd ~/ttoktime
git pull

# 역할이 붙었는지 확인 → "Arn": "...assumed-role/ttoktime-ec2-backup/..." 이 나오면 성공
aws sts get-caller-identity

# .env 에 버킷 이름 추가
echo "BACKUP_S3_BUCKET=ttoktime-bucket" >> .env

# 지금 한 번 백업해 보기
bash deploy/backup-s3.sh
aws s3 ls s3://ttoktime-bucket/ttoktime/ --recursive

# 매일 04:00 자동 백업 등록 (한 번만)
bash deploy/install-backup-timer.sh
```
- Ubuntu 는 AWS CLI 가 없으면: `sudo snap install aws-cli --classic`
- 자동 백업 기록: `journalctl -u ttoktime-backup.service -n 30 --no-pager`
- 다음 실행 시각: `systemctl list-timers ttoktime-backup.timer`

### 13-5. 복구 (되살리기)
```bash
bash deploy/restore-s3.sh list        # 백업 목록
bash deploy/restore-s3.sh             # 가장 최근 백업으로 (y 를 눌러야 진행)
bash deploy/restore-s3.sh 2026/12/ttoktime-20261201-0400.db.gz   # 특정 백업으로
```
복구 전에 지금 DB 는 `data/before-restore-날짜.db` 로 남겨 둬요. 백업 파일은 받자마자 무결성 검사를 해서, 깨진 파일이면 바꾸지 않고 멈춰요.

**시연 아이디어**: 방을 하나 만들고 백업 → 그 방을 삭제 → `restore-s3.sh` → 방이 다시 보임.

### 13-6. 문제 해결
| 증상 | 확인할 것 |
|---|---|
| `Unable to locate credentials` | EC2 에 IAM 역할이 붙었는지 (13-3) |
| `AccessDenied` | 인라인 정책의 버킷 이름 / 경로가 `ttoktime/*` 인지, `.env` 의 버킷 이름과 같은지 |
| `NoSuchBucket` | 버킷 이름 오타 / 서울 리전에 만들었는지 |
| `.env 에 BACKUP_S3_BUCKET 이 없어요` | 13-4 의 `echo` 줄 실행 |
