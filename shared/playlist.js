/* Resolves public playlist links from NetEase Cloud Music, QQ Music and Soda Music. */
'use strict';
const http=require('node:http');
const https=require('node:https');
const Music=require('./music');

const MAX_SONGS=500, TIMEOUT=8000, MAX_BODY=8*1024*1024;
const REDIRECT=new Set([301,302,303,307,308]);
const NETEASE_HOSTS=new Set(['music.163.com','y.music.163.com','163cn.tv']);
const QQ_HOSTS=new Set(['y.qq.com','i.y.qq.com','c6.y.qq.com','u.y.qq.com','c.y.qq.com']);
const QISHUI_HOSTS=new Set(['qishui.douyin.com','music.douyin.com']);
const QISHUI_API_HOSTS=new Set(['beta-luna.douyin.com']);
const NETEASE_HEADERS={'Referer':'https://music.163.com/','User-Agent':'hepai/1.0 (+playlist-import)','Accept':'application/json,text/html;q=0.8'};
const QQ_HEADERS={'Referer':'https://y.qq.com/','User-Agent':'Mozilla/5.0','Accept':'application/json'};
const QISHUI_HEADERS={'Referer':'https://music.douyin.com/','User-Agent':'Luna/19.1.0 Android','Content-Type':'application/json; charset=utf-8'};
const NETEASE_DETAIL='https://music.163.com/api/v6/playlist/detail?id=%s&n=1000';
const NETEASE_SONGS='https://music.163.com/api/song/detail?ids=%s';
const QQ_DETAIL='https://c.y.qq.com/qzone/fcg-bin/fcg_ucc_getcdinfo_byids_cp.fcg?type=1&json=1&utf8=1&format=json&disstid=%s';
const QISHUI_DETAIL='https://beta-luna.douyin.com/luna/playlist/detail';

