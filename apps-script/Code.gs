/**
 * 가족 미술관 — 구글 시트 + 드라이브 백엔드 (Google Apps Script) v1.3.0
 * =====================================================================
 * 아이들의 작품 사진 원본은 구글 드라이브 폴더에, 목록 정보는 구글 시트에 쌓입니다.
 * 집에서 쓰는 웹앱(index.html)이 이 웹 앱에 접속해 읽고 씁니다.
 *
 * ── 쓰는 법 (한 번만, 약 5분) ─────────────────────────────────────────
 *  1. 구글 드라이브에서 새 스프레드시트를 만듭니다. (예: 「가족미술관 데이터」)
 *  2. 그 시트에서 확장 프로그램 → Apps Script 를 엽니다.
 *  3. 기본 Code.gs 내용을 모두 지우고 이 파일 내용을 그대로 붙여 넣고 저장합니다.
 *  4. 배포 → 새 배포 → 유형(⚙) = 웹 앱
 *       · 설명: 가족미술관 백엔드
 *       · 다음 사용자로 실행: 나
 *       · 액세스 권한: 모든 사용자   ← 폰 브라우저에서 접속하려면 반드시 이 값
 *     → 배포 → 권한 검토/허용(내 계정) → 웹 앱 URL(.../exec) 복사
 *  5. 앱(index.html) ⚙ 설정 → '구글 시트 연결'에 붙여 넣고 [연결하고 불러오기].
 *     연결되면 주소창이 ...index.html#s=<base64> 형태가 됩니다.
 *     그 주소를 즐겨찾기/홈 화면에 넣으면 다음부터 바로 연결됩니다.
 *     가족에게 보내는 관람용 링크는 ...index.html#v=<base64> 입니다.
 *
 *  코드를 고친 뒤에는 반드시 배포 → 배포 관리 → 수정(연필) → 버전: 새 버전 → 배포.
 *
 * ── v1.3.0 에서 달라진 점 (앱 v2.5.0 — 작품 종류·하트·칭찬 한마디) ─────────────
 *  · 작품목록 시트 뒤에 kind(종류) · likes(하트 수) · cheers(칭찬 한마디 JSON) 열이 붙었습니다.
 *    기존 시트는 머리글만 자동으로 덧붙고, 예전 열 순서는 그대로라 예전 앱과 호환됩니다.
 *  · load·save 가 세 값을 함께 읽고 씁니다. save 는 하트를 큰 값으로, 칭찬은 id 기준으로 합칩니다
 *    (시트에 쌓인 하트·칭찬이 기기 저장으로 줄어들지 않습니다).
 *  · 관람 전용 링크(#v=)에서 오는 POST {action:'cheer'} 를 실제로 처리합니다(LockService 로 동시 수정 보호).
 *  · 설정 탭에 artist1Birth · artist2Birth(아이 출생 연월)도 함께 저장합니다.
 *
 * ── v1.1.0 에서 달라진 점 (앱 v2.2.0 — 사진 회전·여러 장) ────────────────────
 *  · 작품목록 시트에 photos 열(13번째)이 생겼습니다. 기존 12열 시트는 머리글만 자동으로 덧붙습니다.
 *  · upload 한 번에 사진 여러 장(images)을 받아 모두 드라이브에 저장합니다.
 *  · 예전 앱(v1.0.0)의 한 장 업로드와 예전 12열 시트도 그대로 동작합니다.
 *
 * ── 시트 구성 (없으면 자동으로 만듭니다) ──────────────────────────────
 *  · 작품목록 : id | date | year | room | artist | title | memo |
 *               driveFileId | driveUrl | thumbUrl | createdAt | updatedAt | photos | deletedAt |
 *               kind | likes | cheers
 *      - date  : 전시 날짜(YYYY-MM-DD). 연도·분기(전시실)는 이 날짜에서 정해집니다.
 *      - kind  : draw(그림) / craft(만들기) / write(글·편지) / etc(상장·기타). 비면 draw.
 *      - likes : 가족이 보낸 하트 수. save·cheer 모두 큰 값을 남깁니다.
 *      - cheers: 칭찬 한마디 JSON [{"id":"…","by":"할머니","text":"최고야!","at":"2026-12-09T…"}, …]
 *      - artist: a1 / a2  (아이 1 / 아이 2)
 *      - year  : 2026 …
 *      - room  : 1~4  (1실 1~3월 · 2실 4~6월 · 3실 7~9월 · 4실 10~12월)
 *      - photos: 한 액자(작품)에 담은 사진 여러 장을 JSON 문자열로 적습니다.
 *                [{"id":"p1","fileId":"…","thumbUrl":"…","w":1200,"h":900,"rot":0}, …]
 *                첫 번째 사진이 대표며 driveFileId·driveUrl·thumbUrl 열에도 같은 값이 들어갑니다.
 *                v1.0.0 시트(12열)를 그대로 쓰고 있으면 이 열을 자동으로 덧붙입니다.
 *  · 설정     : 항목 | 값 | 비고
 *      - museumTitle, artist1, artist2, dadName, momName, kid1Name, kid2Name
 *      - 실제 아이 이름 같은 표시 이름은 여기에만 둡니다. (스크립트·앱 코드에는 없음)
 *
 * ── 드라이브 폴더 ───────────────────────────────────────────────────
 *  가족미술관_작품원본/
 *    2026/
 *      1실_1~3월/  2026-03-02_아이1_무지개마을.jpg
 *      1실_1~3월/  2026-03-02_아이1_무지개마을_2.jpg   ← 한 작품에 사진이 여러 장이면 뒤에 번호
 *      2실_4~6월/  …
 *  → 시트의 driveFileId 로 원본을 찾고, 필요하면 이 폴더에서 통째로 내려받으면 됩니다.
 *
 * ── API ────────────────────────────────────────────────────────────
 *  GET  ?action=ping                     연결 확인 { ok, app, version, now }
 *  GET  ?action=load                     전체 읽기 { ok, settings, artworks:[…], savedAt }
 *  GET  ?callback=함수이름               JSONP 로 감싸서 응답
 *  POST {action:'save', settings, artworks:[…], remove?:[id…], clear?:true}
 *                                        목록 저장. id 기준으로 시트 기록과 합칩니다.
 *                                        · 요청에 없는 시트 기록은 지우지 않고 남깁니다(다른 기기가 넣은 작품 보존).
 *                                        · 지울 작품은 remove:[id…] 로 알립니다. (전부 지울 때만 clear:true)
 *  POST {action:'upload', image:'data:image/jpeg;base64,…', date, year, room, artist, title}
 *                                        원본 사진을 드라이브에 저장 → { fileId, url, thumbUrl }
 *  POST {action:'upload', images:['data:…','data:…'], date, year, room, artist, title}
 *                                        사진 여러 장을 한 번에(최대 10장) → { files:[{fileId,url,thumbUrl}, …] }
 *                                        옛 앱(v1.0.0)이 보내는 image 한 장도 그대로 받습니다.
 *  POST {action:'cheer', artId, like?, likes?, note?}
 *                                        관람 전용 링크에서 하트·칭찬 한마디를 남깁니다.
 *                                        like:true 또는 likes:숫자 → 하트(큰 값 병합, 줄이지 않음)
 *                                        note:{id,by,text,at} → 칭찬 한마디(같은 id는 한 번만)
 *                                        → { ok, artId, likes, added, cheers:[…] }
 *
 * ── 안전장치 ────────────────────────────────────────────────────────
 *  · 저장 요청이 비어 있는데 시트에 기록이 있으면, 기존 기록을 지우지 않고 거부합니다.
 *    정말 전부 지울 때만 clear:true 를 함께 보냅니다.
 *  · 저장 전에 시트의 기존 기록을 id로 합칩니다. 요청에 없던 작품은 남기고, remove 에 담은 id만 지웁니다.
 *    시트 쪽 updatedAt 이 더 최근이면 그 기록을 남겨, 늦게 켜 둔 기기가 새 기록을 덮어쓰지 않습니다.
 *  · 새 내용을 먼저 덮어쓴 뒤 남는 뒷줄만 지워, 쓰기가 중간에 실패해도 시트가 비지 않습니다.
 *  · 저장 중에는 LockService 로 다른 기기의 동시 저장을 잠급니다.
 *  · 앱에서 작품을 '삭제'해도 드라이브의 원본 사진은 지우지 않습니다(안전).
 *
 * ── 사진 공유 범위(SHARE_ARTWORK) ───────────────────────────────────
 *  가족이 링크만으로 작품을 보려면 사진 파일이 '링크가 있는 사람 보기'여야 합니다.
 *  기본값 true 는 관람용 링크(#v=)와 같은 수준의 공개입니다(주소를 아는 사람만).
 *  원본을 완전히 비공개로 두고 싶으면 false 로 바꾸세요.
 *  그때는 앱이 기기에 들고 있는 미리보기 사진으로만 보여 줍니다(큰 사진은 흐릿).
 *
 * 개인정보: 이 스크립트는 사용자 본인의 스프레드시트와 드라이브만 읽고 씁니다.
 *           웹 앱 주소(.../exec)를 아는 사람은 이 시트를 읽고 쓸 수 있으니 주소는 비공개로 두세요.
 */

