// Tải file lên OneDrive mà người dùng không phải đăng nhập Microsoft.
//  - Admin kết nối MỘT tài khoản Microsoft một lần (OAuth, quyền Files.ReadWrite — chỉ OneDrive của chính tài khoản đó).
//    Refresh token lưu ở bảng onedrive_connection (chỉ service role đọc được).
//  - Người dùng đã đăng nhập cổng xin "phiên tải lên" cho một thư mục; máy chủ chỉ
//    chấp nhận thư mục đang là liên kết của một mục trong Cổng thông tin.
//  - Trình duyệt gửi file thẳng tới URL phiên của Microsoft (không đi qua Vercel,
//    nên không vướng giới hạn 4,5 MB của serverless).
// Biến môi trường: MS_CLIENT_ID, MS_CLIENT_SECRET, MS_TENANT_ID (mặc định "organizations"),
// MS_REDIRECT_URI (tuỳ chọn), SUPABASE_SERVICE_ROLE_KEY, SUPABASE_URL/VITE_SUPABASE_URL,
// SUPABASE_ANON_KEY/VITE_SUPABASE_ANON_KEY.
import type { Express, Request, Response } from 'express';
import crypto from 'crypto';

const GRAPH = 'https://graph.microsoft.com/v1.0';
// Chỉ xin quyền với OneDrive của CHÍNH tài khoản kết nối (EVN không cho tự cấp Files.ReadWrite.All).
const SCOPES = 'offline_access User.Read Files.ReadWrite';
const STATE_TTL_MS = 10 * 60_000;
const SEARCH_ROOT = '41. Dung Chung VHIALY';
const SEARCH_LIMIT = 20;
/** Bỏ dấu, đ→d, _ - . → dấu cách, chữ thường. */
const foldName = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[đĐ]/g, 'd')
  .toLowerCase().replace(/[_\-.]+/g, ' ').replace(/\s+/g, ' ').trim();
type DriveHit = { name: string; webUrl: string; lastModifiedDateTime?: string; parentReference?: { path?: string }; folder?: unknown };

export const MAX_UPLOAD_BYTES = 250 * 1024 * 1024;
const ALLOWED_EXT = new Set([
  'pdf', 'doc', 'docx', 'xls', 'xlsx', 'xlsm', 'ppt', 'pptx', 'vsd', 'vsdx', 'txt', 'csv', 'rtf',
  'dwg', 'dxf', 'jpg', 'jpeg', 'png', 'gif', 'bmp', 'tif', 'tiff', 'heic', 'webp',
  'zip', 'rar', '7z', 'mp4', 'mov', 'avi', 'mp3', 'msg', 'eml', 'xml',
]);

const cfg = () => ({
  supaUrl: (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').replace(/\/$/, ''),
  anonKey: process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '',
  serviceKey: process.env.SUPABASE_SERVICE_ROLE_KEY || '',
  clientId: process.env.MS_CLIENT_ID || '',
  clientSecret: process.env.MS_CLIENT_SECRET || '',
  tenant: process.env.MS_TENANT_ID || 'organizations',
});
const isConfigured = () => {
  const c = cfg();
  return !!(c.supaUrl && c.anonKey && c.serviceKey && c.clientId && c.clientSecret);
};

class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

const fail = (res: Response, e: unknown) => {
  const status = e instanceof HttpError ? e.status : 500;
  if (status >= 500) console.error('[onedrive]', e);
  res.status(status).json({ error: e instanceof Error ? e.message : 'Lỗi không xác định' });
};

const b64url = (s: string | Buffer) => Buffer.from(s).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');

// ---- Người dùng cổng (Supabase) ---------------------------------------------

type PortalUser = { id: string; email: string; token: string };

async function requireUser(req: Request): Promise<PortalUser> {
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!token) throw new HttpError(401, 'Chưa đăng nhập');
  const { supaUrl, anonKey } = cfg();
  const r = await fetch(`${supaUrl}/auth/v1/user`, { headers: { apikey: anonKey, Authorization: `Bearer ${token}` } });
  if (!r.ok) throw new HttpError(401, 'Phiên đăng nhập không hợp lệ');
  const u = await r.json() as { id?: string; email?: string };
  if (!u.id) throw new HttpError(401, 'Phiên đăng nhập không hợp lệ');
  return { id: u.id, email: u.email || '', token };
}

async function checkAdmin(user: PortalUser): Promise<boolean> {
  const { supaUrl, anonKey } = cfg();
  const r = await fetch(`${supaUrl}/rest/v1/rpc/is_admin`, {
    method: 'POST',
    headers: { apikey: anonKey, Authorization: `Bearer ${user.token}`, 'Content-Type': 'application/json' },
    body: '{}',
  });
  return r.ok && (await r.json()) === true;
}

async function requireAdmin(req: Request): Promise<PortalUser> {
  const user = await requireUser(req);
  if (!(await checkAdmin(user))) throw new HttpError(403, 'Chỉ admin được thực hiện');
  return user;
}

// ---- Bảng onedrive_connection (service role) -------------------------------

type Connection = { account: string; refresh_token: string; connected_by: string | null; updated_at: string };

async function serviceFetch(path: string, init: RequestInit = {}) {
  const { supaUrl, serviceKey } = cfg();
  return fetch(`${supaUrl}/rest/v1/${path}`, {
    ...init,
    headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, 'Content-Type': 'application/json', ...(init.headers || {}) },
  });
}