class PlaylistError extends Error {
  constructor(code,message){super(message);this.code=code;}
}
function request(url,options={}){
  const {method='GET',body=null,headers={},allowedHosts,redirects=3}=options;
  return new Promise((resolve,reject)=>{
    let target;
    try{target=new URL(url);}catch(_){return reject(new PlaylistError('PLAYLIST_LINK','链接格式不正确'));}
    if(!allowedHosts||!allowedHosts.has(target.hostname.toLowerCase()))return reject(new PlaylistError('PLAYLIST_HOST','不支持的歌单链接'));
    const mod=target.protocol==='http:'?http:https;
    const req=mod.request(target,{method,headers},res=>{
      if(REDIRECT.has(res.statusCode)){
        res.resume();
        const location=res.headers.location;
        if(!location||redirects<=0)return reject(new PlaylistError('PLAYLIST_REDIRECT','歌单链接跳转异常'));
        let next;
        try{next=new URL(location,target);}catch(_){return reject(new PlaylistError('PLAYLIST_REDIRECT','歌单链接跳转异常'));}
        if(!allowedHosts.has(next.hostname.toLowerCase()))return reject(new PlaylistError('PLAYLIST_HOST','短链接指向了不支持的地址'));
        return resolve(request(next.href,{method,headers,allowedHosts,redirects:redirects-1}));
      }
      resolve({res,url:target.href});
    });
    req.setTimeout(TIMEOUT,()=>req.destroy(new PlaylistError('PLAYLIST_TIMEOUT','解析超时，请稍后重试')));
    req.on('error',error=>reject(error instanceof PlaylistError?error:new PlaylistError('PLAYLIST_NETWORK','暂时无法访问音乐平台')));
    if(body!==null)req.write(body);
    req.end();
  });
}
function readJson(url,options){
  return request(url,options).then(({res})=>new Promise((resolve,reject)=>{
    if(res.statusCode!==200){res.resume();return reject(new PlaylistError('PLAYLIST_HTTP','音乐平台接口返回 '+res.statusCode));}
    const chunks=[];let size=0;
    res.on('data',chunk=>{
      size+=chunk.length;
      if(size>MAX_BODY){res.destroy();reject(new PlaylistError('PLAYLIST_TOO_LARGE','歌单数据过大'));}else chunks.push(chunk);
    });
    res.on('end',()=>{try{resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));}catch(_){reject(new PlaylistError('PLAYLIST_FORMAT','音乐平台返回格式异常'));}});
    res.on('error',()=>reject(new PlaylistError('PLAYLIST_NETWORK','暂时无法访问音乐平台')));
  }));
}
function follow(url,allowedHosts){
  return request(url,{allowedHosts}).then(({res,url:final})=>{res.resume();return final;});
}
function sharedLink(link,hosts){
  return link.kind==='short'?follow(link.url,hosts).then(final=>Music.playlistLink(final)):Promise.resolve(link);
}
async function resolveNetease(link){
  const resolved=await sharedLink(link,NETEASE_HOSTS);
  if(!resolved||resolved.provider!=='netease'||!resolved.id)throw new PlaylistError('PLAYLIST_LINK','没有从链接中找到歌单，请使用歌单分享链接');
  const detail=await readJson(NETEASE_DETAIL.replace('%s',resolved.id),{headers:NETEASE_HEADERS,allowedHosts:NETEASE_HOSTS});
  if(!detail||detail.code!==200||!detail.playlist)throw new PlaylistError('PLAYLIST_NOT_FOUND','歌单不存在，或不是公开歌单');
  const playlist=detail.playlist;
  const ids=(Array.isArray(playlist.trackIds)?playlist.trackIds:[])
    .map(track=>track&&track.id)
    .filter(id=>Number.isInteger(id)&&id>0)
    .slice(0,MAX_SONGS);
  const songs=[];
  for(let offset=0;offset<ids.length;offset+=100){
    const part=ids.slice(offset,offset+100);
    const data=await readJson(NETEASE_SONGS.replace('%s',encodeURIComponent(JSON.stringify(part))),{headers:NETEASE_HEADERS,allowedHosts:NETEASE_HOSTS});
    const found=new Map(((data&&Array.isArray(data.songs))?data.songs:[]).map(song=>[song.id,song]));
    for(const id of part){
      const song=found.get(id);
      if(!song||!song.name)continue;
      const artist=(song.artists||song.ar||[]).map(item=>item&&item.name).filter(Boolean).join('/');
      if(artist)songs.push({title:song.name,artist});
    }
  }
  const total=Number(playlist.trackCount)||ids.length;
  return {name:String(playlist.name||'').slice(0,80),total,songs};
}
async function resolveQQ(link){
  const resolved=await sharedLink(link,QQ_HOSTS);
  if(!resolved||resolved.provider!=='qq'||!resolved.id)throw new PlaylistError('PLAYLIST_LINK','没有从链接中找到歌单，请使用歌单分享链接');
  const data=await readJson(QQ_DETAIL.replace('%s',resolved.id),{headers:QQ_HEADERS,allowedHosts:QQ_HOSTS});
  const cd=data&&Array.isArray(data.cdlist)?data.cdlist[0]:null;
  if(!cd)throw new PlaylistError('PLAYLIST_NOT_FOUND','歌单不存在，或不是公开歌单');
  const songs=(Array.isArray(cd.songlist)?cd.songlist:[]).slice(0,MAX_SONGS)
    .map(song=>({title:song.songname,artist:(song.singer||[]).map(item=>item&&item.name).filter(Boolean).join('/')}))
    .filter(song=>song.title&&song.artist);
  const total=Number(cd.songnum)||songs.length;
  return {name:String(cd.dissname||'').slice(0,80),total,songs};
}
async function resolveQishui(link){
  const resolved=await sharedLink(link,QISHUI_HOSTS);
  if(!resolved||resolved.provider!=='qishui'||!resolved.id)throw new PlaylistError('PLAYLIST_LINK','没有从链接中找到歌单，请使用歌单分享链接');
  const songs=[];
  let cursor='', name='', total=0;
  for(let page=0;page<20&&songs.length<MAX_SONGS;page++){
    const payload={playlist_id:resolved.id,count:100};
    if(cursor)payload.cursor=cursor;
    const data=await readJson(QISHUI_DETAIL,{method:'POST',body:JSON.stringify(payload),headers:QISHUI_HEADERS,allowedHosts:QISHUI_API_HOSTS});
    const playlist=data&&data.playlist;
    if(!playlist)throw new PlaylistError('PLAYLIST_NOT_FOUND','歌单不存在，或不是公开歌单');
    if(!name)name=String(playlist.title||'').slice(0,80);
    total=Number(playlist.count_tracks)||total;
    const items=Array.isArray(data.media_resources)?data.media_resources:[];
    for(const item of items){
      const track=item&&item.entity&&item.entity.track_wrapper&&item.entity.track_wrapper.track;
      if(!track||!track.name)continue;
      const artist=(track.artists||[]).map(a=>a&&a.name).filter(Boolean).join('/');
      if(artist)songs.push({title:track.name,artist});
      if(songs.length>=MAX_SONGS)break;
    }
    const next=String(data.next_cursor||'');
    if(items.length<100||!next||next===cursor)break;
    cursor=next;
    if(total&&Number(next)>=total)break;
  }
  return {name,total:total||songs.length,songs};
}
async function resolvePlaylist(value){
  const text=String(value||'').trim().slice(0,2048);
  const link=Music.playlistLink(text);
  if(!link)throw new PlaylistError('PLAYLIST_LINK','请粘贴网易云、QQ 音乐或汽水音乐的公开歌单链接');
  const result=link.provider==='netease'?await resolveNetease(link):link.provider==='qq'?await resolveQQ(link):await resolveQishui(link);
  if(!result.songs.length)throw new PlaylistError('PLAYLIST_EMPTY','这个歌单里没有可导入的歌曲');
  return {provider:link.provider,label:link.label,name:result.name,total:result.total,songs:result.songs.slice(0,MAX_SONGS),truncated:result.total>MAX_SONGS};
}
module.exports={PlaylistError,resolvePlaylist};
