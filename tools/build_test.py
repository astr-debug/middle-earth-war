# Тестовая версия: /test/ на том же сайте. Свои сохранения, свои онлайн-комнаты, значок ТЕСТ.
import sys
src='/home/claude/site/igra.html'
s=open(src,encoding='utf-8').read()
head='''<html lang="ru"><head>
<base href="../">
<script>(function(){var P='test:',S=Storage.prototype,g=S.getItem,st=S.setItem,r=S.removeItem;
S.getItem=function(k){return g.call(this,P+k)};S.setItem=function(k,v){return st.call(this,P+k,v)};S.removeItem=function(k){return r.call(this,P+k)};})();</script>'''
assert s.count('<html lang="ru"><head>')==1
s=s.replace('<html lang="ru"><head>',head,1)
a="const PEER_PREFIX='me-war-ring-';"; assert a in s; s=s.replace(a,"const PEER_PREFIX='me-war-test-';",1)
a="this.room=o.room"; assert a in s; s=s.replace(a,"this.room='test-'+o.room",1)
badge='<div id="testbadge" style="position:fixed;left:50%;top:6px;transform:translateX(-50%);z-index:99999;background:#c0392b;color:#fff;font:bold 13px sans-serif;padding:3px 12px;border-radius:10px;pointer-events:none;opacity:.9">ТЕСТОВАЯ ВЕРСИЯ</div>'
assert s.count('</body>')==1
gate='<div id="devgate" style="position:fixed;inset:0;z-index:100000;background:#0d0a07;display:flex;align-items:center;justify-content:center;font-family:serif;color:#f1e3c8"><div style="text-align:center"><h2 style="color:#e8c36a">Тестовая версия — только для разработчиков</h2><p>Введите пароль</p><input id="devpw" type="password" style="font-size:18px;padding:6px 10px;border-radius:8px;border:1px solid #7a5530;background:#1c140c;color:#fff"> <button id="devgo" style="font-size:16px;padding:6px 14px;border-radius:8px">Войти</button><p id="deverr" style="color:#ff6a5a;min-height:1em"></p></div></div>\n<script>(function(){var H=\'280dc6164a8f9d5d5f13f7b18510870b0cb842b9f409c0fdc22d050760584f4a\',k=\'dev_ok\';function ok(){var g=document.getElementById(\'devgate\');if(g)g.remove();}\nif(localStorage.getItem(k)===H){ok();return;}\nasync function go(){var v=document.getElementById(\'devpw\').value;var b=await crypto.subtle.digest(\'SHA-256\',new TextEncoder().encode(v));var h=[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,\'0\')).join(\'\');if(h===H){localStorage.setItem(k,H);ok();}else document.getElementById(\'deverr\').textContent=\'Неверный пароль\';}\ndocument.getElementById(\'devgo\').onclick=go;document.getElementById(\'devpw\').onkeydown=function(e){if(e.key===\'Enter\')go();};})();</script>'
s=s.replace('</body>',badge+gate+'</body>',1)
s=s.replace('<title>','<title>[ТЕСТ] ',1)
import os; os.makedirs('/home/claude/middle-earth-war/test',exist_ok=True)
open('/home/claude/middle-earth-war/test/index.html','w',encoding='utf-8').write(s)
print('ok',len(s))
