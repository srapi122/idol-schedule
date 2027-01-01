/**
 * IDOL TAITE RADAR - Backend Server & Ticket Crawler
 * Node.js Native HTTP Server (No external npm dependencies required)
 * 
 * Features:
 * 1. Static file hosting (index.html, style.css, app.js)
 * 2. Ticket site scraping proxy (TIGET, TicketDive, LivePocket)
 * 3. Twitter(X) Notice Feed -> Ticket URL auto-crawl pipeline
 */

const http = require('http');
const https = require('https');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const url = require('url');

const PORT = process.env.PORT || 5173;
const PUBLIC_DIR = __dirname;
const SYNC_TOKEN = (process.env.SYNC_TOKEN || '').trim();
const SYNC_REQUIRE_READ_AUTH = process.env.SYNC_REQUIRE_READ_AUTH === 'true';

// Helper: Current date YYYY-MM-DD in Asia/Tokyo
function getTodayJST() {
  const now = new Date();
  const jst = new Date(now.getTime() + 9 * 60 * 60 * 1000);
  return jst.toISOString().slice(0, 10);
}

// Helper: Extract sync token from Authorization: Bearer <token> or X-Sync-Token
function extractRequestToken(req) {
  const authHeader = req.headers['authorization'];
  if (typeof authHeader === 'string' && authHeader.toLowerCase().startsWith('bearer ')) {
    return authHeader.slice(7).trim();
  }
  const syncHeader = req.headers['x-sync-token'];
  if (typeof syncHeader === 'string') {
    return syncHeader.trim();
  }
  return '';
}

function isAuthorizedSyncRequest(req) {
  if (!SYNC_TOKEN) return true;
  const token = extractRequestToken(req);
  if (!token) return false;
  const a = Buffer.from(token, 'utf8');
  const b = Buffer.from(SYNC_TOKEN, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

// MIME types for static hosting
const MIME_TYPES = {
  '.html': 'text/html; charset=UTF-8',
  '.css': 'text/css; charset=UTF-8',
  '.js': 'application/javascript; charset=UTF-8',
  '.json': 'application/json; charset=UTF-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

// Helper: Decode HTML entities (handles named, decimal, hex, and double-encoded entities)
function decodeHtmlEntities(str) {
  if (typeof str !== 'string' || !str) return '';
  const named = {
    '&nbsp;': ' ',
    '&quot;': '"',
    '&apos;': "'",
    '&#39;': "'",
    '&#x27;': "'",
    '&lt;': '<',
    '&gt;': '>',
    '&amp;': '&'
  };
  let cur = str;
  for (let pass = 0; pass < 2; pass++) {
    const next = cur
      .replace(/&#(\d+);/g, (m, dec) => {
        const code = Number(dec);
        try {
          return Number.isFinite(code) && code >= 0 && code <= 0x10FFFF ? String.fromCodePoint(code) : m;
        } catch (e) {
          return m;
        }
      })
      .replace(/&#x([0-9a-f]+);/gi, (m, hex) => {
        const code = parseInt(hex, 16);
        try {
          return Number.isFinite(code) && code >= 0 && code <= 0x10FFFF ? String.fromCodePoint(code) : m;
        } catch (e) {
          return m;
        }
      })
      .replace(/&(?:nbsp|quot|apos|lt|gt|amp|#39|#x27);/gi, (m) => named[m.toLowerCase()] || m);
    if (next === cur) break;
    cur = next;
  }
  return cur;
}

// Helper: Safely read HTTP request body as UTF-8 without splitting multi-byte characters across chunks
function readRequestBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', chunk => {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    });
    req.on('end', () => {
      resolve(Buffer.concat(chunks).toString('utf8'));
    });
    req.on('error', reject);
  });
}

// Helper: HTTP GET request with redirect following (Buffer.concat prevents UTF-8 multi-byte mojibake)
function fetchUrl(targetUrl, maxRedirects = 3) {
  return new Promise((resolve, reject) => {
    if (maxRedirects <= 0) {
      return reject(new Error('Too many redirects'));
    }

    const parsed = url.parse(targetUrl);
    const client = parsed.protocol === 'https:' ? https : http;

    const options = {
      hostname: parsed.hostname,
      port: parsed.port || (parsed.protocol === 'https:' ? 443 : 80),
      path: parsed.path,
      method: 'GET',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'ja,en-US;q=0.9,en;q=0.8'
      }
    };

    const req = client.request(options, (res) => {
      // Handle 301, 302 redirects
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        let redirectUrl = res.headers.location;
        if (!redirectUrl.startsWith('http')) {
          redirectUrl = url.resolve(targetUrl, redirectUrl);
        }
        return resolve(fetchUrl(redirectUrl, maxRedirects - 1));
      }

      const chunks = [];
      res.on('data', chunk => {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      });
      res.on('end', () => {
        const data = Buffer.concat(chunks).toString('utf8');
        resolve({ statusCode: res.statusCode, body: data, headers: res.headers });
      });
    });

    req.on('error', reject);
    req.setTimeout(8000, () => {
      req.destroy();
      reject(new Error('Request timeout'));
    });
    req.end();
  });
}

// Helper: Strict Idol Group Keyword Matcher (Prevents false positives like FALMENCO for Falench.)
function getGroupKeywords(groupName) {
  const norm = (s) => (s || '').toLowerCase().replace(/[\s\.\*＊!！]/g, '');
  const clean = norm(groupName);

  if (clean.includes('falench') || clean.includes('ファレンチ')) {
    return [/\bFalench\.?\b/i, /ファレンチ/];
  }
  if (clean.includes('jyapon') || clean.includes('ジャポン')) {
    return [/SUPER\s*[\*☆]?\s*JYAPON/i, /スーパージャポン/i, /すーぱーじゃぽん/i];
  }
  if (clean.includes('てるてる')) {
    return [/アイテムはてるてるのみ/, /てるてるのみ/, /てるてる/];
  }
  if (clean.includes('ネコプラ')) {
    return [/ネコプラ/];
  }
  if (clean.includes('カタコト') || clean.includes('katacoto')) {
    return [/KATACOTO[\s\*＊]*BANK/i, /カタコトバンク/];
  }
  if (clean.includes('真骨頂') || clean.includes('しんこっちょう')) {
    return [/にっぽん[！!]\s*真骨頂/, /真骨頂/];
  }
  if (clean.includes('ネクスタリア') || clean.includes('nextaria')) {
    return [/ネクスタリア/, /\bnextaria\b/i];
  }
  if (clean.includes('アオノシグナル') || clean.includes('青のシグナル')) {
    return [/アオノシグナル/, /青のシグナル/];
  }
  if (clean.includes('アオハルブレイブ')) {
    return [/アオハルブレイブ/];
  }
  if (clean.includes('ゆるっと革命団')) {
    return [/ゆるっと革命団/];
  }
  if (clean.includes('びっくえんじぇる')) {
    return [/びっくえんじぇる/, /ビッグエンジェル/i];
  }

  // Fallback regex tolerant to full-width/half-width symbols (!/！, */＊/☆, ./・) and spacing
  let pattern = '';
  for (const ch of groupName.trim()) {
    if (ch === '!' || ch === '！') {
      pattern += '[!！]';
    } else if (ch === '*' || ch === '＊' || ch === '☆') {
      pattern += '[*＊☆]';
    } else if (ch === '.' || ch === '・') {
      pattern += '[.・]';
    } else if (/\s/.test(ch)) {
      pattern += '\\s*';
    } else {
      pattern += ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }
  }
  return [new RegExp(pattern, 'i')];
}

// Helper: Extract <meta> content regardless of attribute order (handles TIGET's content="..." name="...")
function getMetaContent(html, attrName, attrVal) {
  if (!html) return '';
  const tagRegex = /<meta\s+[^>]*>/gi;
  const attrRe = new RegExp(`\\b${attrName}\\s*=\\s*["']${attrVal}["']`, 'i');
  const contentRe = /\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)')/i;
  let m;
  while ((m = tagRegex.exec(html)) !== null) {
    const tag = m[0];
    if (attrRe.test(tag)) {
      const cm = tag.match(contentRe);
      if (cm) return (cm[1] !== undefined ? cm[1] : cm[2]) || '';
    }
  }
  return '';
}

// Helper: Normalize HH:MM time strings including full-width digits/colons (e.g. "9：15" -> "09:15")
function normalizeTimeHHMM(raw) {
  if (!raw || typeof raw !== 'string') return '';
  const ascii = raw
    .replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0))
    .replace(/：/g, ':')
    .trim();
  const m = ascii.match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return '';
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return '';
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