async function loadConnection(): Promise<Connection | null> {
  const r = await serviceFetch('onedrive_connection?id=eq.main&select=account,refresh_token,connected_by,updated_at&limit=1');
  if (!r.ok) throw new HttpError(500, `Không đọc được kết nối OneDrive (${r.status}). Đã chạy supabase/sql/onedrive-upload.sql chưa?`);
  const rows = await r.json() as Connection[];
  return rows[0] || null;
}

/** Chỉ cập nhật refresh token mới (PATCH — upsert thiếu cột account sẽ vi phạm NOT NULL). */
async function updateRefreshToken(refreshToken: string) {
  const r = await serviceFetch('onedrive_connection?id=eq.main', {
    method: 'PATCH',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({ refresh_token: refreshToken, updated_at: new Date().toISOString() }),
  });
  if (!r.ok) throw new Error(`PATCH onedrive_connection ${r.status}: ${(await r.text()).slice(0, 200)}`);
}

async function saveConnection(row: Partial<Connection>) {
  const r = await serviceFetch('onedrive_connection?on_conflict=id', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ id: 'main', ...row, updated_at: new Date().toISOString() }),
  });
  if (!r.ok) throw new HttpError(500, `Không lưu được kết nối OneDrive (${r.status})`);
}

async function logUpload(user: PortalUser, details: string) {
  await serviceFetch('activity_logs', {
    method: 'POST',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({
      userId: user.id, userEmail: user.email, userName: user.email.split('@')[0],
      action: 'Tải lên OneDrive', details: details.slice(0, 500),
    }),
  }).catch(() => { /* ghi nhật ký lỗi không chặn việc tải lên */ });
}

// ---- Microsoft token ---------------------------------------------------------

let cachedAccess: { token: string; exp: number } | null = null;

async function tokenRequest(params: Record<string, string>) {
  const { clientId, clientSecret, tenant } = cfg();
  const r = await fetch(`https://login.microsoftonline.com/${tenant}/oauth2/v2.0/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, scope: SCOPES, ...params }),
  });
  const data = await r.json() as { access_token?: string; refresh_token?: string; expires_in?: number; error_description?: string };
  if (!r.ok || !data.access_token) throw new HttpError(502, `Microsoft từ chối: ${(data.error_description || r.status).toString().split('\n')[0]}`);
  return data as { access_token: string; refresh_token?: string; expires_in: number };
}

let refreshing: Promise<string> | null = null;

/** Access token Microsoft; nhiều lời gọi cùng lúc dùng chung một lần làm mới. */
function getAccessToken(): Promise<string> {
  if (cachedAccess && cachedAccess.exp > Date.now() + 60_000) return Promise.resolve(cachedAccess.token);
  refreshing ||= refreshAccessToken().finally(() => { refreshing = null; });
  return refreshing;
}

async function refreshAccessToken(): Promise<string> {
  const conn = await loadConnection();
  if (!conn) throw new HttpError(503, 'Admin chưa kết nối OneDrive');
  let t;
  try {
    t = await tokenRequest({ grant_type: 'refresh_token', refresh_token: conn.refresh_token });
  } catch (e) {
    throw new HttpError(503, 'Kết nối OneDrive đã hết hạn — admin cần kết nối lại. ' + (e instanceof Error ? e.message : ''));
  }
  // Microsoft cấp refresh token mới mỗi lần làm mới — lưu lại để kết nối không hết hạn.
  // Lưu hỏng thì token cũ vẫn còn hạn — không chặn việc tải lên, chỉ ghi log.
  if (t.refresh_token && t.refresh_token !== conn.refresh_token) {
    await updateRefreshToken(t.refresh_token).catch((e) => console.warn('[onedrive] không lưu được refresh token mới:', e));
  }
  cachedAccess = { token: t.access_token, exp: Date.now() + t.expires_in * 1000 };
  return t.access_token;
}

async function graph<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = await getAccessToken();
  const r = await fetch(`${GRAPH}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...(init.headers || {}) },
  });
  if (!r.ok) {
    const body = await r.json().catch(() => ({})) as { error?: { message?: string } };
    throw new HttpError(r.status === 404 || r.status === 403 ? 400 : 502,
      r.status === 404 || r.status === 403
        ? `Không truy cập được (${r.status}: ${(body.error?.message || '').slice(0, 120)})`
        : `OneDrive báo lỗi: ${body.error?.message || r.status}`);
  }
  return r.json() as Promise<T>;
}

// ---- state OAuth (ký HMAC, không cần lưu) ------------------------------------

const sign = (payload: string) => b64url(crypto.createHmac('sha256', cfg().clientSecret).update(payload).digest());

function makeState(uid: string) {
  const payload = b64url(JSON.stringify({ uid, exp: Date.now() + STATE_TTL_MS, n: crypto.randomBytes(8).toString('hex') }));
  return `${payload}.${sign(payload)}`;
}

function readState(state: string): { uid: string } {
  const [payload, sig] = state.split('.');
  if (!payload || !sig) throw new HttpError(400, 'Yêu cầu kết nối không hợp lệ');
  const expect = sign(payload);
  if (sig.length !== expect.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expect))) {
    throw new HttpError(400, 'Yêu cầu kết nối không hợp lệ');
  }
  const data = JSON.parse(Buffer.from(payload.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString());
  if (!data.exp || data.exp < Date.now()) throw new HttpError(400, 'Yêu cầu kết nối đã hết hạn, hãy thử lại');
  return data;
}