/** 스프레드시트 ID. 시트에 붙인(컨테이너 바인딩) 스크립트라면 비워 두세요.
 *  웹 앱에서 시트를 찾지 못한다는 오류가 나면, 시트 주소의 /d/<ID>/ 부분을 여기에 넣고 다시 배포하세요. */
var SHEET_ID = '';

var BACKEND_VERSION = '1.3.0';
var ROOT_NAME = '가족미술관_작품원본';
var SHARE_ARTWORK = true;
var MAX_IMAGE_BYTES = 12 * 1024 * 1024;
var MAX_PHOTOS = 10;            // 한 작품에 담는 사진 수 상한 (앱과 같음)
var MAX_CHEERS = 500;           // 한 작품에 남기는 칭찬 한마디 상한(무한히 늘지 않게)

var TABS = { works: '작품목록', settings: '설정' };
/* 열 순서는 예전 시트와 호환되도록 앞 14열을 그대로 두고 뒤에 세 열을 덧붙였습니다. */
var HEAD = ['id', 'date', 'year', 'room', 'artist', 'title', 'memo',
            'driveFileId', 'driveUrl', 'thumbUrl', 'createdAt', 'updatedAt', 'photos', 'deletedAt',
            'kind', 'likes', 'cheers'];
var COL = { kind: 15, likes: 16, cheers: 17 };   // 1부터 세는 열 번호 (O · P · Q 열)
var ART_KINDS = ['draw', 'craft', 'write', 'etc'];
var SETTING_KEYS = ['museumTitle', 'artist1', 'artist2', 'artist1Birth', 'artist2Birth', 'dadName', 'momName', 'kid1Name', 'kid2Name'];
var ROOM_LABEL = { 1: '1실_1~3월', 2: '2실_4~6월', 3: '3실_7~9월', 4: '4실_10~12월' };
var ARTIST_KEY = { a1: '아이1', a2: '아이2' };

