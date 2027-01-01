'use strict';
// Puts the iPad page together: link to the Mac, code, icons and the chosen theme.
const fs=require('fs'),path=require('path'),wifi=require('./wifi'),IPAD=f=>fs.readFileSync(path.join(__dirname,'ipad',f),'utf8');
const CODE=IPAD('page.js').replace('MODES_JS',()=>IPAD('modes.js')).replace('HOME_JS',()=>IPAD('home.js')).replace('ICON_SET',()=>IPAD('icons.json').trim());
// overWifi: the running WebSocket stays; otherwise USB takes over from it
module.exports=(nonce,theme,overWifi)=>wifi.linkJs(wifi.info())+(overWifi?'':'\nPL.usb();')+'\n'+CODE.replaceAll('NONCE',()=>"'"+nonce+"'").replace('THEME',()=>JSON.stringify(theme));