const redirectUri = (req: Request) =>
  process.env.MS_REDIRECT_URI || `https://${req.headers['x-forwarded-host'] || req.headers.host}/api/onedrive/callback`;

// ---- Kiểm tra thư mục đích ----------------------------------------------------

type PortalNode = { href?: string; childItems?: PortalNode[]; grandChildItems?: PortalNode[] };

function collectHrefs(nodes: PortalNode[] | undefined, out = new Set<string>()) {
  for (const n of nodes || []) {
    if (n?.href) out.add(n.href);
    collectHrefs(n?.childItems, out);
    collectHrefs(n?.grandChildItems, out);
  }
  return out;
}

/** Link thư mục OneDrive có đường dẫn: /:f:/r/personal/… hoặc link copy từ thanh địa chỉ (onedrive.aspx?id=…). */
export const isUploadableFolder = (href: string) =>
  /^https:\/\/[a-z0-9-]+\.sharepoint\.com\/(:f:\/r\/personal\/|personal\/[^/]+\/_layouts\/15\/onedrive\.aspx\?(.*&)?id=)/i.test(href);

/**
 * Tách (máy chủ, site cá nhân, đường dẫn trong "Documents") từ link OneDrive cá nhân:
 *  - https://x-my.sharepoint.com/:f:/r/personal/u/Documents/A/B?…
 *  - https://x-my.sharepoint.com/personal/u/_layouts/15/onedrive.aspx?id=/personal/u/Documents/A/B&…
 * Link chia sẻ dạng mã (/:f:/g/…) không có đường dẫn → không hỗ trợ (trả null).
 */
export function parsePersonalPath(href: string): { host: string; site: string; path: string } | null {
  let url: URL;
  try { url = new URL(href); } catch { return null; }
  let full = '';
  if (/\/_layouts\/15\/onedrive\.aspx$/i.test(url.pathname)) full = url.searchParams.get('id') || '';
  else if (url.pathname.startsWith('/:f:/r/')) full = decodeURIComponent(url.pathname.slice('/:f:/r'.length));
  const m = full.match(/^\/personal\/([^/]+)\/Documents(\/.*)?$/i);
  if (!m) return null;
  const path = (m[2] || '').split('/').filter(Boolean);
  if (path.some((seg) => seg === '..' || seg === '.')) return null;
  return { host: url.host, site: m[1], path: path.join('/') };
}

let myDrive: { id: string; root: string } | null = null;

/** OneDrive của tài khoản đã kết nối: id + đường dẫn gốc dạng "host/personal/u". */
async function getMyDrive() {
  if (myDrive) return myDrive;
  const d = await graph<{ id: string; webUrl: string }>('/me/drive?$select=id,webUrl');
  const u = new URL(d.webUrl); // https://x-my.sharepoint.com/personal/u/Documents
  myDrive = { id: d.id, root: `${u.host}${u.pathname.replace(/\/Documents\/?$/i, '')}`.toLowerCase() };
  return myDrive;
}

async function resolveFolder(href: string): Promise<{ driveId: string; id: string; name: string }> {
  const p = parsePersonalPath(href);
  if (!p) throw new HttpError(400, 'Hãy dùng link thư mục dạng copy từ thanh địa chỉ OneDrive (…onedrive.aspx?id=…) hoặc /:f:/r/…');
  const drive = await getMyDrive();
  if (`${p.host}/personal/${p.site}`.toLowerCase() !== drive.root) {
    throw new HttpError(400, 'Thư mục này không nằm trong OneDrive của tài khoản đã kết nối');
  }
  const rel = p.path.split('/').map(encodeURIComponent).join('/');
  const item = await graph<{ id: string; name: string; folder?: unknown }>(
    `/me/drive/${rel ? `root:/${rel}` : 'root'}?$select=id,name,folder`,
  );
  if (!item.folder) throw new HttpError(400, 'Liên kết không trỏ tới một thư mục');
  return { driveId: drive.id, id: item.id, name: item.name };
}

async function assertFolderInPortal(user: PortalUser, itemId: string, href: string) {
  if (!/^[0-9a-f-]{36}$/i.test(itemId)) throw new HttpError(400, 'Mục không hợp lệ');
  if (!isUploadableFolder(href)) throw new HttpError(400, 'Liên kết không phải thư mục OneDrive');
  const { supaUrl, anonKey } = cfg();
  const r = await fetch(`${supaUrl}/rest/v1/portal_items?id=eq.${itemId}&select=href,subItems&limit=1`, {
    headers: { apikey: anonKey, Authorization: `Bearer ${user.token}` },
  });
  const rows = r.ok ? await r.json() as { href?: string; subItems?: PortalNode[] }[] : [];
  const item = rows[0];
  if (!item) throw new HttpError(404, 'Không tìm thấy mục');
  const hrefs = collectHrefs(item.subItems);
  if (item.href) hrefs.add(item.href);
  if (!hrefs.has(href)) throw new HttpError(403, 'Thư mục này không thuộc mục đã chọn');
}