/* ------------------------------------------------------------------ 라우팅 */

function doGet(e) {
  var p = (e && e.parameter) || {};
  var action = p.action || 'status';
  var callback = p.callback || '';
  try {
    if (action === 'ping') {
      return out_({ ok: true, app: 'kidsgallery', version: BACKEND_VERSION, now: new Date().toISOString() }, callback);
    }
    if (action === 'load') return out_(loadAll_(), callback);
    return out_({ ok: true, app: 'kidsgallery', version: BACKEND_VERSION, title: ss_().getName() }, callback);
  } catch (err) {
    return out_({ ok: false, error: errText_(err) }, callback);
  }
}

function doPost(e) {
  var req = {};
  try {
    req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (err) {
    return out_({ ok: false, error: '요청 본문(JSON)을 읽지 못했습니다.' });
  }
  try {
    var action = req.action || 'ping';
    if (action === 'save') return out_(saveAll_(req));
    if (action === 'upload') return out_(uploadImages_(req));
    if (action === 'cheer') return out_(cheer_(req));
    if (action === 'load') return out_(loadAll_());
    return out_({ ok: true, app: 'kidsgallery', version: BACKEND_VERSION });
  } catch (err) {
    return out_({ ok: false, error: errText_(err) });
  }
}

/** callback이 있으면 JSONP(스크립트)로, 없으면 JSON으로 응답합니다. */
function out_(obj, callback) {
  if (callback) {
    return ContentService.createTextOutput(callback + '(' + JSON.stringify(obj) + ');')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function errText_(err) {
  return String((err && err.message) || err || '알 수 없는 오류');
}

function ss_() {
  return SHEET_ID ? SpreadsheetApp.openById(SHEET_ID) : SpreadsheetApp.getActive();
}

function tab_(name, headers) {
  var ss = ss_();
  var sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, headers.length).setValues([headers]);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, headers.length).setFontWeight('bold');
  }
  return sh;
}

function ensureHeader_(sh, headers) {
  // 예전 시트의 열 수가 모자라면(새 열을 덧붙일 자리) 먼저 열을 늘려 둡니다.
  if (sh.getMaxColumns() < headers.length) {
    sh.insertColumnsAfter(sh.getMaxColumns(), headers.length - sh.getMaxColumns());
  }
  var first = sh.getRange(1, 1, 1, Math.max(headers.length, 1)).getValues()[0];
  var empty = true;
  for (var i = 0; i < first.length; i++) if (String(first[i]).length) { empty = false; break; }
  if (empty) {
    sh.getRange(1, 1, 1, headers.length).setValues([headers]);
    sh.getRange(1, 1, 1, headers.length).setFontWeight('bold');
    sh.setFrozenRows(1);
    return sh;
  }
  // 예전 시트(12열)에 새 열(photos)이 없으면 머리글만 덧붙입니다.
  // 사용자가 직접 적어 둔 머리글은 건드리지 않습니다.
  var changed = false;
  for (var j = 0; j < headers.length; j++) {
    if (!String(first[j] == null ? '' : first[j]).trim()) { first[j] = headers[j]; changed = true; }
  }
  if (changed) {
    sh.getRange(1, 1, 1, first.length).setValues([first]);
    sh.getRange(1, 1, 1, first.length).setFontWeight('bold');
  }
  return sh;
}

/* ------------------------------------------------------------------ 읽기 */

function loadAll_() {
  var ss = ss_();
  return {
    ok: true,
    app: 'kidsgallery',
    version: BACKEND_VERSION,
    savedAt: new Date().toISOString(),
    settings: readSettings_(ss),
    artworks: readWorks_(ss)
  };
}

