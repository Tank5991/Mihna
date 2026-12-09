// BaanPhak V.002 — Cloudflare Worker + D1 + R2 + Durable Objects (WebSocket Chat, WebRTC Signaling & Villa Photo Upload)
export interface Env {
  DB: D1Database;
  CHAT_MEDIA: R2Bucket;
  CHAT_ROOMS: DurableObjectNamespace;
}

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET,POST,PATCH,OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type,Authorization',
    },
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === 'OPTIONS') return json({ ok: true });

    // 1. Separate Customer & Staff Login / Register
    if (url.pathname === '/api/auth/login' && request.method === 'POST') {
      const { role, identifier, displayName } = await request.json() as any;
      if (!['customer', 'staff'].includes(role) || !identifier) {
        return json({ error: 'Invalid role or identifier' }, 400);
      }
      let user = await env.DB.prepare('SELECT id, role, identifier, display_name FROM users WHERE identifier = ? AND role = ?')
        .bind(identifier, role)
        .first();
      if (!user) {
        const id = `${role}-${crypto.randomUUID().slice(0, 8)}`;
        const name = displayName || identifier;
        await env.DB.prepare('INSERT INTO users (id, role, identifier, display_name, password_hash) VALUES (?, ?, ?, ?, ?)')
          .bind(id, role, identifier, name, 'hashed_v002')
          .run();
        user = { id, role, identifier, display_name: name };
      }
      return json({ ok: true, user });
    }

    // 2. Villas Management & Photo Upload to R2 (V.002)
    if (url.pathname === '/api/villas' && request.method === 'GET') {
      const { results } = await env.DB.prepare('SELECT * FROM villas ORDER BY created_at DESC').all();
      return json({ villas: results });
    }

    if (url.pathname === '/api/villas' && request.method === 'POST') {
      const body = await request.json() as any;
      const id = `v-${crypto.randomUUID().slice(0, 8)}`;
      await env.DB.prepare(
        'INSERT INTO villas (id, name, category, price, max_guests, zone, amenities, image_url, available) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)'
      ).bind(id, body.name, body.category, body.price, body.maxGuests, body.zone, JSON.stringify(body.amenities || []), body.imageUrl).run();
      return json({ ok: true, id }, 201);
    }

    if (url.pathname.startsWith('/api/villas/') && request.method === 'PATCH') {
      const id = url.pathname.split('/').pop();
      const body = await request.json() as any;
      await env.DB.prepare(
        'UPDATE villas SET name = COALESCE(?, name), category = COALESCE(?, category), price = COALESCE(?, price), max_guests = COALESCE(?, max_guests), zone = COALESCE(?, zone), image_url = COALESCE(?, image_url), available = COALESCE(?, available) WHERE id = ?'
      ).bind(body.name ?? null, body.category ?? null, body.price ?? null, body.maxGuests ?? null, body.zone ?? null, body.imageUrl ?? null, body.available ?? null, id).run();
      return json({ ok: true });
    }

    if ((url.pathname === '/api/villas/upload' || url.pathname === '/api/chat/upload') && request.method === 'POST') {
      const form = await request.formData();
      const file = form.get('file') as File | null;
      if (!file) return json({ error: 'Missing file' }, 400);
      const prefix = url.pathname.includes('villas') ? 'villas' : 'chat';
      const key = `${prefix}/${Date.now()}-${file.name}`;
      await env.CHAT_MEDIA.put(key, await file.arrayBuffer(), {
        httpMetadata: { contentType: file.type },
      });
      return json({ ok: true, url: `/api/media/${encodeURIComponent(key)}` });
    }

    if (url.pathname.startsWith('/api/media/') || url.pathname.startsWith('/api/chat/media/')) {
      const key = decodeURIComponent(url.pathname.replace(/^\/api\/(chat\/)?media\//, ''));
      const obj = await env.CHAT_MEDIA.get(key);
      if (!obj) return new Response('Not found', { status: 404 });
      return new Response(obj.body, {
        headers: { 'Content-Type': obj.httpMetadata?.contentType || 'application/octet-stream' },
      });
    }

    // 3. Bookings API
    if (url.pathname === '/api/bookings' && request.method === 'GET') {
      const { results } = await env.DB.prepare('SELECT * FROM bookings ORDER BY created_at DESC').all();
      return json({ bookings: results });
    }

    if (url.pathname === '/api/bookings' && request.method === 'POST') {
      const body = await request.json() as any;
      const id = `BK-${Date.now().toString().slice(-6)}`;
      await env.DB.prepare(
        'INSERT INTO bookings (id, villa_id, customer_id, phone, check_in, check_out, guests, total, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
      ).bind(id, body.villaId, body.customerId, body.phone, body.checkIn, body.checkOut, body.guests, body.total, body.note || '').run();
      return json({ ok: true, id }, 201);
    }

    if (url.pathname.startsWith('/api/bookings/') && request.method === 'PATCH') {
      const id = url.pathname.split('/').pop();
      const { status } = await request.json() as any;
      await env.DB.prepare('UPDATE bookings SET status = ? WHERE id = ?').bind(status, id).run();
      return json({ ok: true });
    }

    // 4. Durable Object WebSocket for Real-time Chat & WebRTC Signaling (Voice/Video Call)
    if (url.pathname.startsWith('/ws/room/')) {
      const roomId = url.pathname.replace('/ws/room/', '');
      const stub = env.CHAT_ROOMS.get(env.CHAT_ROOMS.idFromName(roomId));
      return stub.fetch(request);
    }

    return new Response('Not Found', { status: 404 });
  },
};

export class ChatRoom {
  state: DurableObjectState;
  sessions: Set<WebSocket> = new Set();

  constructor(state: DurableObjectState) {
    this.state = state;
  }

  async fetch(request: Request): Promise<Response> {
    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response('Expected WebSocket', { status: 426 });
    }
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    server.accept();
    this.sessions.add(server);

    server.addEventListener('message', (event) => {
      for (const peer of this.sessions) {
        if (peer !== server && peer.readyState === WebSocket.OPEN) {
          peer.send(event.data);
        }
      }
    });

    server.addEventListener('close', () => {
      this.sessions.delete(server);
    });

    return new Response(null, { status: 101, webSocket: client });
  }
}
