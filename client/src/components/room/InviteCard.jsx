import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { copyText } from '../../lib/clipboard.js';

// 초대 링크 복사 + QR 코드 (발표 시연 때 화면에 띄워서 폰으로 찍게)
export default function InviteCard({ roomId }) {
  const url = `${window.location.origin}/r/${roomId}`;
  const [copied, setCopied] = useState(false);
  const [showQr, setShowQr] = useState(false);

  async function handleCopy() {
    const ok = await copyText(url);
    setCopied(ok ? 'done' : 'fail');
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <section className="card invite">
      <div className="invite-row">
        <code className="invite-url">{url}</code>
        <button type="button" className="btn btn-primary btn-sm" onClick={handleCopy}>
          {copied === 'done' ? '복사됨' : copied === 'fail' ? '복사 실패' : '초대 링크 복사'}
        </button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowQr((v) => !v)} aria-expanded={showQr}>
          QR
        </button>
      </div>
      {showQr && (
        <div className="invite-qr">
          <QRCodeSVG value={url} size={200} marginSize={2} />
          <p className="hint">휴대폰 카메라로 찍으면 바로 들어와요.</p>
        </div>
      )}
    </section>
  );
}
