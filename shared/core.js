/* 合拍 shared room rules. This module never accepts a private song title list. */
'use strict';
const Music = require('./music');
const LIMIT = 500;
class AppError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}
function assert(ok, code, message) { if (!ok) throw new AppError(code, message); }
function clean(value, max = 40) { return String(value || '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, max); }
function createRoom(id, salt, actor, input, now = Date.now()) {
  return { id, salt, name: clean(input.name, 30) || '今晚，一起开麦', host: actor,
    created: now, expires: now + 86400000, mode: 'all', revision: 1,
    members: [{ id: actor, name: clean(input.nickname, 12) || '房主', joined: now, hashes: [], items: [], submitted: false, edits: 0 }],
    labels: {}, titleLabels: {}, votes: {}, queue: [], closed: false };
}
function threshold(room) { return room.mode === 'all' ? Math.max(2, room.members.length) : room.mode === 'majority' ? Math.max(2, Math.ceil(room.members.length / 2)) : 2; }
function matchCounts(room) {
  const counts = new Map();
  for (const m of room.members) if (m.submitted) for (const h of m.hashes) counts.set(h, (counts.get(h) || 0) + 1);
  return new Map([...counts].filter(([, n]) => n >= threshold(room)));
}
function titleCounts(room) {
  const limit = threshold(room), counts = new Map(), exact = new Map();
  for (const m of room.members) {
    if (!m.submitted) continue;
    const titles = new Set(), seen = new Set();
    for (const item of m.items || []) {
      if (!item || typeof item.hash !== 'string' || typeof item.titleHash !== 'string') continue;
      titles.add(item.titleHash);
      const pair = item.titleHash + '|' + item.hash;
      if (seen.has(pair)) continue; seen.add(pair);
      const byHash = exact.get(item.titleHash) || new Map();
      byHash.set(item.hash, (byHash.get(item.hash) || 0) + 1);
      exact.set(item.titleHash, byHash);
    }
    for (const h of titles) counts.set(h, (counts.get(h) || 0) + 1);
  }
  // Titles that already have a qualifying exact match are not repeated as uncertain.
  return new Map([...counts].filter(([h, n]) => n >= limit && ![...(exact.get(h) || new Map()).values()].some(c => c >= limit)));
}
function prune(room) {
  room.titleLabels = room.titleLabels || {};
  const common = matchCounts(room);
  const titles = titleCounts(room);
  for (const h of Object.keys(room.labels)) if (!common.has(h)) delete room.labels[h];
  for (const h of Object.keys(room.titleLabels)) if (!titles.has(h)) delete room.titleLabels[h];
  for (const h of Object.keys(room.votes)) {
    if (!common.has(h)) delete room.votes[h];
    else room.votes[h] = room.votes[h].filter(a => room.members.some(m => m.id === a));
  }
  room.queue = room.queue.filter(q => common.has(q.hash));
}
function snapshot(room, actor) {
  const me = room.members.find(m => m.id === actor);
  assert(me, 'NOT_MEMBER', '请先加入房间');
  const counts = matchCounts(room);
  const titles = titleCounts(room);
  return { id: room.id, name: room.name, salt: room.salt, mode: room.mode, threshold: threshold(room),
    expires: room.expires, revision: room.revision, isHost: room.host === actor, mySubmitted: me.submitted,
    ready: room.members.filter(m => m.submitted).length,
    members: room.members.map((m, i) => ({ name: m.name, ready: m.submitted, isMe: m.id === actor, isHost: m.id === room.host, color: i % 6 })),
    matches: [...counts].map(([hash, count]) => ({ hash, count, label: room.labels[hash] || null,
      votes: (room.votes[hash] || []).length, voted: (room.votes[hash] || []).includes(actor) })).sort((a,b) => b.count-a.count || b.votes-a.votes || a.hash.localeCompare(b.hash)),
    uncertain: [...titles].map(([hash, count]) => ({ hash, count, label: (room.titleLabels || {})[hash] || null })).sort((a,b) => b.count-a.count || a.hash.localeCompare(b.hash)),
    queue: room.queue.map(q => ({ ...q, label: room.labels[q.hash] || null })) };
}
function operate(room, actor, action, input = {}, now = Date.now()) {
  assert(room && !room.closed, 'NOT_FOUND', '房间不存在或已关闭');
  assert(room.expires > now, 'EXPIRED', '房间已过期，请新建房间');
  let me = room.members.find(m => m.id === actor);
  if (action === 'join') {
    if (!me) {
      assert(room.members.length < 12, 'ROOM_FULL', '房间已满，最多 12 人');
      me = { id: actor, name: clean(input.nickname, 12) || '麦友', joined: now, hashes: [], items: [], submitted: false, edits: 0 };
      room.members.push(me);
    } else if (input.nickname) me.name = clean(input.nickname, 12) || me.name;
  } else {
    assert(me, 'NOT_MEMBER', '请先加入房间');
    if (action === 'submit') {
      assert(Array.isArray(input.hashes) && input.hashes.length <= LIMIT, 'SONG_LIMIT', '每人最多导入 500 首');
      assert(input.hashes.every(h => typeof h === 'string' && /^[a-f0-9]{64}$/.test(h)), 'INVALID_HASH', '歌单摘要格式错误');
      const items = input.items === undefined ? [] : input.items;
      assert(Array.isArray(items) && items.length <= LIMIT, 'SONG_LIMIT', '每人最多导入 500 首');
      assert(items.every(i => i && typeof i.hash === 'string' && /^[a-f0-9]{64}$/.test(i.hash) && typeof i.titleHash === 'string' && /^[a-f0-9]{64}$/.test(i.titleHash)), 'INVALID_HASH', '歌名摘要格式错误');
      assert(me.edits < 20, 'EDIT_LIMIT', '本场修改已达上限，请新建房间');
      me.hashes = [...new Set(input.hashes)]; me.items = items.map(i => ({ hash: i.hash, titleHash: i.titleHash })); me.submitted = true; me.edits++;
    } else if (action === 'reveal') {
      const labels = input.labels === undefined ? [] : input.labels;
      assert(Array.isArray(labels) && labels.length <= LIMIT, 'INVALID_LABEL', '歌曲信息格式错误');
      const matched = matchCounts(room);
      for (const l of labels) {
        assert(l && matched.has(l.hash) && me.hashes.includes(l.hash), 'NOT_MATCHED', '只能公开自己命中的共同歌曲');
        const title = clean(l.title, 80), artist = clean(l.artist, 80);
        assert(title && artist, 'INVALID_LABEL', '请补全歌名和歌手');
        assert(Music.sha256(room.salt+'\n'+Music.norm(title)+'|'+Music.norm(artist))===l.hash, 'LABEL_MISMATCH', '共同曲名与匹配摘要不一致');
        if (!room.labels[l.hash]) room.labels[l.hash] = { title, artist };
      }
      const titles = input.titles === undefined ? [] : input.titles;
      assert(Array.isArray(titles) && titles.length <= LIMIT, 'INVALID_LABEL', '歌名摘要格式错误');
      room.titleLabels = room.titleLabels || {};
      const titleGroups = titleCounts(room);
      const mine = new Set((me.items || []).map(i => i.titleHash));
      for (const t of titles) {
        assert(t && titleGroups.has(t.hash) && mine.has(t.hash), 'NOT_MATCHED', '只能公开自己拥有的同名歌曲');
        const title = clean(t.title, 80);
        assert(title && Music.titleHash(room.salt, title) === t.hash, 'LABEL_MISMATCH', '存疑歌名与摘要不一致');
        if (!room.titleLabels[t.hash]) room.titleLabels[t.hash] = { title };
      }
    } else if (action === 'settings') {
      assert(room.host === actor, 'FORBIDDEN', '只有房主可以调整匹配规则');
      assert(['all', 'majority', 'two'].includes(input.mode), 'INVALID_MODE', '匹配规则无效'); room.mode = input.mode;
    } else if (action === 'vote' || action === 'queue') {
      assert(matchCounts(room).has(input.hash), 'NOT_MATCHED', '这首歌尚未达到共同人数门槛');
      assert(room.labels[input.hash], 'NOT_REVEALED', '等待知晓该歌曲的成员公开名称');
      if (action === 'vote') {
        const votes = room.votes[input.hash] || [];
        room.votes[input.hash] = votes.includes(actor) ? votes.filter(v => v !== actor) : [...votes, actor];
      } else {
        const index = room.queue.findIndex(q => q.hash === input.hash);
        if (input.op === 'remove') { assert(room.host === actor, 'FORBIDDEN', '只有房主可以移出歌曲'); if (index >= 0) room.queue.splice(index, 1); }
        else if (input.op === 'sung') { assert(room.host === actor, 'FORBIDDEN', '只有房主可以标记已唱'); assert(index >= 0, 'NOT_QUEUED', '歌曲不在待唱队列'); room.queue[index].sung = !room.queue[index].sung; }
        else if (index < 0) { assert(room.queue.length < 80, 'QUEUE_FULL', '待唱队列最多 80 首'); room.queue.push({ hash: input.hash, sung: false }); }
      }
    } else if (action === 'leave') {
      room.members = room.members.filter(m => m.id !== actor);
      if (room.host === actor) room.host = room.members[0] ? room.members[0].id : '';
      if (!room.members.length) room.closed = true;
      prune(room); room.revision++;
      return { left: true };
    } else if (action === 'close') {
      assert(room.host === actor, 'FORBIDDEN', '只有房主可以关闭房间');
      room.closed = true; room.members = []; room.labels = {}; room.votes = {}; room.queue = []; room.revision++;
      return { closed: true };
    } else assert(action === 'get', 'INVALID_ACTION', '操作不存在');
  }
  prune(room);
  if (action !== 'get') room.revision++;
  return snapshot(room, actor);
}
module.exports = { AppError, createRoom, operate, snapshot, threshold, matchCounts, LIMIT };