const cleanFileName = (name: string) =>
  name.normalize('NFC').replace(/[\u0000-\u001f"*:<>?/\\|#%]/g, '_').replace(/^[\s.]+|[\s.]+$/g, '').slice(0, 180);

// ---- Routes ------------------------------------------------------------------

// ---- Đọc file trong OneDrive đã kết nối (dùng cho số liệu nước thải) ---------

const fileIdCache = new Map<string, string>();

/**
 * Tải nội dung một file trong OneDrive của tài khoản đã kết nối, tìm theo tên file và
 * mã sourcedoc (GUID trong link Doc.aspx?sourcedoc={…}) để không nhầm file trùng tên.
 */
export async function downloadOneDriveFile(fileName: string, sourceDocId: string, folderPath?: string): Promise<ArrayBuffer> {
  if (!isConfigured()) throw new Error('OneDrive chưa được cấu hình');
  // Biết thư mục thì đọc thẳng theo đường dẫn (chắc chắn nhất); không được mới phải dò tìm.
  let pathError = '';
  if (folderPath) {
    try {
      const rel = [...folderPath.split('/').filter(Boolean), fileName].map(encodeURIComponent).join('/');
      return await fetchDriveContent(`/me/drive/root:/${rel}`);
    } catch (e) {
      pathError = e instanceof Error ? e.message : String(e);
      console.warn('[onedrive] đọc theo đường dẫn lỗi, chuyển sang dò tìm:', pathError);
    }
  }
  try {
    return await downloadOnce(fileName, sourceDocId);
  } catch (e) {
    if (pathError) {
      // Báo cả lỗi đọc theo đường dẫn để biết nguyên nhân thật.
      const retry = await downloadOnce(fileName, sourceDocId).catch((e2) => e2);
      if (retry instanceof ArrayBuffer) return retry;
      throw new Error(`Đường dẫn: ${pathError} | Dò tìm: ${retry instanceof Error ? retry.message : retry}`);
    }
    // Thử lại một lần với token và id file mới (token cache có thể đã bị thu hồi, file có thể đã đổi id).
    console.warn('[onedrive] tải file lỗi, thử lại:', e instanceof Error ? e.message : e);
    cachedAccess = null;
    fileIdCache.delete(sourceDocId.toLowerCase());
    return downloadOnce(fileName, sourceDocId);
  }
}

/**
 * Tải nội dung một driveItem (itemPath: "/me/drive/items/{id}" hoặc "/me/drive/root:/a/b.xlsx").
 * Ưu tiên link tải sẵn quyền (@microsoft.graph.downloadUrl — KHÔNG dùng $select vì có lúc
 * Microsoft bỏ trường này); không có thì gọi /content kèm token.
 */
async function fetchDriveContent(itemPath: string): Promise<ArrayBuffer> {
  const meta = await graph<{ id: string; file?: unknown; '@microsoft.graph.downloadUrl'?: string }>(itemPath);
  if (!meta.file) throw new Error('Đường dẫn không phải là file');
  const dl = meta['@microsoft.graph.downloadUrl'];
  const r = dl
    ? await fetch(dl)
    : await fetch(`${GRAPH}/me/drive/items/${meta.id}/content`, { headers: { Authorization: `Bearer ${await getAccessToken()}` } });
  if (!r.ok) throw new Error(`Không tải được nội dung file (${r.status}${dl ? ', link tải' : ', /content'})`);
  return r.arrayBuffer();
}

type DriveFile = { id: string; name: string; sharepointIds?: { listItemUniqueId?: string } };
const FILE_SELECT = '$select=id,name,sharepointIds';

/**
 * Tìm id của file trong OneDrive đã kết nối. Tìm kiếm của OneDrive lúc được lúc không,
 * nên id tìm được lưu vào bảng settings (settings/onedrive_file_<guid>) để lần sau dùng thẳng.
 */
async function findFileId(fileName: string, sourceDocId: string): Promise<string> {
  const key = sourceDocId.toLowerCase();
  const cached = fileIdCache.get(key);
  if (cached) return cached;

  const nameNfc = fileName.normalize('NFC');
  const matches = (f: DriveFile) =>
    (f.sharepointIds?.listItemUniqueId || '').toLowerCase() === key || f.name.normalize('NFC') === nameNfc;
  const settingId = `onedrive_file_${key}`;

  // 1. id đã lưu từ lần trước
  const saved = await serviceFetch(`settings?id=eq.${settingId}&select=url&limit=1`)
    .then((r) => (r.ok ? r.json() as Promise<{ url: string }[]> : []))
    .catch(() => [] as { url: string }[]);
  if (saved[0]?.url) {
    const f = await graph<DriveFile>(`/me/drive/items/${encodeURIComponent(saved[0].url)}?${FILE_SELECT}`).catch(() => null);
    if (f && matches(f)) { fileIdCache.set(key, f.id); return f.id; }
  }

  // 2. tìm theo nhiều cách: các từ khoá ngắn dần + danh sách file mở gần đây
  const base = fileName.replace(/\.[^.]+$/, '');
  const queries = [base, base.replace(/^\d+\.\s*/, ''), 'nước thải sản xuất', 'NMTĐ IALY'];
  const lists: Promise<DriveFile[]>[] = queries.map((q) =>
    graph<{ value: DriveFile[] }>(`/me/drive/root/search(q='${encodeURIComponent(q.replace(/'/g, "''"))}')?${FILE_SELECT}&$top=100`)
      .then((r) => r.value).catch(() => []));
  lists.push(graph<{ value: (DriveFile & { remoteItem?: DriveFile })[] }>('/me/drive/recent?$top=100')
    .then((r) => r.value.map((v) => ({ ...v, ...(v.remoteItem ? { id: v.remoteItem.id, sharepointIds: v.remoteItem.sharepointIds } : {}) })))
    .catch(() => []));
  const all = (await Promise.all(lists)).flat();
  const hit = all.find((f) => (f.sharepointIds?.listItemUniqueId || '').toLowerCase() === key) || all.find(matches);
  if (!hit) throw new Error(`Không tìm thấy file "${fileName}" trong OneDrive (đã xét ${all.length} kết quả)`);

  fileIdCache.set(key, hit.id);
  await serviceFetch('settings?on_conflict=id', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ id: settingId, url: hit.id, updatedAt: new Date().toISOString() }),
  }).catch(() => { /* không lưu được thì lần sau tìm lại */ });
  return hit.id;
}

