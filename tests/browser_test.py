from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from threading import Thread
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright
import os,json
ROOT=Path(__file__).resolve().parents[1]
class Server(BaseHTTPRequestHandler):
 def do_GET(self):
  p=self.server.server_port
  body='OK' if self.path=='/probe' else '<h1>Destination</h1>' if self.path=='/destination' else f'''<!doctype html><title>Fixture</title><button id="unwanted" onclick="window.open('http://other.test:{p}/destination','_blank')">Popup</button><button id="same" onclick="window.open('/destination','_blank')">Same</button><button id="empty" onclick="window.open('','_blank')">Empty</button><a id="direct" href="http://other.test:{p}/destination" target="_blank">Direct</a><a id="ad" href="http://doubleclick.net:{p}/destination" target="_blank">Ad</a><a id="normal" href="/destination">Normal</a><button id="redirect" onclick="location.href='http://other.test:{p}/destination'">Redirect</button><ins class="adsbygoogle" style="display:block;width:80px;height:80px">Ad</ins><div id="content">Normal content</div>'''
  self.send_response(200);self.send_header('Content-Type','text/html');self.send_header('Access-Control-Allow-Origin','*');self.end_headers();self.wfile.write(body.encode())
 def log_message(self,*args):pass
server=ThreadingHTTPServer(('127.0.0.1',0),Server);Thread(target=server.serve_forever,daemon=True).start()
p=server.server_port;origin=f'http://site.test:{p}/';other=f'http://other.test:{p}/';ad=f'http://doubleclick.net:{p}/';results=[]
def must(x,msg='assertion failed'):
 if not x:raise AssertionError(msg)
def check(name,fn):
 try:fn();results.append((name,'PASS'));print('PASS',name,flush=True)
 except Exception as e:results.append((name,'FAIL: '+str(e)));print('FAIL',name,str(e),flush=True)
with TemporaryDirectory() as profile,sync_playwright() as pw:
 ctx=pw.chromium.launch_persistent_context(profile,executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),headless=True,args=[f'--disable-extensions-except={ROOT}',f'--load-extension={ROOT}','--no-sandbox','--no-proxy-server','--host-resolver-rules=MAP site.test 127.0.0.1, MAP other.test 127.0.0.1, MAP doubleclick.net 127.0.0.1','--disable-features=HttpsUpgrades'],ignore_default_args=['--disable-extensions'])
 worker=ctx.service_workers[0] if ctx.service_workers else ctx.wait_for_event('serviceworker',timeout=10000)
 ext=worker.url.split('/')[2];opt=ctx.new_page();opt.goto(f'chrome-extension://{ext}/options.html');opt.wait_for_function("document.getElementById('diagnostics').textContent.includes('aktivt')",timeout=10000)
 def api(m):
  r=opt.evaluate('(m)=>chrome.runtime.sendMessage(m)',m);must(r['ok'],str(r));return r
 def site(domain,list,add=True):return api({'type':'site','list':list,'domain':domain,'add':add})
 def patch(**kw):return api({'type':'patch','patch':kw})
 page=ctx.new_page();page.set_default_timeout(3000);page.goto(origin)
 def reload():page.goto(origin)
 def blocked(sel):
  n=len(ctx.pages);page.click(sel);page.wait_for_timeout(200);must(len(ctx.pages)==n,'Unexpected popup')
 def allowed(sel):
  with page.expect_popup(timeout=2500) as info:page.click(sel)
  new=info.value;new.wait_for_load_state();new.close()
 def fetch(url):return page.evaluate('(url)=>fetch(url).then(r=>r.text()).catch(()=>"BLOCKED")',url)
 check('Manifest, worker, DNR, registered scripts',lambda:must(set(api({'type':'get'})['scripts'])=={'popup-guard','cosmetic-filter'} and 'starter' in api({'type':'get'})['rulesets']))
 check('Normal cross-site request allowed',lambda:must(fetch(other+'probe')=='OK'))
 check('Known ad request blocked by Chromium',lambda:must(fetch(ad+'probe')=='BLOCKED'))
 check('Known ad link stopped before new tab',lambda:blocked('#ad'))
 check('Unwanted script popup blocked on real click',lambda:blocked('#unwanted'))
 check('Empty script popup blocked',lambda:blocked('#empty'))
 def delayed():
  n=len(ctx.pages);page.evaluate("setTimeout(()=>window.open('http://other.test:'+location.port+'/destination','_blank'),50)");page.wait_for_timeout(250);must(len(ctx.pages)==n)
 check('Delayed unsolicited cross-site popup blocked',delayed)
 check('Legitimate same-origin popup allowed',lambda:allowed('#same'))
 check('Legitimate explicit cross-site link allowed',lambda:allowed('#direct'))
 check('Ad hidden, ordinary content visible',lambda:must(page.locator('ins').is_hidden() and page.locator('#content').is_visible()))
 def normal():page.click('#normal');page.wait_for_url('**/destination');reload()
 check('Ordinary same-site navigation works',normal)
 def strict():
  site('site.test','locked');reload();page.click('#redirect',no_wait_after=True);page.wait_for_timeout(400);must(page.url!=other+'destination' or not page.locator('h1').count(),'Destination loaded');site('site.test','locked',False);reload()
 check('Strict site lock blocks cross-site redirect',strict)
 def custom():
  site('other.test','blocked');reload();must(fetch(other+'probe')=='BLOCKED');site('other.test','blocked',False);must(fetch(other+'probe')=='OK')
 check('Custom domain rule adds and removes',custom)
 def pause():
  site('site.test','paused');reload();must(fetch(ad+'probe')=='OK');must(page.locator('ins').is_visible());allowed('#unwanted');site('site.test','paused',False);reload();blocked('#unwanted')
 check('Site pause and resume across three layers',pause)
 def disable():
  patch(enabled=False);reload();must(fetch(ad+'probe')=='OK');must(page.locator('ins').is_visible());allowed('#unwanted');patch(enabled=True);reload();must(fetch(ad+'probe')=='BLOCKED');blocked('#unwanted')
 check('Master switch disables and restores protection',disable)
 def ui():
  opt.locator('form[data-list=blocked] input').fill('other.test');opt.locator('form[data-list=blocked] button').click();opt.wait_for_function("document.querySelector('#blocked').textContent.includes('other.test')");opt.locator('#blocked button').click();opt.wait_for_function("!document.querySelector('#blocked').textContent.includes('other.test')")
 check('Options UI adds/removes domain',ui)
 def popupui():
  ui=ctx.new_page();ui.goto(f'chrome-extension://{ext}/popup.html');ui.wait_for_function("!document.getElementById('enabled').disabled");must(ui.locator('#enabled').is_checked());ui.close()
 check('Popup UI initializes',popupui)
 ctx.close()
server.shutdown();print(f'{sum(s=="PASS" for _,s in results)}/{len(results)} passed');(ROOT/'tests'/'results.json').write_text(json.dumps({'browser':'Chromium','tests':[{'name':n,'result':s} for n,s in results]},indent=2)+'\n');raise SystemExit(any(s!='PASS' for _,s in results))
