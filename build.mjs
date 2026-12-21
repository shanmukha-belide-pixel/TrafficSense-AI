import fs from 'node:fs'
import {execFileSync} from 'node:child_process'
const zip='public/TrafficSense-AI.zip'
fs.rmSync(zip,{force:true})
execFileSync('zip',['-q','-r',zip,'cloudflare.mjs','schema.mjs','wrangler.jsonc','.gitignore','README.md','package.json','requirements.txt','build.mjs','worker.mjs','backend','drizzle','tests.mjs','check.mjs','data-tests.mjs','street-tests.mjs','real-tests.mjs','public',...(fs.existsSync('LICENSE')?['LICENSE']:[]),'-x','*.zip','*__pycache__*','*.pyc','*.db'])
const types={webp:'image/webp',js:'text/javascript; charset=utf-8',html:'text/html; charset=utf-8',css:'text/css; charset=utf-8',woff2:'font/woff2',svg:'image/svg+xml',txt:'text/plain; charset=utf-8'}
let assets={}
// The source download belongs to the static site, never to the Worker module.
for(const f of fs.readdirSync('public')){
 if(f.toLowerCase().endsWith('.zip'))continue
 const type=types[f.split('.').pop()]
 if(!type)throw new Error('Unsupported public asset '+f)
 assets['/'+f]=[type,fs.readFileSync('public/'+f).toString('base64')]
}
let code=fs.readFileSync('public/profiles.js','utf8').replaceAll('export ','')+'\n'+fs.readFileSync('public/road-data.js','utf8').replaceAll('export ','')+'\n'+fs.readFileSync('public/observations.js','utf8').replaceAll('export ','')+'\n'+fs.readFileSync('public/regions.js','utf8').replaceAll('export ','')+'\nconst assets='+JSON.stringify(assets)+'\n'+fs.readFileSync('worker.mjs','utf8').split('\n').slice(4).join('\n')
fs.mkdirSync('dist/server',{recursive:true})
fs.writeFileSync('dist/server/index.js',code)
