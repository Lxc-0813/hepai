'use strict';
const fs=require('node:fs');const path=require('node:path');
const base=path.resolve(__dirname,'..');
for(const target of ['shared/music.js','cloudfunctions/roomApi/music.js'])fs.copyFileSync(path.join(base,'miniprogram/utils/music.js'),path.join(base,target));
for(const target of ['miniprogram/utils/core.js','cloudfunctions/roomApi/core.js'])fs.copyFileSync(path.join(base,'shared/core.js'),path.join(base,target));
fs.copyFileSync(path.join(base,'miniprogram/utils/music.js'),path.join(base,'web/public/music.js'));
fs.copyFileSync(path.join(base,'shared/playlist.js'),path.join(base,'cloudfunctions/roomApi/playlist.js'));
process.stdout.write('PREPARE_OK\n');