// Helper: Strip other/recommended events (e.g. LivePocket "同じ販売元のイベント", recommendations, footer)
function cleanMainHtml(html) {
  if (!html) return '';
  let clean = html;
  const cutMarkers = [
    /<section[^>]*class=["'][^"']*event-detail-other[^"']*["']/i,
    /class=["'][^"']*event-detail-other[^"']*["']/i,
    /<ul[^>]*class=["'][^"']*event-card-list--other[^"']*["']/i,
    /<h\d[^>]*>[^<]*同じ販売元のイベント/i,
    /<footer[\s\S]*$/i
  ];
  for (const marker of cutMarkers) {
    const m = clean.match(marker);
    if (m && m.index !== undefined) {
      clean = clean.substring(0, m.index);
    }
  }
  return clean;
}

function isIdolActuallyPerforming(htmlOrText, groupName) {
  if (!htmlOrText || !groupName) return false;
  const mainOnly = cleanMainHtml(htmlOrText);
  const regexes = getGroupKeywords(groupName);
  return regexes.some(r => r.test(mainOnly));
}

// Helper: Extract performers completely (handles large festivals without 400-char truncation)
function isPerformerNoise(text) {
  if (typeof text !== 'string') return true;
  const s = text.trim();
  if (s.length < 2 || s.length >= 45) return true;
  if (/\uFFFD/.test(s)) return true;
  if (/^\d+$/.test(s)) return true;
  if (/^\d{1,2}\s*\([月火水木金土日]\)/.test(s)) return true;
  if (/\d{1,2}:\d{2}\s*[〜~-]/.test(s)) return true;
  if (/^\d{4}\s*年/.test(s)) return true;
  if (/^\d{3,}\s+\S/.test(s)) return true;
  if (/会場名で検索|チケット|ファストパス|前方エリア|一般エリア|写メ券|チェキ|ドリンク|\b1D\b|^\d+\s*ドリン|限定Tシャツ|定点映像|購入後|販売期間|受付期間|開催日時|公演日時|注意事項|お問い合わせ|お問合せ|整理番号|OPEN\s+\d|START\s+\d|※|https?:\/\/|ください|いたします|ございます|ません|なりません|お控え|ご遠慮|ご了承|禁止|ご注意|変更にな|返金|キャンセル|お客様|管理いただ|入場時|再入場|飲酒|出待ち|入り待ち|貴重品|お荷物/i.test(s)) {
    return true;
  }
  return false;
}

function extractAllPerformers(html) {
  const list = new Set();
  const decodeEnt = decodeHtmlEntities;
  const trimTailMeta = (s) => s
    .replace(/(?:※順不同|会[\s　]*場[\s　]*[：:]|会場名で検索|主[\s　]*催[\s　]*[：:]|料[\s　]*金[\s　]*[：:]|チケット(?:情報)?[\s　]*[：:]|販売期間|受付期間|開催日時|公演日時|注意事項|お問い?合わせ|整理番号|【(?:チケット|料金|入場|注意|会場|時間|券種|販売)).*$/i, '');

  // 1. Check meta og:description / description (attribute-order independent, up to 6000 chars)
  const descCandidates = [
    getMetaContent(html, 'property', 'og:description'),
    getMetaContent(html, 'name', 'description')
  ].filter(Boolean);
  for (const rawDesc of descCandidates) {
    const descContent = decodeEnt(rawDesc);
    const pMatches = descContent.matchAll(/(?:出[\s　]*演(?:者)?|ARTIST[S]?|CAST)[\s　:：】]*([^"'<\n]{2,6000})/gi);
    for (const pm of pMatches) {
      let cleanText = trimTailMeta(pm[1]).replace(/【.*?】/g, ' ').replace(/\[.*?\]/g, ' ');
      cleanText.split(/[\/／,、・\t]/).forEach(s => {
        const c = s.replace(/["'<>]/g, '').trim();
        if (!isPerformerNoise(c)) list.add(c);
      });
    }
  }

  // 2. Check schema.org JSON-LD (LivePocket / TIGET standard)
  const jsonLdMatches = html.matchAll(/<script\s+type=["']application\/ld\+json["']>([\s\S]*?)<\/script>/gi);
  for (const m of jsonLdMatches) {
    try {
      const data = JSON.parse(m[1]);
      const nodes = Array.isArray(data) ? data : [data];
      for (const node of nodes) {
        if (!node || typeof node !== 'object') continue;
        const perf = node.performer;
        if (Array.isArray(perf)) {
          perf.forEach(p => {
            const name = (typeof p === 'string' ? p : (p?.name || '')).trim();
            if (!isPerformerNoise(name)) list.add(name);
          });
        } else {
          const perfStr = perf?.name || perf || '';
          if (typeof perfStr === 'string' && perfStr) {
            perfStr.split(/[\/／,、]/).forEach(s => {
              const c = s.replace(/["'<>]/g, '').trim();
              if (!isPerformerNoise(c)) list.add(c);
            });
          }
        }
        const desc = typeof node.description === 'string' ? node.description : '';
        const descPerfMatches = desc.matchAll(/(?:出[\s　]*演(?:者)?|ARTIST[S]?|CAST)[\s　]*[：:]\s*([^\n]{2,6000})/gi);
        for (const dm of descPerfMatches) {
          trimTailMeta(dm[1]).split(/[\/／,、・\t]/).forEach(s => {
            const c = s.replace(/["'<>【】\[\]]/g, '').trim();
            if (!isPerformerNoise(c)) list.add(c);
          });
        }
      }
    } catch (e) {}
  }

  // 3. Check meta keywords / keyword (attribute-order independent)
  const metaKw = getMetaContent(html, 'name', 'keywords') || getMetaContent(html, 'name', 'keyword');
  if (metaKw) {
    decodeEnt(metaKw).split(/[,、]/).forEach(s => {
      const c = s.replace(/["'<>]/g, '').trim();
      if (!isPerformerNoise(c) && !c.includes('ライブポケット')) list.add(c);
    });
  }

  // 4. Check 出演 section in main body (strip recommendations/footer first, up to 6000 chars)
  const mainBody = cleanMainHtml(html).replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '');
  const pMatches = mainBody.matchAll(/(?:出[\s　]*演(?:者)?|ARTIST[S]?|CAST)[\s　:：】]*([^\n]{3,6000})/gi);
  for (const pm of pMatches) {
    const rawSection = trimTailMeta(decodeEnt(pm[1]).replace(/<[^>]+>/g, ' ').replace(/["'].*$/, ''));
    rawSection.split(/[\/／,、・\t]/).forEach(s => {
      const c = s.replace(/["'<>【】\[\]]/g, '').trim();
      if (!isPerformerNoise(c)) list.add(c);
    });
  }

  return [...list];
}

// Helper: Expand an inclusive YYYY-MM-DD range (capped to maxDays so month-long crowdfunding/sales don't spam cards)
function expandIsoDateRange(startIso, endIso, maxDays = 7) {
  if (!startIso || !/^\d{4}-\d{2}-\d{2}$/.test(startIso)) return [];
  if (!endIso || !/^\d{4}-\d{2}-\d{2}$/.test(endIso) || endIso <= startIso) return [startIso];

  const [sy, sm, sd] = startIso.split('-').map(Number);
  const [ey, em, ed] = endIso.split('-').map(Number);
  const startMs = Date.UTC(sy, sm - 1, sd);
  const endMs = Date.UTC(ey, em - 1, ed);
  const diffDays = Math.round((endMs - startMs) / 86400000);
  if (diffDays <= 0 || diffDays + 1 > maxDays) return [startIso];

  const dates = [];
  for (let i = 0; i <= diffDays; i++) {
    dates.push(new Date(startMs + i * 86400000).toISOString().slice(0, 10));
  }
  return dates;
}

// Helper: Extract 1 or more YYYY-MM-DD dates from a single event-date segment (ranges like 〜/- or lists like ・/,)
function extractDatesFromDateSegment(segment, defaultYear = Number(getTodayJST().slice(0, 4)), maxDays = 7) {
  if (!segment || typeof segment !== 'string') return [];
  const norm = segment
    .replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0))
    .replace(/[〜～~–—ー]/g, '〜');

  const toIso = (y, m, d) => {
    const yy = Number(y);
    const mm = Number(m);
    const dd = Number(d);
    if (!yy || mm < 1 || mm > 12 || dd < 1 || dd > 31) return '';
    return `${yy}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
  };

  // 1. Explicit date range: e.g. 2026/12/20(土)〜2026/12/21(日), 2026/12/20〜12/21, 2026/12/20〜21, 12/20-21, 2026/12/31〜1/1
  const rangeRegex = /(?:(202\d)[年/.-])?(\d{1,2})[月/.-](\d{1,2})日?(?:\s*[\(（][^\)）]{1,4}[\)）])?\s*(?:〜|-)\s*(?:(202\d)[年/.-])?(?:(\d{1,2})[月/.-])?(\d{1,2})日?(?:\s*[\(（][^\)）]{1,4}[\)）])?/;
  const rm = norm.match(rangeRegex);
  if (rm) {
    const startYear = rm[1] ? Number(rm[1]) : defaultYear;
    const startMonth = Number(rm[2]);
    const startDay = Number(rm[3]);
    let endYear = rm[4] ? Number(rm[4]) : startYear;
    const endMonth = rm[5] ? Number(rm[5]) : startMonth;
    const endDay = Number(rm[6]);
    if (!rm[4] && endMonth < startMonth) endYear += 1;

    const startIso = toIso(startYear, startMonth, startDay);
    const endIso = toIso(endYear, endMonth, endDay);
    const expanded = expandIsoDateRange(startIso, endIso, maxDays);
    if (expanded.length > 0) return expanded;
  }

  // 2. Anchor date + listed additional dates separated by ・ / , / 、 / & / ＆ (e.g. 12/20(土)・21(日), 2026/12/20・12/21)
  const anchorRegex = /(?:(202\d)[年/.-])?(\d{1,2})[月/.-](\d{1,2})日?(?:\s*[\(（][^\)）]{1,4}[\)）])?/;
  const am = norm.match(anchorRegex);
  if (!am) return [];

  let curYear = am[1] ? Number(am[1]) : defaultYear;
  let curMonth = Number(am[2]);
  const firstIso = toIso(curYear, curMonth, am[3]);
  if (!firstIso) return [];

  const results = new Set([firstIso]);
  let rest = norm.slice(am.index + am[0].length);
  const nextItemRegex = /^\s*[・,、&＆\/／]\s*(?:(202\d)[年/.-])?(?:(\d{1,2})[月/.-])?(\d{1,2})日?(?:\s*[\(（][^\)）]{1,4}[\)）])?/;

  while (results.size < maxDays) {
    const nm = rest.match(nextItemRegex);
    if (!nm) break;
    let y = nm[1] ? Number(nm[1]) : curYear;
    const m = nm[2] ? Number(nm[2]) : curMonth;
    const d = Number(nm[3]);
    if (!nm[1] && m < curMonth) y += 1;
    const iso = toIso(y, m, d);
    if (!iso) break;
    curYear = y;
    curMonth = m;
    results.add(iso);
    rest = rest.slice(nm[0].length);
  }

  return [...results].sort();
}

// Helper: Extract Event metadata & dates from JSON-LD (with overnight <06:00 guard)
function extractJsonLdEventMeta(html) {
  const result = { name: '', locationName: '', dates: [] };
  const jsonLdMatches = html.matchAll(/<script\s+type=["']application\/ld\+json["']>([\s\S]*?)<\/script>/gi);
  for (const m of jsonLdMatches) {
    try {
      const parsed = JSON.parse(m[1]);
      const queue = Array.isArray(parsed) ? [...parsed] : [parsed];
      while (queue.length > 0) {
        const node = queue.shift();
        if (!node || typeof node !== 'object') continue;
        if (Array.isArray(node['@graph'])) queue.push(...node['@graph']);

        const types = Array.isArray(node['@type']) ? node['@type'] : [node['@type']];
        if (!types.includes('Event')) continue;

        if (!result.name && typeof node.name === 'string') result.name = node.name.trim();
        if (!result.locationName && node.location && typeof node.location.name === 'string') {
          result.locationName = node.location.name.trim();
        }
        if (result.dates.length === 0 && typeof node.startDate === 'string') {
          const sm = node.startDate.match(/(\d{4}-\d{2}-\d{2})/);
          if (sm) {
            const startIso = sm[1];
            if (typeof node.endDate !== 'string') {
              result.dates = [startIso];
            } else {
              const em = node.endDate.match(/(\d{4}-\d{2}-\d{2})(?:T(\d{2}):(\d{2}))?/);
              if (!em) {
                result.dates = [startIso];
              } else {
                const endIso = em[1];
                let overnight = false;
                if (em[2] !== undefined) {
                  const [sy, sMo, sd] = startIso.split('-').map(Number);
                  const [ey, eMo, ed] = endIso.split('-').map(Number);
                  const diffDays = Math.round((Date.UTC(ey, eMo - 1, ed) - Date.UTC(sy, sMo - 1, sd)) / 86400000);
                  if (diffDays === 1 && Number(em[2]) < 6) overnight = true;
                }
                result.dates = overnight ? [startIso] : expandIsoDateRange(startIso, endIso, 7);
              }
            }
          }
        }
        if (result.name || result.dates.length > 0) return result;
      }
    } catch (e) {}
  }
  return result;
}

function extractJsonLdEventDates(html) {
  return extractJsonLdEventMeta(html).dates;
}

// Helper: Extract ticket sales deadline (前売締切) as 'YYYY-MM-DDTHH:MM' in JST
function formatJstIsoDateTimeFromDate(dt) {
  if (!(dt instanceof Date) || Number.isNaN(dt.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tokyo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).formatToParts(dt);
  const map = {};
  parts.forEach(p => { map[p.type] = p.value; });
  const hh = map.hour === '24' ? '00' : map.hour;
  return `${map.year}-${map.month}-${map.day}T${hh}:${map.minute}`;
}

function buildValidatedDeadline(yearStr, monthStr, dayStr, timeStr, eventDate) {
  const month = Number(monthStr);
  const day = Number(dayStr);
  const [hStr, mStr] = (timeStr || '').split(':');
  const hour = Number(hStr);
  const minute = Number(mStr);
  if (month < 1 || month > 12 || day < 1 || day > 31 || hour < 0 || hour > 23 || minute < 0 || minute > 59) {
    return '';
  }
  const evIso = normalizeDateIso(eventDate || '');
  let year = yearStr ? Number(yearStr) : (evIso ? Number(evIso.slice(0, 4)) : new Date().getFullYear());
  if (!yearStr && evIso) {
    const evMonth = Number(evIso.slice(5, 7));
    if (month > evMonth + 2) year -= 1; // e.g., Dec sales for Jan event
  }
  const dIso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  if (evIso) {
    const diffDays = (Date.parse(`${dIso}T00:00:00Z`) - Date.parse(`${evIso}T00:00:00Z`)) / 86400000;
    if (diffDays > 1) return ''; // reject deadline far after event date
  }
  return `${dIso}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

function extractTicketDeadline(html, eventDate = '') {
  if (!html || typeof html !== 'string') return '';

  // 1. Check JSON-LD Event.offers.validThrough
  const jsonLdMatches = html.matchAll(/<script\s+type=["']application\/ld\+json["']>([\s\S]*?)<\/script>/gi);
  for (const m of jsonLdMatches) {
    try {
      const data = JSON.parse(m[1]);
      const nodes = Array.isArray(data) ? data : [data];
      for (const node of nodes) {
        if (!node || typeof node !== 'object') continue;
        const offers = node.offers;
        const offerList = Array.isArray(offers) ? offers : (offers ? [offers] : []);
        for (const offer of offerList) {
          const validThrough = offer && offer.validThrough;
          if (typeof validThrough === 'string' && validThrough.trim()) {
            const dt = new Date(validThrough.trim());
            const formatted = formatJstIsoDateTimeFromDate(dt);
            if (formatted) {
              const evIso = normalizeDateIso(eventDate || '');
              const dIso = formatted.slice(0, 10);
              if (!evIso || (Date.parse(`${dIso}T00:00:00Z`) - Date.parse(`${evIso}T00:00:00Z`)) / 86400000 <= 1) {
                return formatted;
              }
            }
          }
        }
      }
    } catch (e) {}
  }

  const plainText = cleanMainHtml(html)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, '\n')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&');

  // 2. Explicit deadline lines
  const explicitMatch = plainText.match(/(?:前売(?:販売)?締切|販売終了|受付終了|申込締切)[：:\s]*(?:(202\d)[年/.-])?(\d{1,2})[月/.-](\d{1,2})(?:日)?(?:\s*[（(][月火水木金土日][）)])?\s*(\d{1,2}:\d{2})/);
  if (explicitMatch) {
    const res = buildValidatedDeadline(explicitMatch[1], explicitMatch[2], explicitMatch[3], explicitMatch[4], eventDate);
    if (res) return res;
  }

  // 3. Sales / application period ranges ("販売期間 12/01 20:00 〜 12/26 23:59")
  const rangeMatch = plainText.match(/(?:販売期間|受付期間|前売(?:販売)?(?:期間|締切)|チケット販売|一般販売)[^。\n]{0,90}?[〜~～-]\s*(?:(202\d)[年/.-])?(\d{1,2})[月/.-](\d{1,2})(?:日)?(?:\s*[（(][月火水木金土日][）)])?\s*(\d{1,2}:\d{2})/);
  if (rangeMatch) {
    const res = buildValidatedDeadline(rangeMatch[1], rangeMatch[2], rangeMatch[3], rangeMatch[4], eventDate);
    if (res) return res;
  }

  return '';
}

// Helper: Expand a parsed event into per-day copies when it spans multiple dates
function buildDailyEventCopies(baseEvent, dates) {
  const uniqueDates = [...new Set((Array.isArray(dates) && dates.length > 0 ? dates : [baseEvent.date]).filter(Boolean))].sort();
  if (uniqueDates.length <= 1) {
    return [{
      ...baseEvent,
      date: uniqueDates[0] || baseEvent.date,
      dates: uniqueDates
    }];
  }

  const hasExplicitDayTitle = /day\s*\d|日目/i.test(baseEvent.title || '');
  return uniqueDates.map((isoDate, idx) => ({
    ...baseEvent,
    id: idx === 0 ? baseEvent.id : `${baseEvent.id}-${isoDate}`,
    title: hasExplicitDayTitle ? baseEvent.title : `${baseEvent.title} (Day${idx + 1})`,
    date: isoDate,
    dates: uniqueDates
  }));
}

// Helper: HTML parser for Ticket sites (TIGET / TicketDive / LivePocket / General)
function parseTicketHtml(html, ticketUrl) {
  let title = '';
  let date = '';
  let venue = '';
  let openTime = '';
  let startTime = '';

  const ldMeta = extractJsonLdEventMeta(html);

  // Title extraction: prefer JSON-LD Event.name, avoid generic headers like "販売情報" or TIGET logo h1
  if (ldMeta.name) {
    title = ldMeta.name;
  }
  if (!title) {
    const h1Match = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
    if (h1Match) {
      const candidate = h1Match[1].replace(/<[^>]+>/g, '').trim();
      if (candidate.length > 2 && !/販売情報|チケット情報|TIGET|チゲット|LivePocket|TicketDive/i.test(candidate)) {
        title = candidate;
      }
    }
  }
  if (!title) {
    const rawMetaTitle =
      getMetaContent(html, 'property', 'og:title') ||
      getMetaContent(html, 'name', 'twitter:title') ||
      ((html.match(/<title>([^<]+)<\/title>/i) || [])[1] || '');
    if (rawMetaTitle) {
      title = rawMetaTitle
        .replace(/\s*[|｜]\s*(TicketDive|TIGET|LivePocket|PayLove|チケット).*$/i, '')
        .replace(/\s*[|｜].*$/, '')
        .replace(/のチケット購入・予約は\s*TIGET\s*から.*$/i, '')
        .replace(/のチケット情報.*$/, '')
        .trim();
    }
  }

  // Multi-day & single-day event date extraction (explicit event date fields only — ignores sales periods!)
  const jsonLdDates = ldMeta.dates;
  let ogDescDates = [];
  let lineDates = [];

  // Check og:description / description (attribute-order independent)
  const rawOgDesc = getMetaContent(html, 'property', 'og:description') || getMetaContent(html, 'name', 'description');
  if (rawOgDesc) {
    const desc = decodeHtmlEntities(rawOgDesc);
    const tdDateSection = desc.match(/(?:【日付】|【日程】|【開催日】|日付[：:]|日程[：:]|開催日[：:])\s*([^【\n\r<]{4,60})/);
    if (tdDateSection) {
      ogDescDates = extractDatesFromDateSegment(tdDateSection[1]);
    }
    if (ogDescDates.length === 0) {
      const lpDateSection = desc.match(/\|([^|：:\n\r]{4,60})：/);
      if (lpDateSection) {
        ogDescDates = extractDatesFromDateSegment(lpDateSection[1]);
      }
    }
    const dMatch = desc.match(/(202[4-9])[年/.-](\d{1,2})[月/.-](\d{1,2})/);
    if (dMatch) {
      date = `${dMatch[1]}-${String(dMatch[2]).padStart(2, '0')}-${String(dMatch[3]).padStart(2, '0')}`;
      if (ogDescDates.length === 0) ogDescDates = [date];
    }
    const vMatch = desc.match(/(?:【場所】|【会場】|場所[：:]|会場[：:])\s*([^【\n\r<]{2,50})/);
    if (vMatch) {
      venue = vMatch[1].replace(/（.*$/, '').replace(/\(.*$/, '').replace(/\s*(?:時間|時　間|出演|出　演|公演名).*$/, '').trim();
    }
  }

  if (!venue && ldMeta.locationName) {
    venue = ldMeta.locationName;
  }

  const cleanHtml = cleanMainHtml(html).replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '');

  // Explicit 日程/開催日 lines in HTML body (ignoring sales/lottery/application periods)
  const dateLineMatches = cleanHtml.replace(/<[^>]+>/g, '\n').split('\n');
  for (const rawLine of dateLineMatches) {
    const line = rawLine.trim();
    if (!line || line.length > 100) continue;
    if (/販売|受付|抽選|申込|先行|一般発売|締切|入金|クラウドファンディング|カンパ/.test(line)) continue;
    const labelMatch = line.match(/(?:^|【)(?:日程|開催日|開催日時|公演日|DATE)[】\s:：]*([^\n\r]{4,60})/i);
    if (labelMatch) {
      const found = extractDatesFromDateSegment(labelMatch[1]);
      if (found.length > lineDates.length) {
        lineDates = found;
        if (lineDates.length > 1) break;
      }
    }
  }

  // Date extraction fallback: YYYY-MM-DD or YYYY年MM月DD日
  if (!date) {
    const dateMatch = html.match(/(202[4-9])[年/.-](\d{1,2})[月/.-](\d{1,2})/);
    if (dateMatch) {
      date = `${dateMatch[1]}-${String(dateMatch[2]).padStart(2, '0')}-${String(dateMatch[3]).padStart(2, '0')}`;
    }
  }

  // Prefer multi-day match: JSON-LD > og:description > explicit date line > single date
  let dates = [];
  if (jsonLdDates.length > 1) dates = jsonLdDates;
  else if (ogDescDates.length > 1) dates = ogDescDates;
  else if (lineDates.length > 1) dates = lineDates;
  else if (jsonLdDates.length > 0) dates = jsonLdDates;
  else if (ogDescDates.length > 0) dates = ogDescDates;
  else if (lineDates.length > 0) dates = lineDates;
  else dates = [date || getTodayJST()];

  date = dates[0] || date || getTodayJST();

  // Venue extraction fallback (safe from <script>)
  if (!venue) {
    const venueMatch = cleanHtml.match(/(?:会[\s　]*場|場[\s　]*所|VENUE)[\s　:：】]*([^\n\r<]{2,40})/i);
    if (venueMatch) {
      venue = venueMatch[1].replace(/（.*$/, '').replace(/\(.*$/, '').replace(/【.*$/, '').replace(/\[.*$/, '').trim();
    }
  }

  // Open / Start times (handles half/full-width colons & digits, zero-pads HH:MM)
  const timeSearchTarget = `${rawOgDesc || ''}\n${cleanHtml}`;
  const openMatch = timeSearchTarget.match(/(?:OPEN|開場)[\s　:：]*([0-9０-９]{1,2}[：:][0-9０-９]{2})/i);
  const startMatch = timeSearchTarget.match(/(?:START|開演)[\s　:：]*([0-9０-９]{1,2}[：:][0-9０-９]{2})/i);
  if (openMatch) openTime = normalizeTimeHHMM(openMatch[1]);
  if (startMatch) startTime = normalizeTimeHHMM(startMatch[1]);

  // Robust performers extraction
  const performers = extractAllPerformers(html);
  const ticketDeadline = extractTicketDeadline(html, date);
  const cleanTitle = decodeHtmlEntities(title || '').trim();
  const cleanVenue = decodeHtmlEntities(venue || '').trim();

  return {
    title: cleanTitle || 'チケットサイト連携ライブ',
    date,
    dates,
    venue: cleanVenue || '都内ライブハウス',
    openTime: openTime || '',
    startTime: startTime || '',
    ticketDeadline: ticketDeadline || '',
    performers,
    url: ticketUrl
  };
}

// Helper: Search TIGET by idol group name (supports new c-event-card layout, 100% real events)
async function searchTiget(keyword) {
  if (!keyword || !keyword.trim()) return [];
  const cleanKeyword = keyword.trim();
  const params = new URLSearchParams();
  params.set('q[words]', cleanKeyword);
  params.set('sort', 'play_date');
  const targetUrl = `https://tiget.net/events?${params.toString()}`;

  try {
    const fetchRes = await fetchUrl(targetUrl);
    const html = fetchRes.body || '';

    // Focus on #event-list section when present (new TIGET layout), otherwise scan full HTML
    const listIdx = html.indexOf('id="event-list"');
    const searchSection = listIdx !== -1 ? html.slice(listIdx) : html;
    const seenIds = new Set();
    const candidates = [];

    for (const m of searchSection.matchAll(/href="(\/events\/(\d+))"/g)) {
      const eventId = m[2];
      if (seenIds.has(eventId)) continue;
      seenIds.add(eventId);
      candidates.push({ eventId, eventUrl: `https://tiget.net/events/${eventId}` });
      if (candidates.length >= 12) break;
    }

    const pages = await Promise.all(
      candidates.map(c =>
        fetchUrl(c.eventUrl)
          .then(res => ({ ...c, html: res.body || '' }))
          .catch(() => ({ ...c, html: '' }))
      )
    );

    const events = [];
    for (const p of pages) {
      if (!p.html) continue;

      // Strict check: verify keyword actually performs in the main event body (no footer/false positives)
      if (!isIdolActuallyPerforming(p.html, cleanKeyword)) {
        continue;
      }

      const parsed = parseTicketHtml(p.html, p.eventUrl);
      const guaranteedPerformers = [...new Set([...(parsed.performers || []), cleanKeyword])];

      events.push(...buildDailyEventCopies({
        id: `tiget-${p.eventId}`,
        ticketId: p.eventId,
        site: 'TIGET',
        title: parsed.title,
        date: parsed.date,
        venue: parsed.venue,
        url: p.eventUrl,
        matchedGroup: cleanKeyword,
        performers: guaranteedPerformers,
        openTime: parsed.openTime,
        startTime: parsed.startTime
      }, parsed.dates));
    }

    return events;
  } catch (err) {
    console.error(`TIGET search error for ${keyword}:`, err.message);
    return [];
  }
}

// Helper 2: Search TicketDive by idol group name (100% real events)
async function searchTicketDive(keyword) {
  if (!keyword || !keyword.trim()) return [];
  const targetUrl = `https://ticketdive.com/search?q=${encodeURIComponent(keyword.trim())}`;

  try {
    const fetchRes = await fetchUrl(targetUrl);
    const html = fetchRes.body || '';
    const cards = [...html.matchAll(/<a[^>]*href="(\/event\/[^"]+)"[^>]*>/g)];
    const seenUrls = new Set();
    const candidates = [];

    for (const card of cards) {
      const eventHref = card[1];
      const eventUrl = `https://ticketdive.com${eventHref}`;
      if (seenUrls.has(eventUrl)) continue;
      seenUrls.add(eventUrl);
      candidates.push({ eventHref, eventUrl });
      if (candidates.length >= 8) break;
    }

    // Fetch individual event pages in parallel to verify performers & get exact details
    const pages = await Promise.all(
      candidates.map(c =>
        fetchUrl(c.eventUrl)
          .then(res => ({ ...c, html: res.body || '' }))
          .catch(() => ({ ...c, html: '' }))
      )
    );

    const events = [];
    for (const p of pages) {
      if (!p.html) continue;

      // Strict validation: Verify idol group is actually performing
      if (!isIdolActuallyPerforming(p.html, keyword)) continue;

      const parsed = parseTicketHtml(p.html, p.eventUrl);
      events.push(...buildDailyEventCopies({
        id: `td-${p.eventHref.replace('/event/', '')}`,
        site: 'TicketDive',
        title: parsed.title,
        date: parsed.date,
        venue: parsed.venue,
        url: p.eventUrl,
        matchedGroup: keyword.trim(),
        performers: [...new Set([...(parsed.performers || []), keyword.trim()])],
        openTime: parsed.openTime,
        startTime: parsed.startTime
      }, parsed.dates));
    }

    return events;
  } catch (err) {
    console.error(`TicketDive search error for ${keyword}:`, err.message);
    return [];
  }
}

// Major LivePocket venues & organizers (Promoter pages like 株式会社SCOT / FreeK: i39be)
const MAJOR_LP_VENUES = ['RING', 'O-EAST', 'O-WEST', 'WOMB', 'clubasia', 'ReNY', 'SELENE', 'VAMPKIN', 'Veats', 'DIVE'];
const KNOWN_LP_ORGANIZERS = ['https://livepocket.jp/p/i39be']; // 株式会社SCOT (FreeK-Laboratory: ネコプラ, てるてる, ジャポン, ファレンチ等)

let venueEventsCache = null;
let lastCacheTime = 0;

// Fetch and cache LivePocket events from organizer pages (i39be等) & major venues
async function getLivePocketVenueEvents() {
  const now = Date.now();
  if (venueEventsCache && (now - lastCacheTime < 5 * 60 * 1000)) {
    return venueEventsCache;
  }

  try {
    const eventUrls = new Set();

    // 1. Fetch Organizer Pages directly (SCOT / FreeK etc.)
    const organizerPromises = KNOWN_LP_ORGANIZERS.map(orgUrl =>
      fetchUrl(orgUrl).catch(() => ({ body: '' }))
    );
    const orgResults = await Promise.all(organizerPromises);
    for (const res of orgResults) {
      const orgMatches = [...(res.body || '').matchAll(/href="(\/e\/[^"]+)"/g)].map(m => `https://livepocket.jp${m[1]}`);
      orgMatches.forEach(u => eventUrls.add(u));
    }

    // 2. Fetch Major Venues
    const searchPromises = MAJOR_LP_VENUES.map(v => 
      fetchUrl(`https://livepocket.jp/event/search?word=${encodeURIComponent(v)}`)
        .catch(() => ({ body: '' }))
    );
    const searchResults = await Promise.all(searchPromises);

    for (const res of searchResults) {
      const matches = [...(res.body || '').matchAll(/href="(\/e\/[^"]+)"/g)].map(m => `https://livepocket.jp${m[1]}`);
      matches.slice(0, 4).forEach(u => eventUrls.add(u));
    }

    // 3. Fetch event detail pages in parallel
    const urls = [...eventUrls];
    const pagePromises = urls.map(u => 
      fetchUrl(u)
        .then(res => ({ url: u, html: res.body || '' }))
        .catch(() => ({ url: u, html: '' }))
    );
    const pages = await Promise.all(pagePromises);
    venueEventsCache = pages;
    lastCacheTime = now;
    return pages;
  } catch (err) {
    console.error('getLivePocketVenueEvents error:', err.message);
    return venueEventsCache || [];
  }
}

// Helper 3: Search LivePocket (NEW Official 2026 site: livepocket.jp with deep description & organizer scanner)
async function searchLivePocket(keyword) {
  if (!keyword || !keyword.trim()) return [];
  const cleanKeyword = keyword.trim();
  const events = [];
  const seenUrls = new Set();

  // 1. Official LivePocket Keyword Search
  const searchKeywords = [cleanKeyword];
  if (cleanKeyword.toLowerCase().includes('jyapon') || cleanKeyword.includes('ジャポン')) {
    searchKeywords.push('SUPER☆JYAPON');
    searchKeywords.push('スーパージャポン');
  }

  try {
    const candidateUrls = [];
    for (const kw of searchKeywords) {
      const targetUrl = `https://livepocket.jp/event/search?word=${encodeURIComponent(kw)}`;
      const fetchRes = await fetchUrl(targetUrl).catch(() => ({ body: '' }));
      const html = fetchRes.body || '';
      const items = html.split('<li class="event-card-list__item">');

      for (let i = 1; i < items.length; i++) {
        const item = items[i].split('</li>')[0];
        const linkMatch = item.match(/href="(\/e\/[^"]+)"/);
        if (!linkMatch) continue;
        const eventUrl = `https://livepocket.jp${linkMatch[1]}`;
        if (seenUrls.has(eventUrl)) continue;
        seenUrls.add(eventUrl);
        candidateUrls.push(eventUrl);
        if (candidateUrls.length >= 10) break;
      }
      if (candidateUrls.length >= 10) break;
    }

    // Verify each candidate with strict secondary check
    const verifyPromises = candidateUrls.map(u => 
      fetchUrl(u)
        .then(res => ({ url: u, html: res.body || '' }))
        .catch(() => ({ url: u, html: '' }))
    );
    const verifiedPages = await Promise.all(verifyPromises);

    for (const page of verifiedPages) {
      if (!page.html) continue;

      // STRICT CHECK: Does this event ACTUALLY feature cleanKeyword?
      if (!isIdolActuallyPerforming(page.html, cleanKeyword)) {
        // Discard false positives like FALMENCO for Falench. or SUPER FANTASY for SUPER JYAPON
        continue;
      }

      const parsed = parseTicketHtml(page.html, page.url);
      const eventId = page.url.split('/e/')[1] || `lp-${Date.now()}`;

      events.push(...buildDailyEventCopies({
        id: `lp-${eventId}`,
        site: 'LivePocket',
        title: parsed.title,
        date: parsed.date,
        venue: parsed.venue,
        url: page.url,
        matchedGroup: cleanKeyword,
        performers: [...new Set([...(parsed.performers || []), cleanKeyword])],
        openTime: parsed.openTime,
        startTime: parsed.startTime
      }, parsed.dates));

      if (events.length >= 12) break;
    }
  } catch (err) {
    console.error(`LivePocket keyword search error for ${cleanKeyword}:`, err.message);
  }

  // 2. Organizer & Venue Deep Scanner: Check SCOT (i39be) & venue event bodies with strict check
  try {
    const venuePages = await getLivePocketVenueEvents();
    for (const page of venuePages) {
      if (!page.html || seenUrls.has(page.url)) continue;

      // STRICT CHECK: Verify keyword is truly in the page
      if (isIdolActuallyPerforming(page.html, cleanKeyword)) {
        seenUrls.add(page.url);

        const parsed = parseTicketHtml(page.html, page.url);
        const eventId = page.url.split('/e/')[1] || `lp-${Date.now()}`;

        events.push(...buildDailyEventCopies({
          id: `lp-${eventId}`,
          site: 'LivePocket',
          title: parsed.title,
          date: parsed.date,
          venue: parsed.venue,
          url: page.url,
          matchedGroup: cleanKeyword,
          performers: [...new Set([...(parsed.performers || []), cleanKeyword])],
          openTime: parsed.openTime,
          startTime: parsed.startTime
        }, parsed.dates));
      }
    }
  } catch (err) {
    console.error(`LivePocket deep venue/organizer scan error for ${cleanKeyword}:`, err.message);
  }

  return events;
}

// Helper 4: Search PayLove (Official API: https://paylove.org/api/events)
async function searchPayLove(keyword) {
  if (!keyword || !keyword.trim()) return [];
  const cleanKeyword = keyword.trim().toLowerCase();

  try {
    const fetchRes = await fetchUrl('https://paylove.org/api/events');
    const json = JSON.parse(fetchRes.body || '{}');
    if (!json.success || !Array.isArray(json.data)) return [];

    const matched = [];
    const today = getTodayJST();

    for (const item of json.data) {
      const title = decodeHtmlEntities(item.title || item.name || '').trim();
      const rawPerformers = decodeHtmlEntities(item.performers || '');
      const textToSearch = `${title} ${rawPerformers}`.toLowerCase();

      if (textToSearch.includes(cleanKeyword)) {
        let rawDate = item.event_datetime || item.start_date || (item.published_rewards?.[0]?.ticket_start_time) || '';
        let isoDate = '';
        if (rawDate) {
          const d = new Date(rawDate);
          if (!isNaN(d.getTime())) {
            isoDate = d.toISOString().slice(0, 10);
          }
        }

        let startTime = '';
        if (item.published_rewards?.[0]?.ticket_start_time) {
          const d = new Date(item.published_rewards[0].ticket_start_time);
          if (!isNaN(d.getTime())) {
            startTime = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
          }
        }

        const eventUrl = `https://paylove.org/events/${item.event_hash}`;
        const performers = [...new Set([...(rawPerformers ? rawPerformers.split(',').map(s => s.trim()).filter(Boolean) : []), keyword.trim()])];

        let payLoveDates = [isoDate || today];
        if (isoDate && item.end_date) {
          const ed = new Date(item.end_date);
          if (!isNaN(ed.getTime())) {
            const endIso = ed.toISOString().slice(0, 10);
            const [sy, sm, sd] = isoDate.split('-').map(Number);
            const [ey, em, eday] = endIso.split('-').map(Number);
            const diffDays = Math.round((Date.UTC(ey, em - 1, eday) - Date.UTC(sy, sm - 1, sd)) / 86400000);
            if (!(diffDays === 1 && ed.getUTCHours() < 6)) {
              payLoveDates = expandIsoDateRange(isoDate, endIso, 7);
            }
          }
        }

        matched.push(...buildDailyEventCopies({
          id: `paylove-${item.id}`,
          site: 'PayLove',
          title: title,
          date: isoDate || today,
          venue: decodeHtmlEntities(item.venue || 'ライブ会場').trim(),
          url: eventUrl,
          matchedGroup: keyword.trim(),
          performers: performers,
          openTime: '',
          startTime: startTime
        }, payLoveDates));
      }
    }
    return matched;
  } catch (err) {
    console.error(`PayLove search error for ${cleanKeyword}:`, err.message);
    return [];
  }
}

// Combined Search across TIGET + TicketDive + LivePocket + PayLove (Filtered for Today & Upcoming Only)
async function searchAllTicketSites(keyword) {
  const [tigetEvents, ticketDiveEvents, livePocketEvents, payLoveEvents] = await Promise.all([
    searchTiget(keyword).catch(() => []),
    searchTicketDive(keyword).catch(() => []),
    searchLivePocket(keyword).catch(() => []),
    searchPayLove(keyword).catch(() => [])
  ]);

  const combined = [...tigetEvents, ...ticketDiveEvents, ...livePocketEvents, ...payLoveEvents];

  // 動的な日付判定(JST基準): 前日以前の過ぎたイベントは完全除外し、本日以降のみ抽出
  const todayStr = getTodayJST();

  const upcomingEvents = combined.filter(e => {
    if (!e.date) return false;
    const dMatch = e.date.match(/(\d{4})[年\/-](\d{1,2})[月\/-](\d{1,2})/);
    if (dMatch) {
      e.date = `${dMatch[1]}-${String(dMatch[2]).padStart(2, '0')}-${String(dMatch[3]).padStart(2, '0')}`;
    }
    return e.date >= todayStr;
  });

  // 開催日が近い順（昇順：本日 ➔ 明日 ➔ 来週 ➔ 来月）で確実にソート
  upcomingEvents.sort((a, b) => a.date.localeCompare(b.date));

  return upcomingEvents;
}

// Ticket Site Real Verification & Search Engine (TIGET, TicketDive, LivePocket, PayLove) - Fast Parallel Crawler
async function crawlGroupNotices(groups) {
  const discoveredEvents = [];
  const logs = [];

  logs.push(`[${new Date().toLocaleTimeString()}] 登録推し ${groups.length} 組の4大チケットサイト（TIGET・TicketDive・LivePocket・PayLove）高速並列巡回を開始...`);

  if (!groups || groups.length === 0) {
    logs.push(`❌ 推しグループが登録されていません。「推し設定」タブでグループを登録してください。`);
    return { events: [], logs };
  }

  // Pre-warm LivePocket organizer/venue pages once for all groups to save time
  try {
    await getLivePocketVenueEvents();
  } catch (e) {}

  // Parallel search across all groups (fast, prevents Render 504 timeout)
  const groupResults = await Promise.all(groups.map(async grp => {
    const groupName = grp.name;
    try {
      const events = await searchAllTicketSites(groupName);
      return { groupName, events, success: true };
    } catch (err) {
      return { groupName, events: [], error: err.message };
    }
  }));

  const seenUrls = new Set();
  for (const res of groupResults) {
    if (res.events && res.events.length > 0) {
      const sitesCount = {};
      res.events.forEach(e => { sitesCount[e.site] = (sitesCount[e.site] || 0) + 1; });
      const breakdown = Object.entries(sitesCount).map(([k, v]) => `${k}:${v}件`).join(', ');

      logs.push(`🔍 「${res.groupName}」: 計 ${res.events.length} 件検出！ (${breakdown})`);
      for (const ev of res.events) {
        const dedupKey = `${ev.url || ev.id}__${ev.date}`;
        if (!seenUrls.has(dedupKey)) {
          seenUrls.add(dedupKey);
          discoveredEvents.push(ev);
        }
      }
    } else {
      logs.push(`ℹ️ 「${res.groupName}」: 直近のチケット販売予定なし`);
    }
  }

  logs.push(`===============================================`);
  logs.push(`✅ 巡回完了: 4大チケットサイトから合計 ${discoveredEvents.length} 件の実在イベントを検出しました！`);

  return { events: discoveredEvents, logs };
}

// ==========================================
// Server-Side State Merge & Optimistic Concurrency Helpers
// ==========================================
function normalizeDateIso(dateStr) {
  if (!dateStr || typeof dateStr !== 'string') return '';
  const m = dateStr.match(/(\d{4})[年\/-](\d{1,2})[月\/-](\d{1,2})/);
  if (!m) return '';
  return `${m[1]}-${String(m[2]).padStart(2, '0')}-${String(m[3]).padStart(2, '0')}`;
}

function hasNonEmptyTime(val) {
  return typeof val === 'string' && val.trim() !== '';
}

function parseJstTimestamp(str) {
  if (!str || typeof str !== 'string') return NaN;
  const m = str.trim().match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (!m) return NaN;
  const iso = `${m[1]}-${String(m[2]).padStart(2, '0')}-${String(m[3]).padStart(2, '0')}T${String(m[4]).padStart(2, '0')}:${m[5]}:${m[6] || '00'}+09:00`;
  return Date.parse(iso);
}

function getStateTimestampMs(state) {
  if (!state || typeof state !== 'object') return NaN;
  if (state.syncedAtIso) {
    const ms = Date.parse(state.syncedAtIso);
    if (!Number.isNaN(ms)) return ms;
  }
  if (state.syncedAt) {
    const ms = parseJstTimestamp(state.syncedAt);
    if (!Number.isNaN(ms)) return ms;
  }
  return NaN;
}

function cleanPerformersArray(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  const seen = new Set();
  for (const item of list) {
    if (typeof item !== 'string') continue;
    const trimmed = decodeHtmlEntities(item).trim();
    if (isPerformerNoise(trimmed)) continue;
    if (!seen.has(trimmed)) {
      seen.add(trimmed);
      out.push(trimmed);
    }
  }
  return out;
}

function mergeServerSchedules(existingSchedules, incomingSchedules) {
  const timeFields = ['liveStart', 'liveEnd', 'tokutenStart', 'tokutenEnd'];
  const exArr = Array.isArray(existingSchedules) ? existingSchedules : [];
  const incArr = Array.isArray(incomingSchedules) ? incomingSchedules : [];

  const exOccCount = new Map();
  const exMap = new Map();
  const exOrderedKeys = [];
  exArr.forEach(slot => {
    if (!slot || !slot.groupId) return;
    const occ = exOccCount.get(slot.groupId) || 0;
    exOccCount.set(slot.groupId, occ + 1);
    const key = `${slot.groupId}__${occ}`;
    exMap.set(key, slot);
    exOrderedKeys.push(key);
  });

  const matchedExKeys = new Set();
  const incOccCount = new Map();
  const merged = incArr.map(incSlot => {
    if (!incSlot || !incSlot.groupId) return incSlot;
    const occ = incOccCount.get(incSlot.groupId) || 0;
    incOccCount.set(incSlot.groupId, occ + 1);
    const key = `${incSlot.groupId}__${occ}`;

    const exSlot = exMap.get(key);
    if (!exSlot) {
      return { ...incSlot };
    }

    matchedExKeys.add(key);
    const combined = { ...exSlot, ...incSlot };
    timeFields.forEach(f => {
      combined[f] = hasNonEmptyTime(incSlot[f])
        ? incSlot[f].trim()
        : (hasNonEmptyTime(exSlot[f]) ? exSlot[f].trim() : '');
    });
    const mergedStage = hasNonEmptyTime(incSlot.stage)
      ? incSlot.stage.trim()
      : (hasNonEmptyTime(exSlot.stage) ? exSlot.stage.trim() : '');
    if (mergedStage) {
      combined.stage = mergedStage;
    } else {
      delete combined.stage;
    }
    return combined;
  });

  // Preserve any existing slots missing from incoming payload
  exOrderedKeys.forEach(key => {
    if (!matchedExKeys.has(key)) {
      merged.push({ ...exMap.get(key) });
    }
  });

  return merged;
}

function mergeServerEvents(existingEvents, incomingEvents, options = {}) {
  const exArr = Array.isArray(existingEvents) ? existingEvents : [];
  const incArr = Array.isArray(incomingEvents) ? incomingEvents : [];
  const deletedIds = new Set(Array.isArray(options.deletedEventIds) ? options.deletedEventIds : []);
  const clearTicketDeadlineIds = new Set(Array.isArray(options.clearTicketDeadlineEventIds) ? options.clearTicketDeadlineEventIds : []);
  const clearTaiteConfirmedIds = new Set(Array.isArray(options.clearTaiteConfirmedEventIds) ? options.clearTaiteConfirmedEventIds : []);
  const allowDestructiveReplace = options.allowDestructiveReplace === true;
  const allowExpiredPurge = options.allowExpiredPurge !== false;
  const todayJST = options.todayJST || getTodayJST();

  const pickLaterIsoDate = (a, b) => {
    const isoA = normalizeDateIso(a);
    const isoB = normalizeDateIso(b);
    if (isoA && isoB) return isoB >= isoA ? isoB : isoA;
    return isoB || isoA || '';
  };

  if (allowDestructiveReplace) {
    return incArr.map(ev => {
      if (!ev || typeof ev !== 'object') return ev;
      if (Array.isArray(ev.performers)) {
        return { ...ev, performers: cleanPerformersArray(ev.performers) };
      }
      return { ...ev };
    });
  }

  const exById = new Map();
  const exByUrlDate = new Map();
  exArr.forEach((ev, idx) => {
    if (!ev || typeof ev !== 'object') return;
    if (ev.id) exById.set(ev.id, idx);
    if (ev.url) {
      const iso = normalizeDateIso(ev.date);
      if (iso) exByUrlDate.set(`${ev.url}__${iso}`, idx);
    }
  });

  const matchedExistingIndices = new Set();
  const merged = [];

  for (const incEv of incArr) {
    if (!incEv || typeof incEv !== 'object') continue;
    if (incEv.id && deletedIds.has(incEv.id)) continue;

    const incUrlDateKey = incEv.url && normalizeDateIso(incEv.date)
      ? `${incEv.url}__${normalizeDateIso(incEv.date)}`
      : null;

    let matchIdx = -1;
    if (incEv.id && exById.has(incEv.id)) {
      matchIdx = exById.get(incEv.id);
    } else if (incUrlDateKey && exByUrlDate.has(incUrlDateKey)) {
      matchIdx = exByUrlDate.get(incUrlDateKey);
    }

    if (matchIdx >= 0 && !matchedExistingIndices.has(matchIdx)) {
      matchedExistingIndices.add(matchIdx);
      const exEv = exArr[matchIdx];
      const mergedPerformers = cleanPerformersArray([
        ...(Array.isArray(exEv.performers) ? exEv.performers : []),
        ...(Array.isArray(incEv.performers) ? incEv.performers : [])
      ]);
      const incHasCustomNote = typeof incEv.notes === 'string' && incEv.notes.trim() !== '' && !incEv.notes.includes('連携');
      const exHasCustomNote = typeof exEv.notes === 'string' && exEv.notes.trim() !== '' && !exEv.notes.includes('連携');
      const evId = incEv.id || exEv.id || '';

      let mergedDeadline = '';
      if (!clearTicketDeadlineIds.has(evId)) {
        mergedDeadline = hasNonEmptyTime(incEv.ticketDeadline)
          ? incEv.ticketDeadline.trim()
          : (hasNonEmptyTime(exEv.ticketDeadline) ? exEv.ticketDeadline.trim() : '');
      }

      let mergedTaiteConfirmed = '';
      if (!clearTaiteConfirmedIds.has(evId)) {
        const incConfirmed = incEv.taiteUnannouncedConfirmedAt || incEv.taiteCheckedAt || '';
        const exConfirmed = exEv.taiteUnannouncedConfirmedAt || exEv.taiteCheckedAt || '';
        mergedTaiteConfirmed = pickLaterIsoDate(exConfirmed, incConfirmed);
      }

      const exTitle = decodeHtmlEntities(exEv.title || '');
      const incTitle = decodeHtmlEntities(incEv.title || '');
      let mergedTitle = incTitle || exTitle;
      if (incTitle.includes('\uFFFD') && exTitle && !exTitle.includes('\uFFFD')) {
        mergedTitle = exTitle;
      }

      const exVenue = decodeHtmlEntities(exEv.venue || '');
      const incVenue = decodeHtmlEntities(incEv.venue || '');
      let mergedVenue = (incVenue && incVenue !== '都内ライブハウス') ? incVenue : (exVenue || incVenue || '');
      if (incVenue.includes('\uFFFD') && exVenue && !exVenue.includes('\uFFFD')) {
        mergedVenue = exVenue;
      }

      merged.push({
        ...exEv,
        ...incEv,
        title: mergedTitle,
        openTime: hasNonEmptyTime(incEv.openTime) ? incEv.openTime.trim() : (hasNonEmptyTime(exEv.openTime) ? exEv.openTime.trim() : ''),
        startTime: hasNonEmptyTime(incEv.startTime) ? incEv.startTime.trim() : (hasNonEmptyTime(exEv.startTime) ? exEv.startTime.trim() : ''),
        venue: mergedVenue,
        notes: incHasCustomNote ? incEv.notes : (exHasCustomNote ? exEv.notes : (incEv.notes || exEv.notes || '')),
        ticketDeadline: mergedDeadline,
        taiteUnannouncedConfirmedAt: mergedTaiteConfirmed,
        performers: mergedPerformers,
        schedules: mergeServerSchedules(exEv.schedules || [], incEv.schedules || [])
      });
    } else {
      merged.push({
        ...incEv,
        title: decodeHtmlEntities(incEv.title || ''),
        venue: decodeHtmlEntities(incEv.venue || ''),
        performers: Array.isArray(incEv.performers) ? cleanPerformersArray(incEv.performers) : (incEv.performers || [])
      });
    }
  }

  // Preserve unmatched existing events (unless explicitly deleted or strictly expired before today JST)
  exArr.forEach((exEv, idx) => {
    if (matchedExistingIndices.has(idx)) return;
    if (!exEv || typeof exEv !== 'object') return;
    if (exEv.id && deletedIds.has(exEv.id)) return;
    const iso = normalizeDateIso(exEv.date);
    if (allowExpiredPurge && iso && iso < todayJST) return;
    merged.push({ ...exEv });
  });

  return merged;
}

function mergeServerGroups(existingGroups, incomingGroups, options = {}) {
  const exArr = Array.isArray(existingGroups) ? existingGroups : [];
  const incArr = Array.isArray(incomingGroups) ? incomingGroups : [];
  const deletedGroupIds = new Set(Array.isArray(options.deletedGroupIds) ? options.deletedGroupIds : []);

  if (options.allowDestructiveReplace === true) {
    return incArr.map(g => (g && typeof g === 'object' ? { ...g } : g));
  }

  const exById = new Map();
  exArr.forEach((g, idx) => {
    if (g && g.id) exById.set(g.id, idx);
  });

  const matchedExistingIndices = new Set();
  const merged = [];

  for (const incGrp of incArr) {
    if (!incGrp || typeof incGrp !== 'object') continue;
    if (incGrp.id && deletedGroupIds.has(incGrp.id)) continue;
    if (incGrp.id && exById.has(incGrp.id)) {
      const idx = exById.get(incGrp.id);
      matchedExistingIndices.add(idx);
      merged.push({ ...exArr[idx], ...incGrp });
    } else {
      merged.push({ ...incGrp });
    }
  }

  exArr.forEach((exGrp, idx) => {
    if (matchedExistingIndices.has(idx)) return;
    if (!exGrp || typeof exGrp !== 'object') return;
    if (exGrp.id && deletedGroupIds.has(exGrp.id)) return;
    merged.push({ ...exGrp });
  });

  return merged;
}

function isSyncConflict(existingState, incomingBody) {
  if (!existingState || !incomingBody || typeof incomingBody !== 'object') return false;
  const exVersion = Number(existingState.version) || 0;
  if (!exVersion && !existingState.syncedAt && !existingState.syncedAtIso) return false;

  if (incomingBody.baseVersion !== undefined && incomingBody.baseVersion !== null && exVersion > 0) {
    const baseVer = Number(incomingBody.baseVersion);
    if (!Number.isNaN(baseVer) && baseVer < exVersion) {
      return true;
    }
  }

  if (incomingBody.baseSyncedAtIso && existingState.syncedAtIso) {
    const baseMs = Date.parse(incomingBody.baseSyncedAtIso);
    const exMs = Date.parse(existingState.syncedAtIso);
    if (!Number.isNaN(baseMs) && !Number.isNaN(exMs) && baseMs < exMs) {
      return true;
    }
  }

  if (incomingBody.baseSyncedAt && existingState.syncedAt && incomingBody.baseSyncedAt !== existingState.syncedAt) {
    const baseMs = parseJstTimestamp(incomingBody.baseSyncedAt);
    const exMs = parseJstTimestamp(existingState.syncedAt);
    if (!Number.isNaN(baseMs) && !Number.isNaN(exMs)) {
      if (baseMs < exMs) return true;
    } else {
      return true;
    }
  }

  return false;
}

function mergeServerState(existingState, incomingBody, options = {}) {
  const prev = existingState && typeof existingState === 'object' ? existingState : {};
  const inc = incomingBody && typeof incomingBody === 'object' ? incomingBody : {};
  const mergedOptions = {
    deletedEventIds: options.deletedEventIds !== undefined ? options.deletedEventIds : inc.deletedEventIds,
    deletedGroupIds: options.deletedGroupIds !== undefined ? options.deletedGroupIds : inc.deletedGroupIds,
    clearTicketDeadlineEventIds: options.clearTicketDeadlineEventIds !== undefined ? options.clearTicketDeadlineEventIds : inc.clearTicketDeadlineEventIds,
    clearTaiteConfirmedEventIds: options.clearTaiteConfirmedEventIds !== undefined ? options.clearTaiteConfirmedEventIds : inc.clearTaiteConfirmedEventIds,
    allowDestructiveReplace: options.allowDestructiveReplace !== undefined ? options.allowDestructiveReplace : inc.allowDestructiveReplace,
    allowExpiredPurge: options.allowExpiredPurge !== undefined ? options.allowExpiredPurge : inc.allowExpiredPurge,
    todayJST: options.todayJST
  };

  const groups = Array.isArray(inc.groups)
    ? mergeServerGroups(prev.groups || [], inc.groups, mergedOptions)
    : (Array.isArray(prev.groups) ? prev.groups : []);

  const events = Array.isArray(inc.events)
    ? mergeServerEvents(prev.events || [], inc.events, mergedOptions)
    : (Array.isArray(prev.events) ? prev.events : []);

  const now = new Date();
  const nextVersion = (Number(prev.version) || 0) + 1;

  return {
    version: nextVersion,
    syncedAt: now.toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo' }),
    syncedAtIso: now.toISOString(),
    lastAction: inc.lastAction || '画面操作・データ更新',
    totalGroups: groups.length,
    totalEvents: events.length,
    groups,
    events
  };
}

// GitHub Cloud Storage Sync Configuration (configured via Render Environment variable GITHUB_TOKEN)
const GITHUB_TOKEN = process.env.GITHUB_TOKEN || '';
const GITHUB_OWNER = 'srapi122';
const GITHUB_REPO = 'idol-schedule';
const GITHUB_FILE = 'current_state.json';

let hasHydratedFromGitHub = false;
let stateMutationChain = Promise.resolve();
let githubPushChain = Promise.resolve();
let latestPendingGitHubPush = null;

function githubApiRequest(apiPath, method, body = null) {
  return new Promise((resolve, reject) => {
    if (!GITHUB_TOKEN) return reject(new Error('GITHUB_TOKEN not configured'));
    const options = {
      hostname: 'api.github.com',
      port: 443,
      path: apiPath,
      method: method,
      headers: {
        'User-Agent': 'Node-Idol-Cloud-Sync',
        'Authorization': `Bearer ${GITHUB_TOKEN}`,
        'Accept': 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28'
      }
    };
    if (body) options.headers['Content-Type'] = 'application/json';

    const req = https.request(options, (res) => {
      const chunks = [];
      res.on('data', chunk => {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      });
      res.on('end', () => {
        const data = Buffer.concat(chunks).toString('utf8');
        let parsed;
        try { parsed = JSON.parse(data); } catch (e) { parsed = data; }
        if (res.statusCode >= 200 && res.statusCode < 300) {
          resolve(parsed);
        } else {
          reject(new Error(`GitHub API [${res.statusCode}]: ${typeof parsed === 'object' ? (parsed.message || JSON.stringify(parsed)) : parsed}`));
        }
      });
    });
    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

// Push state to GitHub repo asynchronously
async function pushStateToGitHub(contentJsonStr, commitMsg = 'Update state via cloud sync') {
  try {
    const apiPath = `/repos/${GITHUB_OWNER}/${GITHUB_REPO}/contents/${GITHUB_FILE}`;
    let sha = undefined;
    try {
      const existing = await githubApiRequest(apiPath, 'GET');
      if (existing && existing.sha) sha = existing.sha;
    } catch (e) {}

    const payload = {
      message: commitMsg,
      content: Buffer.from(contentJsonStr, 'utf8').toString('base64'),
      branch: 'main'
    };
    if (sha) payload.sha = sha;
    await githubApiRequest(apiPath, 'PUT', payload);
    console.log('[GitHub Cloud Sync] current_state.json successfully committed to GitHub!');
  } catch (err) {
    console.error('[GitHub Cloud Sync] Push failed:', err.message);
  }
}

// Serialize & coalesce GitHub commits so rapid POSTs never hit GitHub 409 SHA conflicts
function queueGitHubPush(contentJsonStr, commitMsg = 'Update state via cloud sync') {
  latestPendingGitHubPush = { contentJsonStr, commitMsg };
  githubPushChain = githubPushChain.then(async () => {
    if (!latestPendingGitHubPush) return;
    const job = latestPendingGitHubPush;
    latestPendingGitHubPush = null;
    await pushStateToGitHub(job.contentJsonStr, job.commitMsg);
  }).catch(() => {});
  return githubPushChain;
}

// Load state from GitHub first on cold start (when GITHUB_TOKEN is configured) so Render restarts never resurrect stale baked-in JSON
async function fetchCurrentState(forceGitHub = false) {
  const localPath = path.join(__dirname, 'current_state.json');
  let localData = null;

  if (fs.existsSync(localPath)) {
    try {
      const parsedLocal = JSON.parse(fs.readFileSync(localPath, 'utf8'));
      if (parsedLocal && (Array.isArray(parsedLocal.groups) || Array.isArray(parsedLocal.events))) {
        localData = parsedLocal;
      }
    } catch (e) {}
  }

  const shouldQueryGitHub = (GITHUB_TOKEN && (!hasHydratedFromGitHub || forceGitHub)) || !localData;
  if (shouldQueryGitHub && GITHUB_TOKEN) {
    try {
      const apiPath = `/repos/${GITHUB_OWNER}/${GITHUB_REPO}/contents/${GITHUB_FILE}`;
      const fileRes = await githubApiRequest(apiPath, 'GET');
      if (fileRes && fileRes.content) {
        const decoded = Buffer.from(fileRes.content, 'base64').toString('utf8');
        const ghData = JSON.parse(decoded);
        if (ghData && (Array.isArray(ghData.groups) || Array.isArray(ghData.events))) {
          const ghVer = Number(ghData.version) || 0;
          const localVer = Number(localData?.version) || 0;
          const ghMs = getStateTimestampMs(ghData);
          const localMs = getStateTimestampMs(localData);
          const localIsNewer = Boolean(localData) && (
            localVer > ghVer ||
            (localVer === ghVer && !Number.isNaN(localMs) && !Number.isNaN(ghMs) && localMs > ghMs)
          );
          hasHydratedFromGitHub = true;
          if (!localIsNewer) {
            fs.writeFileSync(localPath, JSON.stringify(ghData, null, 2), 'utf8');
            return ghData;
          }
          return localData;
        }
      }
    } catch (err) {
      console.log('[GitHub Cloud Sync] GitHub hydration unavailable, falling back to local state:', err.message);
    }
  }

  if (localData) {
    return localData;
  }

  return { version: 0, groups: [], events: [], totalGroups: 0, totalEvents: 0 };
}

// Request Handler
const server = http.createServer(async (req, res) => {
  const parsedUrl = url.parse(req.url, true);
  const pathname = parsedUrl.pathname;

  // CORS headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Sync-Token');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  // API 1: Crawl Twitter -> Ticket Sites
  if (pathname === '/api/crawl' && req.method === 'POST') {
    try {
      const body = await readRequestBody(req);
      let payload = {};
      if (body && body.trim()) {
        try {
          payload = JSON.parse(body);
        } catch (pe) {
          console.error('JSON parse error on body:', body);
          payload = {};
        }
      }
      const groups = payload.groups || [];
      const result = await crawlGroupNotices(groups);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=UTF-8' });
      res.end(JSON.stringify({ success: true, ...result }));
    } catch (err) {
      console.error('Crawl API Error:', err);
      res.writeHead(500, { 'Content-Type': 'application/json; charset=UTF-8' });
      res.end(JSON.stringify({ success: false, error: err.message, stack: err.stack }));
    }
    return;
  }

  // API 2: Scrape single ticket URL directly
  if (pathname === '/api/scrape-ticket' && req.method === 'POST') {
    try {
      const body = await readRequestBody(req);
      const payload = JSON.parse(body || '{}');
      const targetUrl = payload.url;
      if (!targetUrl) throw new Error('URL is required');

      // Special handling for PayLove URLs
      if (targetUrl.includes('paylove.org')) {
        try {
          const hashMatch = targetUrl.match(/events\/([A-Za-z0-9]+)/);
          const targetHash = hashMatch ? hashMatch[1] : '';
          const plRes = await fetchUrl('https://paylove.org/api/events');
          const plJson = JSON.parse(plRes.body || '{}');
          const item = (plJson.data || []).find(it => it.event_hash === targetHash || String(it.id) === targetHash);

          if (item) {
            let rawDate = item.event_datetime || item.start_date || (item.published_rewards?.[0]?.ticket_start_time) || '';
            let isoDate = getTodayJST();
            if (rawDate) {
              const d = new Date(rawDate);
              if (!isNaN(d.getTime())) isoDate = d.toISOString().slice(0, 10);
            }
            let startTime = '';
            if (item.published_rewards?.[0]?.ticket_start_time) {
              const d = new Date(item.published_rewards[0].ticket_start_time);
              if (!isNaN(d.getTime())) {
                startTime = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
              }
            }

            const performers = decodeHtmlEntities(item.performers || '').split(',').map(s => s.trim()).filter(Boolean);

            const parsed = {
              title: decodeHtmlEntities(item.title || item.name || 'PayLoveイベント').trim(),
              date: isoDate,
              venue: decodeHtmlEntities(item.venue || 'ライブ会場').trim(),
              openTime: '',
              startTime: startTime,
              performers,
              url: targetUrl
            };
            res.writeHead(200, { 'Content-Type': 'application/json; charset=UTF-8' });
            res.end(JSON.stringify({ success: true, data: parsed }));
            return;
          }
        } catch (plErr) {
          console.error('PayLove direct parse error:', plErr.message);
        }
      }

      try {
        const fetchRes = await fetchUrl(targetUrl);
        const parsed = parseTicketHtml(fetchRes.body, targetUrl);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=UTF-8' });
        res.end(JSON.stringify({ success: true, data: parsed }));
      } catch (fetchErr) {
        // Fallback parsing from URL string itself if blocked
        const dummy = parseTicketHtml('', targetUrl);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=UTF-8' });
        res.end(JSON.stringify({ success: true, data: dummy, note: 'Direct fetch failed, template extracted' }));
      }
    } catch (err) {
      res.writeHead(400, { 'Content-Type': 'application/json; charset=UTF-8' });
      res.end(JSON.stringify({ success: false, error: err.message }));
    }
    return;
  }

  // API 3: GET /api/state (Load shared cloud state with zero rollback)
  if ((pathname === '/api/state' || pathname === '/api/sync-state') && req.method === 'GET') {
    if (SYNC_TOKEN && SYNC_REQUIRE_READ_AUTH && !isAuthorizedSyncRequest(req)) {
      res.writeHead(401, { 'Content-Type': 'application/json; charset=UTF-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({ success: false, authRequired: true, error: 'Unauthorized: 有効な同期トークンが必要です' }));
      return;
    }
    try {
      const cloudState = await fetchCurrentState();
      const responseData = {
        ...cloudState,
        version: Number(cloudState.version) || 0
      };
      res.writeHead(200, { 'Content-Type': 'application/json; charset=UTF-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({ success: true, data: responseData }));
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'application/json; charset=UTF-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({ success: false, error: err.message }));
    }
    return;
  }

  // API 3: POST /api/sync-state (Optimistic concurrency + server-side slot/event merge + serialized write)
  if ((pathname === '/api/sync-state' || pathname === '/api/state') && req.method === 'POST') {
    if (SYNC_TOKEN && !isAuthorizedSyncRequest(req)) {
      res.writeHead(401, { 'Content-Type': 'application/json; charset=UTF-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({ success: false, authRequired: true, error: 'Unauthorized: 有効な同期トークンが必要です' }));
      return;
    }
    let body = '';
    try {
      body = await readRequestBody(req);
    } catch (readErr) {
      res.writeHead(400, { 'Content-Type': 'application/json; charset=UTF-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({ success: false, error: readErr.message }));
      return;
    }
    stateMutationChain = stateMutationChain.then(async () => {
      try {
        const state = JSON.parse(body || '{}');
        const statePath = path.join(__dirname, 'current_state.json');
        const existingState = await fetchCurrentState();

        if (isSyncConflict(existingState, state)) {
          res.writeHead(409, { 'Content-Type': 'application/json; charset=UTF-8', 'Cache-Control': 'no-store' });
          res.end(JSON.stringify({
            success: false,
            conflict: true,
            error: 'Conflict: サーバー側に新しい状態があります。最新状態を取得してマージしてください。',
            currentVersion: Number(existingState.version) || 0,
            currentSyncedAt: existingState.syncedAt || '',
            currentSyncedAtIso: existingState.syncedAtIso || '',
            data: {
              ...existingState,
              version: Number(existingState.version) || 0
            }
          }));
          return;
        }

        const formatted = mergeServerState(existingState, state);
        const jsonStr = JSON.stringify(formatted, null, 2);
        fs.writeFileSync(statePath, jsonStr, 'utf8');

        // Asynchronously commit to GitHub repo (serialized/coalesced to avoid SHA conflicts)
        if (GITHUB_TOKEN) {
          queueGitHubPush(jsonStr, `Sync: ${formatted.lastAction || 'Device sync'}`).catch(() => {});
        }

        res.writeHead(200, { 'Content-Type': 'application/json; charset=UTF-8', 'Cache-Control': 'no-store' });
        res.end(JSON.stringify({
          success: true,
          message: 'State synced immediately',
          version: formatted.version,
          syncedAt: formatted.syncedAt,
          syncedAtIso: formatted.syncedAtIso,
          data: formatted
        }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json; charset=UTF-8', 'Cache-Control': 'no-store' });
        res.end(JSON.stringify({ success: false, error: err.message }));
      }
    }).catch(() => {});
    return;
  }

  // API 4: Search ticket sites directly by group name or keyword
  if (pathname === '/api/search-tickets' && req.method === 'POST') {
    try {
      const body = await readRequestBody(req);
      const payload = JSON.parse(body || '{}');
      const query = payload.query || '';
      if (!query.trim()) throw new Error('検索キーワードを入力してください');

      const events = await searchAllTicketSites(query.trim());
      res.writeHead(200, { 'Content-Type': 'application/json; charset=UTF-8' });
      res.end(JSON.stringify({ success: true, events, count: events.length }));
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'application/json; charset=UTF-8' });
      res.end(JSON.stringify({ success: false, error: err.message }));
    }
    return;
  }

  // Static File Serving (Strict allowlist to prevent leaking server.js, current_state.json, push_to_github.js, etc.)
  const cleanRelPath = (pathname === '/' ? 'index.html' : pathname).replace(/^\/+/, '');
  const allowedExplicitFiles = new Set(['index.html', 'style.css', 'app.js']);
  const allowedAssetExts = new Set(['.png', '.jpg', '.jpeg', '.svg', '.ico', '.webp']);
  const ext = path.extname(cleanRelPath).toLowerCase();

  if (
    !cleanRelPath ||
    cleanRelPath.includes('..') ||
    cleanRelPath.includes('\\') ||
    (!allowedExplicitFiles.has(cleanRelPath) && !allowedAssetExts.has(ext))
  ) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=UTF-8' });
    res.end('404 Not Found');
    return;
  }

  const filePath = path.resolve(PUBLIC_DIR, cleanRelPath);
  if (!filePath.startsWith(path.resolve(PUBLIC_DIR) + path.sep)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=UTF-8' });
    res.end('404 Not Found');
    return;
  }

  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=UTF-8' });
      res.end('404 Not Found');
      return;
    }

    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    const headers = { 'Content-Type': contentType };
    if (ext === '.js' || ext === '.css' || ext === '.html') {
      headers['Cache-Control'] = 'no-cache';
    }

    res.writeHead(200, headers);
    fs.createReadStream(filePath).pipe(res);
  });
});

if (require.main === module) {
  server.listen(PORT, () => {
    console.log(`[Idol Taite Radar Server] Running at http://localhost:${PORT}`);
    if (SYNC_TOKEN) {
      console.log(`[Security] SYNC_TOKEN enabled for POST /api/sync-state (GET auth=${SYNC_REQUIRE_READ_AUTH})`);
    } else {
      console.warn('[Security] WARNING: SYNC_TOKEN is unset — /api/state & /api/sync-state are currently unauthenticated');
    }
  });
} else {
  module.exports = {
    decodeHtmlEntities,
    fetchUrl,
    expandIsoDateRange,
    extractDatesFromDateSegment,
    extractJsonLdEventDates,
    buildDailyEventCopies,
    isPerformerNoise,
    extractAllPerformers,
    parseTicketHtml,
    extractTicketDeadline,
    searchTiget,
    searchAllTicketSites,
    mergeServerSchedules,
    mergeServerEvents,
    mergeServerGroups,
    mergeServerState,
    isSyncConflict
  };
}