function readSettings_(ss) {
  var sh = ss.getSheetByName(TABS.settings);
  var out = {};
  if (!sh || sh.getLastRow() < 2) return out;
  var v = sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues();
  for (var i = 0; i < v.length; i++) {
    var k = String(v[i][0] || '').trim();
    if (!k) continue;
    out[k] = String(v[i][1] == null ? '' : v[i][1]).trim();
  }
  return out;
}

function readWorks_(ss) {
  var sh = ss.getSheetByName(TABS.works);
  if (!sh || sh.getLastRow() < 2) return [];
  var width = Math.max(HEAD.length, sh.getLastColumn());
  var v = sh.getRange(2, 1, sh.getLastRow() - 1, width).getValues();
  var out = [];
  for (var i = 0; i < v.length; i++) {
    var r = v[i];
    var id = String(r[0] || '').trim();
    if (!id) continue;
    var date = dateStr_(r[1]);
    if (!date) continue;
    out.push({
      id: id,
      date: date,
      artist: String(r[4] || 'a1') === 'a2' ? 'a2' : 'a1',
      title: String(r[5] == null ? '' : r[5]),
      memo: String(r[6] == null ? '' : r[6]),
      driveFileId: String(r[7] == null ? '' : r[7]),
      driveUrl: String(r[8] == null ? '' : r[8]),
      thumbUrl: String(r[9] == null ? '' : r[9]),
      createdAt: String(r[10] == null ? '' : r[10]),
      updatedAt: String(r[11] == null ? '' : r[11]),
      photos: photosList_(r[12]),
      // 지운 작품의 흔적(비석). 다른 기기가 옛 목록으로 되살리지 못하게 남겨 둡니다.
      deletedAt: String(r[13] == null ? '' : r[13]),
      // 앱 v2.5.0 — 작품 종류 · 하트 · 칭찬 한마디 (예전 시트에서는 빈 값 → 기본값)
      kind: kindOf_(r[14]),
      likes: likesNum_(r[15]),
      cheers: cheersList_(r[16])
    });
  }
  out.sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); });
  return out;
}

/* ------------------------------------------------------------------ 저장 */

