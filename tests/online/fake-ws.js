// Подменяет WebSocket к игровому серверу на канал к поддельному серверу (fake-server.html)
(() => {
  const ch = new BroadcastChannel('fake-ws');
  const socks = {};
  ch.onmessage = e => {
    const m = e.data,
      s = socks[m.cid];
    if (!s) return;
    if (m.k === 'msg' && s.onmessage) s.onmessage({ data: m.data });
    if (m.k === 'close') s._closed();
  };
  class FakeWS {
    constructor(url) {
      const u = new URL(url);
      this.cid = Math.random().toString(36).slice(2);
      this.readyState = 0;
      socks[this.cid] = this;
      ch.postMessage({
        k: 'open',
        cid: this.cid,
        room: (u.searchParams.get('test') === '1' ? 'test:' : 'main:') + u.searchParams.get('room'),
        tok: u.searchParams.get('tok')
      });
      setTimeout(() => {
        if (this.readyState === 0) {
          this.readyState = 1;
          this.onopen && this.onopen();
        }
      }, 5);
    }
    send(s) {
      if (this.readyState === 1) ch.postMessage({ k: 'msg', cid: this.cid, data: s });
    }
    close() {
      ch.postMessage({ k: 'close', cid: this.cid });
      this._closed();
    }
    _closed() {
      if (this.readyState === 3) return;
      this.readyState = 3;
      delete socks[this.cid];
      this.onclose && this.onclose();
    }
  }
  window.WebSocket = FakeWS;
  window.addEventListener('beforeunload', () => Object.values(socks).forEach(s => s.close()));
})();
