/* Local-only parsing + deterministic SHA-256. No network calls. */
(function(root) {
  'use strict';
  const traditional = { '愛':'爱','來':'来','這':'这','個':'个','們':'们','後':'后','說':'说','聽':'听','會':'会','時':'时','歲':'岁','誰':'谁','夢':'梦','裡':'里','讓':'让','開':'开','關':'关','樂':'乐','風':'风','雲':'云','龍':'龙','傑':'杰','陳':'陈','張':'张','劉':'刘','孫':'孙','鄧':'邓','麗':'丽','飛':'飞','華':'华','學':'学','國':'国','遠':'远','過':'过','對':'对','與':'与','無':'无','別':'别','還':'还','憶':'忆','點':'点','溫':'温','淚':'泪','體':'体','願':'愿','萬':'万','紅':'红','燈':'灯','長':'长','間':'间','錯':'错','親':'亲','黃':'黄','綠':'绿','葉':'叶','純':'纯','藍':'蓝','寶':'宝','貝':'贝' };
  function norm(s) {
    return String(s || '').normalize('NFKC').toLowerCase().replace(/[\u4e00-\u9fff]/g, c => traditional[c] || c)
      .replace(/[（(\[]\s*(?:live|现场|現場|remaster(?:ed)?|\d{4}重制版)[^）)\]]*[）)\]]/gi, '')
      .replace(/\s*feat\.?\s*.*/i, '').replace(/[^\p{L}\p{N}]/gu, '');
  }
  function csvLine(line) {
    const fields = []; let field = '', quoted = false;
    for (let i=0; i<line.length; i++) {
      const c=line[i];
      if (c==='"') { if (quoted && line[i+1]==='"') {field+='"';i++;} else quoted=!quoted; }
      else if ((c===',' || c==='\t') && !quoted) {fields.push(field.trim());field='';}
      else field+=c;
    }
    fields.push(field.trim()); return fields;
  }
  function build(raw) {
    const seen=new Set(), songs=[];
    let rejected=0, duplicates=0;
    for (const row of raw) {
      const title=String(row.title || '').trim().slice(0,80),artist=String(row.artist || '').trim().slice(0,80);
      const key=norm(title)+'|'+norm(artist);
      if (!norm(title) || !norm(artist)) {rejected++;continue;}
      if(seen.has(key)){duplicates++;continue;} seen.add(key);songs.push({title,artist,key});
    }
    return {songs:songs.slice(0,500),rejected,duplicates,overflow:Math.max(0,songs.length-500)};
  }
  function parse(text) {
    text=String(text || '').replace(/^\ufeff/, '').trim();
    if (!text) return { songs: [], rejected: 0, duplicates: 0, link: false };
    if (/https?:\/\//i.test(text) && text.split('\n').length <= 3) return {songs:[], rejected:0, duplicates:0, link:true};
    let raw=[];
    if (/^[\[{]/.test(text)) {
      try {
        const data=JSON.parse(text), list=Array.isArray(data)?data:(data.songs || data.tracks || []);
        if (!Array.isArray(list)) throw new Error('FORMAT');
        raw=list.map(s=>({title:s.title || s.name,artist:typeof s.artist==='string'?s.artist:(s.artists || s.ar || []).map(a=>a.name || a).join('/')}));
      } catch (_) { return {songs:[],rejected:1,duplicates:0,link:false,error:'JSON 格式不正确，请使用歌名、歌手字段'}; }
    } else {
      for (let line of text.split(/\r?\n/)) {
        line=line.trim().replace(/^\d+[.、)\s]+/, ''); if (!line) continue;
        let parts=csvLine(line);
        if (parts.length<2) parts=line.split(/\s+[—–-]\s+|\s*[—–]\s*|\s*\|\s*/);
        if (parts.length<2 && line.includes('-')) { const i=line.lastIndexOf('-');parts=[line.slice(0,i),line.slice(i+1)]; }
        if (parts.length<2) { raw.push({title:line}); continue; }
        if (/^(歌名|歌曲|歌曲名|title|name)$/i.test(parts[0]) && /^(歌手|artist|artists)$/i.test(parts[1])) continue;
        raw.push({title:parts[0],artist:parts[1]});
      }
    }
    return {...build(raw),link:false};
  }
  // Supported playlist share links. Short links are resolved by the server.
  const neteaseHosts=['music.163.com'], qqHosts=['y.qq.com','i.y.qq.com','c6.y.qq.com','u.y.qq.com','c.y.qq.com'], qishuiHosts=['qishui.douyin.com','music.douyin.com'];
  function playlistLink(text) {
    const raw=(String(text || '').trim().match(/https?:\/\/[^\s"'<>）)】。，]*/i)||[])[0];
    if (!raw) return null;
    const parts=raw.match(/^https?:\/\/([^\/?#]+)(.*)$/i);
    if (!parts) return null;
    const host=parts[1].toLowerCase().replace(/^[^@]*@/,'').replace(/:\d+$/,''), tail=parts[2], pick=re=>{const x=tail.match(re);return x?x[1]:'';};
    if (host==='163cn.tv') return {provider:'netease',label:'网易云音乐',kind:'short',url:raw};
    if (neteaseHosts.some(h=>host===h||host.endsWith('.'+h))) {
      const id=/playlist/i.test(tail)?pick(/[?&#]id=(\d{1,20})/):'';
      return id?{provider:'netease',label:'网易云音乐',kind:'playlist',id,url:raw}:null;
    }
    if (qqHosts.includes(host)) {
      const id=pick(/\/(?:playlist|taoge)\/(\d+)/)||pick(/[?&](?:id|disstid)=(\d+)/);
      return id?{provider:'qq',label:'QQ 音乐',kind:'playlist',id,url:raw}:{provider:'qq',label:'QQ 音乐',kind:'short',url:raw};
    }
    if (qishuiHosts.includes(host)) {
      const id=pick(/[?&]playlist_id=(\d+)/)||pick(/\/playlist\/(\d+)/);
      if (id) return {provider:'qishui',label:'汽水音乐',kind:'playlist',id,url:raw};
      if (host==='qishui.douyin.com') return {provider:'qishui',label:'汽水音乐',kind:'short',url:raw};
    }
    return null;
  }
  function fromPlaylist(songs) {
    const list=Array.isArray(songs)?songs:[];
    return build(list.map(s=>({title:s.title || s.name,artist:s.artist || (s.artists || s.ar || []).map(a=>a.name || a).join('/')})));
  }
  function sha256(text) {
    const bytes=[];
    for (const ch of String(text)) {
      const c=ch.codePointAt(0);
      if(c<128)bytes.push(c);else if(c<2048)bytes.push(192|(c>>6),128|(c&63));else if(c<65536)bytes.push(224|(c>>12),128|((c>>6)&63),128|(c&63));else bytes.push(240|(c>>18),128|((c>>12)&63),128|((c>>6)&63),128|(c&63));
    }
    const size=bytes.length;bytes.push(128);while(bytes.length%64!==56)bytes.push(0);
    for(let i=7;i>=0;i--)bytes.push(i>=4?0:(size*8>>>i*8)&255);
    const K=[0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
    const H=[0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
    const rr=(x,n)=>(x>>>n)|(x<<(32-n));
    for(let offset=0;offset<bytes.length;offset+=64){
      const w=[];for(let i=0;i<16;i++)w[i]=(bytes[offset+i*4]<<24)|(bytes[offset+i*4+1]<<16)|(bytes[offset+i*4+2]<<8)|bytes[offset+i*4+3];
      for(let i=16;i<64;i++){let x=w[i-15],y=w[i-2];w[i]=((rr(x,7)^rr(x,18)^(x>>>3))+w[i-16]+(rr(y,17)^rr(y,19)^(y>>>10))+w[i-7])|0;}
      let [a,b,c,d,e,f,g,h]=H;
      for(let i=0;i<64;i++){const t1=(h+(rr(e,6)^rr(e,11)^rr(e,25))+((e&f)^((~e)&g))+K[i]+w[i])|0,t2=((rr(a,2)^rr(a,13)^rr(a,22))+((a&b)^(a&c)^(b&c)))|0;h=g;g=f;f=e;e=(d+t1)|0;d=c;c=b;b=a;a=(t1+t2)|0;}
      [a,b,c,d,e,f,g,h].forEach((v,i)=>H[i]=(H[i]+v)|0);
    }
    return H.map(v=>(v>>>0).toString(16).padStart(8,'0')).join('');
  }
  // Title-only digest, used to surface same-title/different-artist candidates.
  function titleHash(salt,title){return sha256(salt+'\ntitle:'+norm(title));}
  function prepare(songs,salt){return songs.map(s=>({...s,hash:sha256(salt+'\n'+(s.key || norm(s.title)+'|'+norm(s.artist))),titleHash:titleHash(salt,s.title)}));}
  const samples='晴天 - 周杰伦\n稻香 - 周杰伦\n小幸运 - 田馥甄\n十年 - 陈奕迅\n突然好想你 - 五月天\n后来 - 刘若英\n红豆 - 王菲\n告白气球 - 周杰伦\n倔强 - 五月天\n至少还有你 - 林忆莲\n童话 - 光良\n遇见 - 孙燕姿';
  const api={norm,parse,sha256,prepare,titleHash,samples,playlistLink,fromPlaylist};
  if(typeof module!=='undefined')module.exports=api;else root.HepaiMusic=api;
})(typeof globalThis!=='undefined'?globalThis:this);
