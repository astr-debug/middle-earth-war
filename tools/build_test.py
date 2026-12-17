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
s=s.replace('</body>',badge+'</body>',1)
s=s.replace('<title>','<title>[ТЕСТ] ',1)
import os; os.makedirs('/home/claude/middle-earth-war/test',exist_ok=True)
open('/home/claude/middle-earth-war/test/index.html','w',encoding='utf-8').write(s)
print('ok',len(s))