function saveAll_(req) {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var ss = ss_();
    var sh = ensureHeader_(tab_(TABS.works, HEAD), HEAD);
    var rows = sh.getLastRow() > 1 ? sh.getLastRow() - 1 : 0;
    var list = Array.isArray(req.artworks) ? req.artworks : null;
    var clear = req.clear === true;

    if (!list) return { ok: false, error: '작품 목록(artworks)이 없습니다.' };
    if (!list.length && rows > 0 && !clear) {
      return {
        ok: false,
        error: '빈 목록으로 기존 기록(' + rows + '건)을 지우지 않았습니다. 정말 지우려면 clear:true 를 보내세요.'
      };
    }

    // 기존 시트 줄을 id별로 읽어 둡니다(드라이브 정보·다른 기기의 최신 기록 보존).
    var prev = {}, order = [];
    if (rows > 0) {
      var old = sh.getRange(2, 1, rows, HEAD.length).getValues();
      for (var i = 0; i < old.length; i++) {
        var oid = String(old[i][0] || '').trim();
        if (!oid) continue;
        prev[oid] = old[i];
        order.push(oid);
      }
    }

    // 이 기기에서 지운 작품 id(remove) — 줄을 지우지 않고 deletedAt(비석)만 남깁니다.
    //  그래야 다른 기기가 옛 목록을 들고 와도 다시 살아나지 않습니다.
    var removeMap = {}, rmNow = {};
    var rm = Array.isArray(req.remove) ? req.remove : [];
    for (var r = 0; r < rm.length; r++) {
      var rid = String(rm[r] || '').trim();
      if (rid) removeMap[rid] = true;
    }

    var now = new Date().toISOString();
    var values = [], seen = {};

    // 1) 요청에 담긴 목록 — 시트 쪽이 더 최근이면 시트 기록을 남깁니다(늦게 켜 둔 기기가 새 기록을 덮지 않게).
    for (var k = 0; k < list.length; k++) {
      var a = list[k] || {};
      var id = String(a.id || '').trim();
      if (!id || seen[id]) continue;
      var p = prev[id] || [];
      var dReq = dateStr_(a.date);
      var dOld = p.length ? dateStr_(p[1]) : '';
      var date = dReq || dOld;
      if (!date) continue;
      if (removeMap[id]) continue;      // 지우라고 한 작품은 2)에서 비석으로 적습니다(seen 을 세우지 않음)
      seen[id] = true;
      // 종류·하트·칭찬은 시트가 더 최신이어도 합쳐서 남깁니다(관람자가 보낸 하트가 사라지지 않게).
      var kind = kindOf_(str_(a.kind) || str_(p[14]));
      var likes = Math.max(likesNum_(a.likes), likesNum_(p[15]));
      var cheers = cheersJson_(a.cheers, p[16]);
      if (p.length && ts_(p[11]) > ts_(a.updatedAt)) { values.push(rowOf_(p, id, date, now, kind, likes, cheers)); continue; }
      if (p.length && str_(p[13])) { values.push(rowOf_(p, id, date, now, kind, likes, cheers)); continue; }   // 이미 지운 작품은 되살리지 않음
      var driveFileId = str_(a.driveFileId) || str_(p[7]);
      var driveUrl = str_(a.driveUrl) || str_(p[8]);
      var thumbUrl = str_(a.thumbUrl) || str_(p[9]);
      values.push([
        id, date, Number(date.slice(0, 4)), quarter_(date),
        (String(a.artist) === 'a2' ? 'a2' : 'a1'),
        str_(a.title) || str_(p[5]), str_(a.memo) || str_(p[6]),
        driveFileId, driveUrl, thumbUrl,
        str_(a.createdAt) || str_(p[10]) || now,
        str_(a.updatedAt) || now,
        photosJson_(a.photos, p[12]),
        str_(a.deletedAt) || '',
        kind, likes, cheers
      ]);
    }

    // 2) 요청에 없던 시트 기록 — 그대로 둡니다(다른 기기가 넣은 작품이 사라지지 않게). remove 는 비석만 새깁니다.
    if (!clear) {
      for (var o = 0; o < order.length; o++) {
        var oid2 = order[o];
        if (seen[oid2]) continue;
        var d2 = dateStr_(prev[oid2][1]);
        if (!d2) continue;
        seen[oid2] = true;
        var row2 = prev[oid2].slice();
        if (removeMap[oid2] && !str_(row2[13])) { row2[13] = now; rmNow[oid2] = true; }
        values.push(rowOf_(row2, oid2, d2, now));
      }
    }

    // 3) 쓰기 — 먼저 새 내용을 덮어쓰고, 남는 뒷줄만 지웁니다. (setValues 가 실패해도 시트가 비지 않게)
    if (values.length) {
      sh.getRange(2, 1, values.length, HEAD.length).setValues(values);
      sh.getRange(2, 1, values.length, HEAD.length).setNumberFormat('@'); // 날짜/숫자 자동 변환 방지
    }
    if (rows > values.length) {
      sh.getRange(2 + values.length, 1, rows - values.length, HEAD.length).clearContent();
    }
    if (values.length && sh.getLastRow() < 2) {
      // 읽을 수 없을 만큼 비었으면 한 번 더 써 봅니다(마지막 방어).
      sh.getRange(2, 1, values.length, HEAD.length).setValues(values);
      sh.getRange(2, 1, values.length, HEAD.length).setNumberFormat('@');
    }

    writeSettings_(ss, req.settings);
    var removedCount = 0;
    for (var m = 0; m < order.length; m++) {
      var mid = order[m];
      if (!seen[mid] || removeMap[mid] || rmNow[mid]) removedCount++;
    }
    return { ok: true, saved: values.length, removed: removedCount, deleted: Object.keys(removeMap).length, savedAt: now };
  } finally {
    lock.releaseLock();
  }
}

/** 관람 전용 링크에서 오는 하트 · 칭찬 한마디 (앱 v2.5.0)
 *  POST { action:'cheer', artId, like?:true|false, likes?:숫자, delta?:±1, note?:{id,by,text,at} }
 *  · 하트는 줄이지 않고 더 큰 값을 남깁니다(여러 기기·관람자가 동시에 눌러도 합쳐집니다).
 *  · 칭찬 한마디는 id 기준으로 중복을 빼고 덧붙입니다.
 *  · updatedAt 은 건드리지 않습니다 — 하트 때문에 다른 기기의 수정이 "옛 기록"으로 밀리지 않게.
 */
