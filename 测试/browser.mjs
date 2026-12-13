import {createRequire} from 'node:module';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath} from 'node:url';
const require = createRequire(import.meta.url);
const {chromium} = require(require.resolve('playwright', {paths:[process.cwd(), path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node')]}));
export const root = fileURLToPath(new URL('../', import.meta.url));
const extension = path.join(root, '浏览器扩展');
export async function launch(kind) {
  const executablePath=kind==='edge'?'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe':'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const ctx=await chromium.launchPersistentContext('', {
    executablePath, headless:true, viewport:{width:1440,height:900},locale:'zh-CN',
    ignoreDefaultArgs:['--disable-extensions'],
    args:['--enable-unsafe-extension-debugging','--disable-background-networking','--disable-sync','--no-first-run']
  });
  const page=ctx.pages()[0]||await ctx.newPage();
  try{
    const dev=await ctx.browser().newBrowserCDPSession();
    const {id}=await dev.send('Extensions.loadUnpacked',{path:extension});
    console.log(kind,'Loaded',id);
    return {ctx,dev,page,id};
  }catch(e){await ctx.close();throw e}
}

