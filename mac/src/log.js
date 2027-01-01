'use strict';
// Console + logs/padlink.log (rotated at 1 MB). Lines are kept and retried while another program holds the file.
const fs=require('fs'),path=require('path');
const dir=path.join(__dirname,'..','logs'),file=path.join(dir,'padlink.log');
fs.mkdirSync(dir,{recursive:true});
let left='',t=null;
const flush=()=>{t=null;if(!left)return;try{if(fs.existsSync(file)&&fs.statSync(file).size>1e6)fs.renameSync(file,file+'.old')}catch(e){}
  try{fs.appendFileSync(file,left);left=''}catch(e){left=left.slice(-20000);t=setTimeout(flush,500);t.unref()}};
module.exports=s=>{const l=new Date().toLocaleString('sv')+' '+s;console.log(l);left+=l+'\n';if(!t)flush()};