function cheer_(req) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var artId = str_(req.artId).trim();
    if (!artId) return { ok: false, error: 'artId가 없습니다.' };

    var ss = ss_();
    var sh = ensureHeader_(tab_(TABS.works, HEAD), HEAD);
    var rows = sh.getLastRow() > 1 ? sh.getLastRow() - 1 : 0;
    if (!rows) return { ok: false, error: '아직 걸린 작품이 없습니다.' };

    var ids = sh.getRange(2, 1, rows, 1).getValues();
    var rowNo = 0;
    for (var i = 0; i < ids.length; i++) {
      if (str_(ids[i][0]).trim() === artId) { rowNo = i + 2; break; }
    }
    if (!rowNo) return { ok: false, error: '작품을 찾지 못했습니다.' };

    var row = sh.getRange(rowNo, 1, 1, HEAD.length).getValues()[0];
    if (str_(row[13]).trim()) return { ok: false, error: '지운 작품입니다.' };   // 비석

    var curLikes = likesNum_(row[15]);
    var curCheers = cheersList_(row[16]);

    // 하트 — 증가/최댓값 병합
    var nextLikes = curLikes;
    var want = Number(req.likes);
    if (!isNaN(want) && want >= 0) nextLikes = Math.max(nextLikes, Math.floor(want));
    var addLike = (req.like === true) || (str_(req.type) === 'like' && !(Number(req.delta) < 0));
    if (addLike) nextLikes = Math.max(nextLikes, curLikes + 1);

    // 칭찬 한마디 — 같은 id는 한 번만
    var added = false;
    var note = null;
    if (req.note && typeof req.note === 'object' && str_(req.note.text).trim()) note = req.note;
    else if (str_(req.text).trim()) note = { id: req.id, by: req.by, text: req.text, at: req.at };
    if (note) {
      var merged = mergeCheers_(curCheers, [note]);
      if (merged.length > curCheers.length) { curCheers = merged; added = true; }
    }

    if (nextLikes !== likesNum_(row[15]) || added) {
      sh.getRange(rowNo, COL.kind, 1, 3).setValues([[kindOf_(row[14]), nextLikes, curCheers.length ? JSON.stringify(curCheers) : '']]);
    }
    return { ok: true, artId: artId, likes: nextLikes, added: added, cheers: curCheers };
  } finally {
    lock.releaseLock();
  }
}

/** 시트 한 줄(17열)을 정리해 다시 쓸 수 있는 형태로 만듭니다. */
function rowOf_(p, id, date, now, kind, likes, cheers) {
  return [
    id, date, Number(date.slice(0, 4)), quarter_(date),
    str_(p[4]) === 'a2' ? 'a2' : 'a1',
    str_(p[5]), str_(p[6]), str_(p[7]), str_(p[8]), str_(p[9]),
    str_(p[10]) || now, str_(p[11]) || now, str_(p[12]), str_(p[13]),
    kind == null ? kindOf_(p[14]) : kind,
    likes == null ? likesNum_(p[15]) : likes,
    cheers == null ? str_(p[16]) : cheers
  ];
}

/** updatedAt 을 밀리초 숫자로 — '2026-12-06T11:00:00.000Z' 와 '2026-12-06 11:00' 을 함께 다룹니다. */
function ts_(v) {
  if (v instanceof Date) return v.getTime();
  var s = str_(v).trim();
  if (!s) return 0;
  var d = new Date(s.replace(' ', 'T'));
  return isNaN(d.getTime()) ? 0 : d.getTime();
}

function writeSettings_(ss, s) {
  if (!s || typeof s !== 'object') return;
  var sh = tab_(TABS.settings, ['항목', '값', '비고']);
  ensureHeader_(sh, ['항목', '값', '비고']);
  var cur = {};
  var last = sh.getLastRow();
  if (last > 1) {
    var v = sh.getRange(2, 1, last - 1, 2).getValues();
    for (var i = 0; i < v.length; i++) cur[String(v[i][0])] = String(v[i][1]);
  }
  var changed = false;
  for (var j = 0; j < SETTING_KEYS.length; j++) {
    var k = SETTING_KEYS[j];
    if (s[k] == null) continue;
    var val = String(s[k]).trim();
    if (!val) continue;
    if (cur[k] !== val) { cur[k] = val; changed = true; }
  }
  if (!changed) return;
  var rowsOut = Object.keys(cur).map(function (k) { return [k, cur[k], '']; });
  // 기존 값 중 우리가 모르는 키(사용자가 직접 적은 항목)도 살립니다.
  if (last > 1) {
    var old = sh.getRange(2, 1, last - 1, 3).getValues();
    var seen = {};
    rowsOut.forEach(function (r) { seen[r[0]] = true; });
    for (var m = 0; m < old.length; m++) {
      var key = String(old[m][0] || '').trim();
      if (!key || seen[key]) continue;
      rowsOut.push([key, old[m][1], old[m][2]]);
    }
  }
  if (last > 1) sh.getRange(2, 1, last - 1, 3).clearContent();
  sh.getRange(2, 1, rowsOut.length, 3).setValues(rowsOut);
}

/* ------------------------------------------------------------------ 사진 저장 */

