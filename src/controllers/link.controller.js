const db = require('../db');
const { HttpError } = require('../utils/httpError');
const v = require('../utils/validate');
const realtime = require('../socket/realtime');
const { getPreview, detectService } = require('../services/linkPreview');

const MAX_LINKS_PER_ROOM = 50;

function serializeLink(l) {
  return {
    id: l.id,
    url: l.url,
    title: l.title,
    description: l.description,
    imageUrl: l.image_url,
    siteName: l.site_name,
    service: l.service,
    createdBy: l.created_by,
    createdByName: l.created_by_name ?? null,
    createdAt: l.created_at,
  };
}

const selectLinks = `
  SELECT l.*, m.nickname AS created_by_name
  FROM links l LEFT JOIN members m ON m.id = l.created_by`;

// GET /api/rooms/:roomId/links  링크 목록 (최근 것 먼저)
async function listLinks(req, res) {
  const rows = await db.all(`${selectLinks} WHERE l.room_id = ? ORDER BY l.id DESC`, [req.params.roomId]);
  res.json({ success: true, links: rows.map(serializeLink) });
}

// POST /api/rooms/:roomId/links  링크 추가 (서버가 미리보기 정보를 가져와서 함께 저장)
// body: { url, title? }  title 을 주면 미리보기 제목 대신 사용
async function createLink(req, res) {
  const roomId = req.params.roomId;
  const url = v.httpUrl(req.body?.url, '링크 주소');
  const customTitle = req.body?.title ? v.text(req.body.title, '링크 이름', { max: 80 }) : null;

  const { count } = await db.get('SELECT COUNT(*) AS count FROM links WHERE room_id = ?', [roomId]);
  if (count >= MAX_LINKS_PER_ROOM) throw new HttpError(409, `링크는 방마다 최대 ${MAX_LINKS_PER_ROOM}개까지 등록할 수 있어요.`);

  const preview = await getPreview(url); // 실패하거나 내부 주소면 미리보기 없이 저장
  const fallbackTitle = new URL(url).hostname.replace(/^www\./, '');

  const { lastID } = await db.run(
    `INSERT INTO links (room_id, url, title, description, image_url, site_name, service, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      roomId,
      url,
      customTitle || (preview.ok && preview.title) || fallbackTitle,
      preview.ok ? preview.description : null,
      preview.ok ? preview.imageUrl : null,
      preview.ok ? preview.siteName : null,
      detectService(url),
      req.member.id,
    ]
  );

  const row = await db.get(`${selectLinks} WHERE l.id = ?`, [lastID]);
  const link = serializeLink(row);
  realtime.toRoom(roomId, 'link:created', { link });
  res.status(201).json({ success: true, link, preview: { ok: preview.ok, blocked: Boolean(preview.blocked) } });
}

// DELETE /api/links/:linkId  링크 삭제 (등록한 사람 또는 방장)
async function deleteLink(req, res) {
  const linkId = v.int(req.params.linkId, '링크 번호', { min: 1 });
  const link = await db.get('SELECT * FROM links WHERE id = ?', [linkId]);
  if (!link || link.room_id !== req.member.room_id) throw new HttpError(404, '링크를 찾을 수 없어요.');
  if (link.created_by !== req.member.id && req.member.role !== 'admin') {
    throw new HttpError(403, '링크를 등록한 사람이나 방장만 지울 수 있어요.');
  }
  await db.run('DELETE FROM links WHERE id = ?', [linkId]);
  realtime.toRoom(link.room_id, 'link:deleted', { linkId });
  res.json({ success: true });
}

module.exports = { listLinks, createLink, deleteLink };
