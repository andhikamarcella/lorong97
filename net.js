'use strict';

(function () {
  class LorongNet {
    constructor() {
      this.peer = null;
      this.bc = null;
      this.isHost = false;
      this.active = false;
      this.roomCode = '';
      this.myId = 'p-' + Math.random().toString(36).slice(2, 8);
      this.myName = 'PENYELIDIK';
      this.conns = new Map(); // peerId -> DataConnection
      this.hostConn = null;
      this.players = new Map(); // id -> { id, name, isHost }
      this.onStatus = () => {};
      this.onRoster = () => {};
      this.onPacket = () => {};
    }

    _clean() {
      if (this.peer) {
        try { this.peer.destroy(); } catch {}
        this.peer = null;
      }
      if (this.bc) {
        try { this.bc.close(); } catch {}
        this.bc = null;
      }
      this.conns.clear();
      this.hostConn = null;
      this.players.clear();
      this.active = false;
      this.isHost = false;
      this.roomCode = '';
    }

    leave() {
      if (this.active) {
        this._sendRaw({ t: 'leave', id: this.myId });
      }
      this._clean();
      this.onRoster([]);
      this.onStatus('Keluar dari ruang.');
    }

    host(name, onStatus, onRoster, onPacket) {
      this._clean();
      this.myName = (name || 'PENYELIDIK').trim().slice(0, 12).toUpperCase() || 'PENYELIDIK';
      this.onStatus = onStatus || (() => {});
      this.onRoster = onRoster || (() => {});
      this.onPacket = onPacket || (() => {});
      this.isHost = true;
      this.active = true;
      this.roomCode = String(1000 + ((Math.random() * 9000) | 0));
      this.players.set(this.myId, { id: this.myId, name: this.myName, isHost: true });
      this.onRoster(Array.from(this.players.values()));
      this.onStatus('Membuka ruang ' + this.roomCode + '...');

      this._setupBC(this.roomCode);

      if (typeof Peer !== 'undefined') {
        try {
          const peerId = 'lorong97-v1-' + this.roomCode;
          this.peer = new Peer(peerId, { debug: 0 });
          this.peer.on('open', () => {
            this.onStatus('Ruang siap! Bagikan kode ' + this.roomCode + ' ke teman.');
          });
          this.peer.on('connection', conn => {
            if (this.players.size >= 4) {
              conn.on('open', () => { conn.send({ t: 'full' }); conn.close(); });
              return;
            }
            this._wireHostConn(conn);
          });
          this.peer.on('error', () => {
            this.onStatus('Ruang ' + this.roomCode + ' aktif (mode lokal/terbatas; cek koneksi jika online).');
          });
        } catch {
          this.onStatus('Ruang ' + this.roomCode + ' aktif (mode tab lokal).');
        }
      } else {
        this.onStatus('Ruang ' + this.roomCode + ' aktif (mode tab lokal).');
      }
      return this.roomCode;
    }

    join(code, name, onStatus, onRoster, onPacket) {
      this._clean();
      const cleanCode = String(code || '').replace(/[^0-9A-Za-z]/g, '').slice(0, 6);
      if (!cleanCode) {
        onStatus && onStatus('Masukkan kode ruang 4 digit!');
        return;
      }
      this.myName = (name || 'PENYELIDIK').trim().slice(0, 12).toUpperCase() || 'PENYELIDIK';
      this.onStatus = onStatus || (() => {});
      this.onRoster = onRoster || (() => {});
      this.onPacket = onPacket || (() => {});
      this.isHost = false;
      this.active = true;
      this.roomCode = cleanCode;
      this.onStatus('Menghubungkan ke ruang ' + cleanCode + '...');

      this._setupBC(cleanCode);
      // Announce join over BroadcastChannel in case Host is in another tab
      this._bcSend({ t: 'hello', id: this.myId, name: this.myName });

      if (typeof Peer !== 'undefined') {
        try {
          this.peer = new Peer(undefined, { debug: 0 });
          this.peer.on('open', () => {
            const conn = this.peer.connect('lorong97-v1-' + cleanCode, { reliable: true });
            this.hostConn = conn;
            conn.on('open', () => {
              this.onStatus('Terhubung ke Host! Menunggu Host memulai misi...');
              conn.send({ t: 'hello', id: this.myId, name: this.myName });
            });
            conn.on('data', pkt => this._handleIncoming(pkt, conn));
            conn.on('close', () => {
              this.onStatus('Koneksi ke Host terputus.');
            });
            conn.on('error', () => {
              this.onStatus('Gagal terhubung via WebRTC. Pastikan kode benar.');
            });
          });
          this.peer.on('error', () => {
            this.onStatus('Menunggu koneksi ruang ' + cleanCode + '...');
          });
        } catch {
          this.onStatus('Menghubungkan via tab lokal...');
        }
      }
    }

    _wireHostConn(conn) {
      conn.on('data', pkt => {
        if (!pkt || typeof pkt !== 'object') return;
        if (pkt.t === 'hello') {
          conn._playerId = pkt.id;
          this.conns.set(pkt.id, conn);
          this.players.set(pkt.id, { id: pkt.id, name: pkt.name, isHost: false });
          this._broadcastRoster();
          this.onStatus(pkt.name + ' bergabung ke ruang!');
        } else {
          this._handleIncoming(pkt, conn);
          // Relay client packet to other clients
          this._relayFromHost(pkt, pkt.id);
        }
      });
      conn.on('close', () => {
        if (conn._playerId) {
          this.conns.delete(conn._playerId);
          this.players.delete(conn._playerId);
          this._broadcastRoster();
        }
      });
    }

    _setupBC(code) {
      if (typeof BroadcastChannel === 'undefined') return;
      this.bc = new BroadcastChannel('lorong97-bc-' + code);
      this.bc.onmessage = ev => {
        const pkt = ev.data;
        if (!pkt || pkt._sender === this.myId) return;
        if (this.isHost) {
          if (pkt.t === 'hello') {
            if (!this.players.has(pkt.id) && this.players.size < 4) {
              this.players.set(pkt.id, { id: pkt.id, name: pkt.name, isHost: false });
              this._broadcastRoster();
              this.onStatus(pkt.name + ' bergabung (Tab Lokal)!');
            }
            return;
          }
          if (pkt.t === 'leave') {
            this.players.delete(pkt.id);
            this._broadcastRoster();
            return;
          }
        }
        this._handleIncoming(pkt, null);
      };
    }

    _bcSend(pkt) {
      if (!this.bc) return;
      try {
        this.bc.postMessage(Object.assign({}, pkt, { _sender: this.myId }));
      } catch {}
    }

    _broadcastRoster() {
      const list = Array.from(this.players.values());
      this.onRoster(list);
      this._sendRaw({ t: 'roster', list });
    }

    _relayFromHost(pkt, excludeId) {
      this.conns.forEach((conn, id) => {
        if (id !== excludeId && conn.open) {
          try { conn.send(pkt); } catch {}
        }
      });
    }

    _sendRaw(pkt) {
      this._bcSend(pkt);
      if (this.isHost) {
        this.conns.forEach(conn => {
          if (conn.open) {
            try { conn.send(pkt); } catch {}
          }
        });
      } else if (this.hostConn && this.hostConn.open) {
        try { this.hostConn.send(pkt); } catch {}
      }
    }

    send(pkt) {
      if (!this.active) return;
      pkt.id = pkt.id || this.myId;
      this._sendRaw(pkt);
    }

    _handleIncoming(pkt) {
      if (!pkt || typeof pkt !== 'object') return;
      if (pkt.t === 'roster') {
        this.players.clear();
        (pkt.list || []).forEach(p => this.players.set(p.id, p));
        this.onRoster(pkt.list || []);
        if (!this.isHost) this.onStatus('Terhubung (' + (pkt.list || []).length + ' pemain). Menunggu Host...');
        return;
      }
      if (pkt.t === 'full') {
        this.onStatus('Ruang sudah penuh (maks 4 pemain).');
        this._clean();
        return;
      }
      if (pkt.t === 'leave' && pkt.id) {
        this.players.delete(pkt.id);
        this.onRoster(Array.from(this.players.values()));
      }
      this.onPacket(pkt);
    }
  }

  window.LorongNet = new LorongNet();
})();