/** 이미지 dataURL 하나를 드라이브에 저장합니다. */
function uploadOne_(dataUrl, req, index, total) {
  var m = String(dataUrl || '').match(/^data:image\/(jpeg|jpg|png|webp);base64,([\s\S]+)$/i);
  if (!m) return { ok: false, error: '이미지 데이터 형식이 올바르지 않습니다.' };

  var bytes = Utilities.base64Decode(m[2]);
  if (bytes.length > MAX_IMAGE_BYTES) {
    return { ok: false, error: '사진이 너무 큽니다(최대 12MB).' };
  }

  var date = dateStr_(req.date) || dateStr_(new Date());
  var year = Number(req.year) || Number(date.slice(0, 4));
  var room = Number(req.room) || quarter_(date);
  if (room < 1 || room > 4) room = quarter_(date);
  var artist = String(req.artist) === 'a2' ? 'a2' : 'a1';

  var folder = folderFor_(year, room);
  var ext = m[1].toLowerCase() === 'png' ? 'png' : (m[1].toLowerCase() === 'webp' ? 'webp' : 'jpg');
  // 한 작품에 사진이 여러 장이면 뒤에 _2, _3 … 을 붙여 같은 폴더 안에서도 구분됩니다.
  var suffix = (total > 1 && index > 1) ? ('_' + index) : '';
  var name = date + '_' + ARTIST_KEY[artist] + '_' + safeName_(req.title || '작품') + suffix + '.' + ext;

  var blob = Utilities.newBlob(bytes, 'image/' + (ext === 'jpg' ? 'jpeg' : ext), name);
  var file = folder.createFile(blob);
  if (SHARE_ARTWORK) {
    try { file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) {}
  }
  var id = file.getId();
  return {
    ok: true,
    fileId: id,
    name: name,
    folder: folder.getName(),
    url: 'https://drive.google.com/file/d/' + id + '/view',
    thumbUrl: 'https://drive.google.com/thumbnail?id=' + id + '&sz=w1200'
  };
}

/** image 한 장 또는 images 여러 장을 받아 모두 드라이브에 저장합니다. */
function uploadImages_(req) {
  var list = [];
  if (Array.isArray(req.images) && req.images.length) list = req.images;
  else if (req.image) list = [req.image];
  if (!list.length) return { ok: false, error: '이미지 데이터가 없습니다.' };
  if (list.length > MAX_PHOTOS) {
    return { ok: false, error: '사진은 한 번에 최대 ' + MAX_PHOTOS + '장까지 저장합니다.' };
  }

  var files = [], errors = [];
  for (var i = 0; i < list.length; i++) {
    var r = uploadOne_(list[i], req, i + 1, list.length);
    if (r.ok) files.push(r); else errors.push(r.error);
  }
  if (!files.length) {
    return { ok: false, error: errors.join(' / ') || '사진을 저장하지 못했습니다.', files: [] };
  }
  // 옛 앱(v1.0.0)은 fileId·url·thumbUrl 한 벌만 읽으므로 첫 장 값을 그대로 같이 돌립니다.
  var first = files[0];
  return {
    ok: true,
    files: files,
    fileId: first.fileId,
    name: first.name,
    folder: first.folder,
    url: first.url,
    thumbUrl: first.thumbUrl,
    errors: errors
  };
}

/* ------------------------------------------------------------------ 종류·하트·칭찬 */

/** 작품 종류 — 모르는 값이나 빈 값은 draw 로 다룹니다. */
function kindOf_(v) {
  var s = str_(v).trim();
  return ART_KINDS.indexOf(s) >= 0 ? s : 'draw';
}

/** 하트 수 — 숫자가 아니면 0, 음수는 0. */
function likesNum_(v) {
  var n = Number(v);
  if (isNaN(n) || n < 0) return 0;
  return Math.floor(n);
}

/** 칭찬 한마디(JSON 문자열 또는 배열) → [{id, by, text, at}] */
function cheersList_(v) {
  var arr = v;
  if (typeof v === 'string') {
    var s = v.trim();
    if (!s) return [];
    try { arr = JSON.parse(s); } catch (e) { return []; }
  }
  if (!Array.isArray(arr)) return [];
  var out = [], ids = {};
  for (var i = 0; i < arr.length && out.length < MAX_CHEERS; i++) {
    var c = arr[i] || {};
    var text = str_(c.text).trim().slice(0, 200);
    if (!text) continue;
    var by = str_(c.by).trim().slice(0, 40) || '가족';
    var at = str_(c.at).trim();
    var key = str_(c.id).trim() || (by + '|' + text + '|' + at);
    if (ids[key]) continue;
    ids[key] = true;
    out.push({ id: key, by: by, text: text, at: at });
  }
  return out;
}

/** 두 칭찬 목록을 id 기준으로 합칩니다(앞의 것을 먼저, 중복은 한 번만). */
function mergeCheers_(base, add) {
  var out = [], ids = {};
  function put(c) {
    var text = str_(c && c.text).trim().slice(0, 200);
    if (!text) return;
    var by = str_(c.by).trim().slice(0, 40) || '가족';
    var at = str_(c.at).trim();
    var key = str_(c.id).trim() || (by + '|' + text + '|' + at);
    if (ids[key]) return;
    ids[key] = true;
    out.push({ id: key, by: by, text: text, at: at });
  }
  var a = Array.isArray(base) ? base : [];
  var b = Array.isArray(add) ? add : [];
  for (var i = 0; i < a.length; i++) put(a[i]);
  for (var j = 0; j < b.length; j++) put(b[j]);
  if (out.length > MAX_CHEERS) out = out.slice(out.length - MAX_CHEERS);
  return out;
}

