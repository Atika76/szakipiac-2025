/* Netlify can restore the previous dist directory. Build fresh before replacing it;
 * retain the old public output outside the source tree rather than deleting files. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
function build(root){
  root=fs.realpathSync(root);
  const out=path.join(root,'dist');
  if(fs.existsSync(out)&&(!fs.lstatSync(out).isDirectory()||fs.lstatSync(out).isSymbolicLink()))throw Error('dist must be a regular output directory');
  const staging=fs.mkdtempSync(path.join(path.dirname(root),'.sp360-netlify-'));
  const fresh=path.join(staging,'public'),previous=path.join(staging,'previous-public');
  cp.execFileSync(process.execPath,[path.join(root,'scripts/build-360.cjs'),fresh],{cwd:root,stdio:'inherit'});
  let moved=false;
  try{
    if(fs.existsSync(out)){fs.renameSync(out,previous);moved=true;}
    fs.renameSync(fresh,out);
  }catch(error){
    if(moved&&!fs.existsSync(out))fs.renameSync(previous,out);
    throw error;
  }
  console.log(JSON.stringify({publish:out,previous_output_preserved:moved}));
}
if(require.main===module)build(path.resolve(__dirname,'..'));
module.exports={build};