async function downloadOnce(fileName: string, sourceDocId: string): Promise<ArrayBuffer> {
  const key = sourceDocId.toLowerCase();
  const id = await findFileId(fileName, sourceDocId);
  try {
    return await fetchDriveContent(`/me/drive/items/${id}`);
  } catch (e) {
    fileIdCache.delete(key);
    throw e;
  }
}

export function registerOneDriveRoutes(app: Express) {
  app.get('/api/onedrive/status', async (req, res) => {
    try {
      const user = await requireUser(req);
      if (!isConfigured()) return res.json({ configured: false, connected: false, isAdmin: await checkAdmin(user) });
      const [conn, admin] = await Promise.all([loadConnection(), checkAdmin(user)]);
      res.json({
        configured: true,
        connected: !!conn,
        isAdmin: admin,
        maxBytes: MAX_UPLOAD_BYTES,
        // Tài khoản Microsoft đang dùng chỉ hiện cho admin.
        ...(admin && conn ? { account: conn.account, updatedAt: conn.updated_at } : {}),
      });
    } catch (e) { fail(res, e); }
  });

  app.post('/api/onedrive/connect', async (req, res) => {
    try {
      if (!isConfigured()) throw new HttpError(503, 'Máy chủ chưa cấu hình MS_CLIENT_ID / MS_CLIENT_SECRET / SUPABASE_SERVICE_ROLE_KEY');
      const admin = await requireAdmin(req);
      const { clientId, tenant } = cfg();
      const url = `https://login.microsoftonline.com/${tenant}/oauth2/v2.0/authorize?` + new URLSearchParams({
        client_id: clientId,
        response_type: 'code',
        redirect_uri: redirectUri(req),
        response_mode: 'query',
        scope: SCOPES,
        prompt: 'select_account',
        state: makeState(admin.id),
      });
      res.json({ url });
    } catch (e) { fail(res, e); }
  });

  app.get('/api/onedrive/callback', async (req, res) => {
    const back = (status: string, msg = '') =>
      res.redirect(`/?onedrive=${status}${msg ? `&msg=${encodeURIComponent(msg.slice(0, 200))}` : ''}`);
    try {
      if (!isConfigured()) return back('error', 'Máy chủ chưa cấu hình');
      if (req.query.error) return back('error', String(req.query.error_description || req.query.error));
      const { uid } = readState(String(req.query.state || ''));
      const t = await tokenRequest({ grant_type: 'authorization_code', code: String(req.query.code || ''), redirect_uri: redirectUri(req) });
      if (!t.refresh_token) throw new HttpError(502, 'Microsoft không cấp refresh token (thiếu quyền offline_access)');
      const me = await fetch(`${GRAPH}/me?$select=userPrincipalName,mail`, { headers: { Authorization: `Bearer ${t.access_token}` } })
        .then((r) => r.json()) as { userPrincipalName?: string; mail?: string };
      await saveConnection({ account: me.mail || me.userPrincipalName || 'không rõ', refresh_token: t.refresh_token, connected_by: uid });
      cachedAccess = { token: t.access_token, exp: Date.now() + t.expires_in * 1000 };
      myDrive = null;
      back('connected');
    } catch (e) {
      console.error('[onedrive] callback', e);
      back('error', e instanceof Error ? e.message : 'Lỗi kết nối');
    }
  });

  app.post('/api/onedrive/disconnect', async (req, res) => {
    try {
      await requireAdmin(req);
      const r = await serviceFetch('onedrive_connection?id=eq.main', { method: 'DELETE' });
      if (!r.ok) throw new HttpError(500, 'Không xoá được kết nối');
      cachedAccess = null;
      myDrive = null;
      res.json({ ok: true });
    } catch (e) { fail(res, e); }
  });

  // GET /api/onedrive/search?q= → tìm file/thư mục trong "41. Dung Chung VHIALY" (OneDrive tài khoản đã kết nối).
  app.get('/api/onedrive/search', async (req, res) => {
    try {
      if (!isConfigured()) throw new HttpError(503, 'OneDrive chưa được cấu hình');
      await requireUser(req);
      // NFC: bàn phím điện thoại có thể gửi chữ có dấu dạng tách (NFD).
      const q = String(req.query.q || '').normalize('NFC').replace(/['"\\]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
      if (q.length < 2) { res.json({ items: [] }); return; }
      // Microsoft tìm cả nội dung trong file → lấy rộng rồi chỉ giữ file có TÊN chứa đủ các từ khoá
      // (so không dấu, coi _ - . như dấu cách: "van đĩa" khớp "VAN ĐĨA", "van_dia", "Van-Dia").
      const root = encodeURI(SEARCH_ROOT);
      const words = foldName(q).split(' ').filter(Boolean);
      const queries = [...new Set([q, foldName(q)])];
      const seen = new Set<string>();
      const hits: DriveHit[] = [];
      let lastErr: unknown = null;
      for (const qq of queries) {
        // Một truy vấn lỗi không làm hỏng cả lượt tìm (vẫn còn truy vấn không dấu).
        let r: { value: DriveHit[] };
        try {
          r = await graph<{ value: DriveHit[] }>(
            `/me/drive/root:/${root}:/search(q='${encodeURIComponent(qq)}')?$top=200&$select=id,name,webUrl,lastModifiedDateTime,parentReference,file,folder`,
          );
        } catch (e) { lastErr = e; console.warn('[onedrive search]', qq, e); continue; }
        for (const h of r.value || []) {
          if (seen.has(h.webUrl)) continue;
          seen.add(h.webUrl);
          const n = foldName(h.name);
          if (words.every((w) => n.includes(w))) hits.push(h);
        }
      }
      if (!hits.length && lastErr && queries.length === 1) throw lastErr;
      const items = hits.slice(0, SEARCH_LIMIT).map((h) => ({
        name: h.name,
        url: h.webUrl,
        folder: !!h.folder,
        modified: h.lastModifiedDateTime || null,
        parent: decodeURIComponent((h.parentReference?.path || '').replace(/^.*?root:\/?/, '')).split('/').filter(Boolean).slice(-2).join(' › '),
      }));
      res.set('Cache-Control', 'no-store');
      res.json({ items });
    } catch (e) { fail(res, e); }
  });

  app.post('/api/onedrive/upload-session', async (req, res) => {
    try {
      if (!isConfigured()) throw new HttpError(503, 'Chức năng tải lên chưa được cấu hình');
      const user = await requireUser(req);
      const { itemId, folderHref, fileName, size } = req.body || {};
      if (typeof itemId !== 'string' || typeof folderHref !== 'string' || typeof fileName !== 'string') {
        throw new HttpError(400, 'Thiếu thông tin tệp');
      }
      const bytes = Number(size);
      if (!Number.isFinite(bytes) || bytes <= 0) throw new HttpError(400, 'Tệp rỗng');
      if (bytes > MAX_UPLOAD_BYTES) throw new HttpError(400, `Tệp quá lớn (tối đa ${MAX_UPLOAD_BYTES / 1024 / 1024} MB)`);
      const name = cleanFileName(fileName);
      const ext = (name.split('.').pop() || '').toLowerCase();
      if (!name || !name.includes('.') || !ALLOWED_EXT.has(ext)) throw new HttpError(400, `Không cho phép tải lên tệp .${ext || '?'}`);

      await assertFolderInPortal(user, itemId, folderHref);

      const folder = await resolveFolder(folderHref);
      const session = await graph<{ uploadUrl: string }>(
        `/drives/${folder.driveId}/items/${folder.id}:/${encodeURIComponent(name)}:/createUploadSession`,
        { method: 'POST', body: JSON.stringify({ item: { '@microsoft.graph.conflictBehavior': 'rename', name } }) },
      );
      await logUpload(user, `${name} (${(bytes / 1024 / 1024).toFixed(2)} MB) → ${folder.name}`);
      res.json({ uploadUrl: session.uploadUrl, name, folder: folder.name });
    } catch (e) { fail(res, e); }
  });
}

// ---- Tệp đính kèm của Nhóm thảo luận: lưu trên OneDrive -----------------------
// Thư mục: 41. Dung Chung VHIALY/Thảo luận/<tên nhóm> (<8 ký tự đầu id nhóm>)/<yyyy-mm>/
// Người dùng không mở link OneDrive trực tiếp: máy chủ kiểm tra người xem là thành viên nhóm (RLS Supabase
// với token của chính họ) rồi mới trả link tải tạm thời của Microsoft (hết hạn sau khoảng 1 giờ).
const DISCUSSION_ROOT = '41. Dung Chung VHIALY/Thảo luận';
export const DISCUSSION_MAX_BYTES = 100 * 1024 * 1024;
const UUID_RE = /^[0-9a-f-]{36}$/i;

/** Gọi REST Supabase bằng token của người dùng (RLS áp dụng như trên trình duyệt). */
async function userRest(user: PortalUser, path: string, init: RequestInit = {}) {
  const { supaUrl, anonKey } = cfg();
  return fetch(`${supaUrl}/rest/v1/${path}`, {
    ...init,
    headers: { apikey: anonKey, Authorization: `Bearer ${user.token}`, 'Content-Type': 'application/json', ...(init.headers || {}) },
  });
}

/** Nhóm mà người dùng là thành viên; không phải thành viên -> 403. */
async function memberGroup(user: PortalUser, groupId: string) {
  if (!UUID_RE.test(groupId)) throw new HttpError(400, 'Nhóm không hợp lệ');
  const ok = await userRest(user, 'rpc/is_group_member', { method: 'POST', body: JSON.stringify({ gid: groupId }) });
  if (!ok.ok || (await ok.json()) !== true) throw new HttpError(403, 'Bạn không phải thành viên của nhóm này');
  const r = await userRest(user, `discussion_groups?id=eq.${groupId}&select=id,name&limit=1`);
  const g = (r.ok ? await r.json() : [])[0] as { id: string; name: string } | undefined;
  if (!g) throw new HttpError(404, 'Không tìm thấy nhóm');
  return g;
}

const groupFolder = (g: { id: string; name: string }) => `${cleanFileName(g.name).slice(0, 80) || 'Nhom'} (${g.id.slice(0, 8)})`;

/** Tin nhắn (đọc bằng token người dùng — chỉ thành viên đọc được) + tệp OneDrive của nó, đã xác minh nằm đúng thư mục nhóm. */
async function messageFile(user: PortalUser, messageId: string) {
  if (!UUID_RE.test(messageId)) throw new HttpError(400, 'Tin nhắn không hợp lệ');
  const r = await userRest(user, `discussion_messages?id=eq.${messageId}&select=id,group_id,sender_id,file_path,file_name&limit=1`);
  const m = (r.ok ? await r.json() : [])[0] as { id: string; group_id: string; sender_id: string; file_path: string | null; file_name: string | null } | undefined;
  if (!m) throw new HttpError(404, 'Không tìm thấy tin nhắn (hoặc bạn không phải thành viên nhóm)');
  if (!m.file_path?.startsWith('od:')) return { m, item: null };
  const itemId = m.file_path.slice(3);
  if (!/^[A-Za-z0-9!._-]{5,200}$/.test(itemId)) throw new HttpError(400, 'Tệp không hợp lệ');
  const item = await graph<{ id: string; name: string; parentReference?: { path?: string }; '@microsoft.graph.downloadUrl'?: string }>(`/me/drive/items/${encodeURIComponent(itemId)}`);
  // Chặn tin nhắn trỏ tới tệp OneDrive khác: tệp phải nằm trong thư mục Thảo luận của đúng nhóm này.
  const parent = decodeURIComponent(item.parentReference?.path || '');
  const segs = parent.split('/');
  if (!parent.includes('/Thảo luận/') && !parent.normalize('NFC').includes('/Thảo luận/')) throw new HttpError(403, 'Tệp không thuộc thư mục Thảo luận');
  if (!segs.some((s) => s.endsWith(`(${m.group_id.slice(0, 8)})`))) throw new HttpError(403, 'Tệp không thuộc nhóm này');
  return { m, item };
}

export function registerDiscussionFileRoutes(app: Express) {
  // Phiên tải lên OneDrive cho tệp gửi trong nhóm (trình duyệt gửi thẳng tới Microsoft theo từng phần).
  app.post('/api/discussion/upload-session', async (req, res) => {
    try {
      if (!isConfigured()) throw new HttpError(503, 'OneDrive chưa được cấu hình');
      const user = await requireUser(req);
      const { groupId, fileName, size } = req.body || {};
      if (typeof groupId !== 'string' || typeof fileName !== 'string') throw new HttpError(400, 'Thiếu thông tin tệp');
      const bytes = Number(size);
      if (!Number.isFinite(bytes) || bytes <= 0) throw new HttpError(400, 'Tệp rỗng');
      if (bytes > DISCUSSION_MAX_BYTES) throw new HttpError(400, `Tệp quá lớn (tối đa ${DISCUSSION_MAX_BYTES / 1024 / 1024} MB)`);
      const name = cleanFileName(fileName);
      const ext = (name.split('.').pop() || '').toLowerCase();
      if (!name.includes('.') || !ALLOWED_EXT.has(ext)) throw new HttpError(400, `Không cho phép gửi tệp .${ext || '?'}`);
      const g = await memberGroup(user, groupId);
      const vn = new Date(Date.now() + 7 * 3600_000);
      const month = `${vn.getUTCFullYear()}-${String(vn.getUTCMonth() + 1).padStart(2, '0')}`;
      const rel = [...DISCUSSION_ROOT.split('/'), groupFolder(g), month, name].map(encodeURIComponent).join('/');
      // Tải lên theo đường dẫn: OneDrive tự tạo thư mục còn thiếu; trùng tên thì tự đổi tên.
      const session = await graph<{ uploadUrl: string }>(`/me/drive/root:/${rel}:/createUploadSession`, {
        method: 'POST', body: JSON.stringify({ item: { '@microsoft.graph.conflictBehavior': 'rename' } }),
      });
      await logUpload(user, `[Thảo luận: ${g.name}] ${name} (${(bytes / 1024 / 1024).toFixed(2)} MB)`);
      res.json({ uploadUrl: session.uploadUrl, name });
    } catch (e) { fail(res, e); }
  });

  // Link xem / tải tạm thời (khoảng 1 giờ) — chỉ thành viên nhóm.
  app.get('/api/discussion/file/:messageId', async (req, res) => {
    try {
      if (!isConfigured()) throw new HttpError(503, 'OneDrive chưa được cấu hình');
      const user = await requireUser(req);
      const { item } = await messageFile(user, req.params.messageId);
      const url = item?.['@microsoft.graph.downloadUrl'];
      if (!url) throw new HttpError(404, 'Tệp không còn trên OneDrive');
      res.set('Cache-Control', 'no-store');
      res.json({ url, name: item!.name });
    } catch (e) { fail(res, e); }
  });

  // Xoá tin nhắn + tệp trên OneDrive (tệp vào Thùng rác OneDrive, khôi phục được). Người gửi hoặc admin.
  app.delete('/api/discussion/message/:messageId', async (req, res) => {
    try {
      const user = await requireUser(req);
      const id = req.params.messageId;
      if (!UUID_RE.test(id)) throw new HttpError(400, 'Tin nhắn không hợp lệ');
      const r = await userRest(user, `discussion_messages?id=eq.${id}&select=sender_id,file_path&limit=1`);
      const m = (r.ok ? await r.json() : [])[0] as { sender_id: string; file_path: string | null } | undefined;
      if (!m) throw new HttpError(404, 'Không tìm thấy tin nhắn');
      if (m.sender_id !== user.id && !(await checkAdmin(user))) throw new HttpError(403, 'Chỉ người gửi hoặc admin được xoá');
      // Tệp đã mất / không truy cập được trên OneDrive thì vẫn xoá được tin.
      const item = m.file_path?.startsWith('od:') && isConfigured() ? (await messageFile(user, id).catch(() => null))?.item ?? null : null;
      // Xoá tin trước bằng token người dùng (RLS kiểm tra lại quyền); xoá được mới xoá tệp.
      const del = await userRest(user, `discussion_messages?id=eq.${id}`, { method: 'DELETE', headers: { Prefer: 'return=representation' } });
      const rows = del.ok ? await del.json() as unknown[] : [];
      if (!rows.length) throw new HttpError(403, 'Không xoá được tin nhắn này');
      if (item) {
        // DELETE của Graph trả 204 không có nội dung nên gọi thẳng, không qua graph() (hàm đó đọc JSON).
        const dr = await fetch(`${GRAPH}/me/drive/items/${encodeURIComponent(item.id)}`, { method: 'DELETE', headers: { Authorization: `Bearer ${await getAccessToken()}` } });
        if (!dr.ok && dr.status !== 404) console.warn('[discussion] xoá tệp OneDrive lỗi', dr.status);
      }
      res.json({ ok: true });
    } catch (e) { fail(res, e); }
  });
}

/**
 * Tải file qua link chia sẻ (OneDrive/SharePoint của người khác, tài khoản đã kết nối có quyền xem):
 * Graph /shares/u!<base64url(link)>/driveItem.
 */
export async function downloadSharedFile(shareUrl: string): Promise<ArrayBuffer> {
  if (!isConfigured()) throw new Error('OneDrive chưa được cấu hình');
  const id = 'u!' + Buffer.from(shareUrl, 'utf8').toString('base64').replace(/=+$/, '').replace(/\//g, '_').replace(/\+/g, '-');
  const meta = await graph<{ id: string; file?: unknown; parentReference?: { driveId?: string }; '@microsoft.graph.downloadUrl'?: string }>(`/shares/${id}/driveItem`);
  if (!meta.file) throw new Error('Link chia sẻ không trỏ tới một file');
  const dl = meta['@microsoft.graph.downloadUrl'];
  const r = dl
    ? await fetch(dl)
    : await fetch(`${GRAPH}/shares/${id}/driveItem/content`, { headers: { Authorization: `Bearer ${await getAccessToken()}` } });
  if (!r.ok) throw new Error(`Không tải được file qua link chia sẻ (${r.status})`);
  return r.arrayBuffer();
}


// ---- Đọc lại file chỉ khi file đổi -------------------------------------------
// Hỏi OneDrive "phiên bản" (eTag) của file — rất nhẹ, không tải nội dung. Cứ VERSION_CHECK_MS mới hỏi một lần;
// file chưa đổi thì dùng tiếp số liệu đã đọc, đổi rồi mới tải và đọc lại cả file.
const VERSION_CHECK_MS = 3 * 60_000;

/** Phiên bản hiện tại của file theo đường dẫn (eTag / lần sửa cuối); null khi chưa cấu hình OneDrive. */
export async function oneDriveVersion(fileName: string, folderPath: string): Promise<string | null> {
  if (!isConfigured()) return null;
  const rel = [...folderPath.split('/').filter(Boolean), fileName].map(encodeURIComponent).join('/');
  const m = await graph<{ eTag?: string; lastModifiedDateTime?: string }>(`/me/drive/root:/${rel}?$select=eTag,lastModifiedDateTime`);
  return m.eTag || m.lastModifiedDateTime || null;
}

export type VersionedCache = { at: number; version?: string | null; checkedAt?: number };

/**
 * Số liệu đã đọc còn dùng được không. Không biết phiên bản (đọc bản trên máy, lỗi) thì chỉ giữ VERSION_CHECK_MS.
 * Hỏi phiên bản lỗi (mạng chập chờn) thì tạm dùng bản đang có, lần sau hỏi lại.
 */
export async function stillCurrent(c: VersionedCache | null, file: { name: string; folderPath: string }): Promise<boolean> {
  if (!c) return false;
  const now = Date.now();
  if (now - (c.checkedAt ?? c.at) < VERSION_CHECK_MS) return true;
  if (!c.version) return false;
  const v = await oneDriveVersion(file.name, file.folderPath).catch(() => undefined);
  if (v === undefined || v === c.version) { c.checkedAt = now; return true; }
  return false;
}