/** 요청의 칭찬 + 시트의 칭찬 → 시트에 넣을 JSON 문자열 */
function cheersJson_(v, prev) {
  var list = mergeCheers_(cheersList_(prev), cheersList_(v));
  return list.length ? JSON.stringify(list) : '';
}

/* 시트 photos 열(JSON 문자열) → 배열 */
function photosList_(v) {
  var s = str_(v).trim();
  if (!s) return [];
  var arr;
  try { arr = JSON.parse(s); } catch (e) { return []; }
  if (!Array.isArray(arr)) return [];
  var out = [];
  for (var i = 0; i < arr.length && out.length < MAX_PHOTOS; i++) {
    var p = arr[i] || {};
    var o = {
      id: str_(p.id) || ('p' + (out.length + 1)),
      fileId: str_(p.fileId) || str_(p.driveFileId),
      url: str_(p.url) || str_(p.driveUrl),
      thumbUrl: str_(p.thumbUrl) || str_(p.driveThumb),
      w: Number(p.w) || 0,
      h: Number(p.h) || 0,
      rot: Number(p.rot) || 0
    };
    var thumb = str_(p.thumb);
    if (!o.fileId && !o.thumbUrl && thumb) o.thumb = thumb;   // 아직 드라이브에 없는 사진만 작은 미리보기
    if (!o.fileId && !o.thumbUrl && !o.thumb) continue;
    out.push(o);
  }
  return out;
}

/* 배열(또는 JSON 문자열) → 시트에 넣을 JSON 문자열 */
function photosJson_(v, prev) {
  var arr = v;
  if (typeof v === 'string') {
    try { arr = JSON.parse(v); } catch (e) { arr = null; }
  }
  if (!Array.isArray(arr) || !arr.length) return str_(prev);
  var out = [];
  for (var i = 0; i < arr.length && out.length < MAX_PHOTOS; i++) {
    var p = arr[i] || {};
    var fileId = str_(p.fileId || p.driveFileId);
    var thumbUrl = str_(p.thumbUrl || p.driveThumb);
    var thumb = str_(p.thumb);
    if (!fileId && !thumbUrl && !thumb) continue;
    var o = {
      id: str_(p.id) || ('p' + (out.length + 1)),
      fileId: fileId,
      url: str_(p.url || p.driveUrl),
      thumbUrl: thumbUrl
    };
    if (!fileId && !thumbUrl && thumb && thumb.length <= 60000) o.thumb = thumb;
    if (Number(p.w)) o.w = Number(p.w);
    if (Number(p.h)) o.h = Number(p.h);
    if (Number(p.rot)) o.rot = Number(p.rot);
    out.push(o);
  }
  return out.length ? JSON.stringify(out) : str_(prev);
}

function folderFor_(year, room) {
  var root = rootFolder_();
  var y = childFolder_(root, String(year));
  return childFolder_(y, ROOM_LABEL[room] || ROOM_LABEL[1]);
}

function rootFolder_() {
  var it = DriveApp.getFoldersByName(ROOT_NAME);
  return it.hasNext() ? it.next() : DriveApp.createFolder(ROOT_NAME);
}

function childFolder_(parent, name) {
  var it = parent.getFoldersByName(name);
  return it.hasNext() ? it.next() : parent.createFolder(name);
}

function safeName_(s) {
  var t = String(s || '').replace(/[\\\/:*?"<>|\n\r\t#%]/g, ' ').replace(/\s+/g, ' ').trim();
  if (t.length > 40) t = t.slice(0, 40);
  return t || '작품';
}

/* ------------------------------------------------------------------ 도우미 */

function quarter_(date) {
  var m = Number(date.slice(5, 7));
  return Math.floor((m - 1) / 3) + 1;
}

function dateStr_(v) {
  if (!v && v !== 0) return '';
  if (v instanceof Date) return Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  var s = String(v).trim();
  var m = s.match(/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})/);
  if (m) return m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2);
  var d = new Date(s);
  if (!isNaN(d.getTime())) return Utilities.formatDate(d, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  return '';
}

function str_(v) { return v == null ? '' : String(v); }

/* ------------------------------------------------------------------ 처음 한 번 (선택) */

/** 시트에 두 탭을 미리 만들고 싶을 때 편집기에서 한 번 실행하세요. */
function setupSheets() {
  tab_(TABS.works, HEAD);
  ensureHeader_(tab_(TABS.works, HEAD), HEAD);
  tab_(TABS.settings, ['항목', '값', '비고']);
  var sh = ss_().getSheetByName(TABS.settings);
  if (sh.getLastRow() < 2) {
    sh.getRange(2, 1, 3, 3).setValues([
      ['museumTitle', '우리 가족 미술관', '앱 위쪽에 보이는 이름'],
      ['artist1', '아이 1', '작가 표시 이름'],
      ['artist2', '아이 2', '작가 표시 이름']
    ]);
  }
  return { ok: true, version: BACKEND_VERSION };
}
