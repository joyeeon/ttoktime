/* [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함 */
/*
[본인 설명] 링크 보드 API. 방에 노션, 깃허브 같은 링크를 모아 둔다.
링크를 추가하면 서버가 그 페이지의 제목, 설명, 썸네일을 가져와서 같이 저장한다. (linkPreview.js)
*/
const db = require('../db');
const { HttpError } = require('../utils/httpError');
const v = require('../utils/validate');
const realtime = require('../socket/realtime');
const { getPreview, detectService } = require('../services/linkPreview');

//[본인 설명] 방마다 링크는 50개까지
const MAX_LINKS_PER_ROOM = 50;

//[본인 설명] DB 한 줄을 화면용 모양으로 바꾼다.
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

//[본인 설명] 링크와 등록한 사람 닉네임을 같이 가져오는 SQL. 목록과 추가 후 다시 읽을 때 같이 쓴다.
const selectLinks = `
  SELECT l.*, m.nickname AS created_by_name
  FROM links l LEFT JOIN members m ON m.id = l.created_by`;

// GET /api/rooms/:roomId/links  링크 목록 (최근 것 먼저)
//[본인 설명] 링크 목록. 최근에 추가한 것부터 보여준다.
async function listLinks(req, res) {
  const rows = await db.all(`${selectLinks} WHERE l.room_id = ? ORDER BY l.id DESC`, [req.params.roomId]);
  res.json({ success: true, links: rows.map(serializeLink) });
}

// POST /api/rooms/:roomId/links  링크 추가 (서버가 미리보기 정보를 가져와서 함께 저장)
// body: { url, title? }  title 을 주면 미리보기 제목 대신 사용
/*
[본인 설명] 링크 추가.
1. http/https 주소인지 검사하고, 이름을 따로 줬으면 그것도 검사한다.
2. 방의 링크가 50개를 넘으면 409.
3. getPreview로 미리보기를 가져온다. 실패하거나 내부 주소라 막혀도 에러 없이 링크는 저장된다.
4. 제목 우선순위: 직접 준 이름 -> 미리보기 제목 -> 도메인 이름
5. 저장하고 실시간으로 다른 사람 화면에 추가한다.
*/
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
/*
[본인 설명] 링크 삭제. 주소에 방 ID가 없어서 링크의 방이 내 방인지 여기서 직접 확인한다.
등록한 사람이나 방장만 지울 수 있다.
*/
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
