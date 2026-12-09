# BaanPhak Resort & Villa — V.001 (Cloudflare Full-Stack)

โปรเจกต์ระบบจองบ้านพัก พร้อมระบบล็อกอินแยก **ลูกค้า (Customer)** และ **พนักงาน (Staff)** และระบบแชทคล้าย LINE (ข้อความ, รูปภาพ, โทรเสียง, วิดีโอคอลผ่าน WebRTC) สำหรับติดตั้งบน **Cloudflare Workers + D1 + R2 + Durable Objects**

## โครงสร้างไฟล์
- `wrangler.toml` — ตั้งค่า Cloudflare Worker, Static Assets, D1, R2 และ Durable Objects
- `schema.sql` — สคีมาฐานข้อมูล D1 (`users`, `villas`, `bookings`, `messages`)
- `src/worker.ts` — API แยกสิทธิ์ลูกค้า/พนักงาน, อัปโหลดรูปลง R2, และ `ChatRoom` Durable Object สำหรับ WebSocket + WebRTC Signaling
- `public/index.html` — หน้าเว็บแอป V.001

## วิธี Deploy ขึ้น Cloudflare
1. ติดตั้ง Wrangler CLI และล็อกอิน:
   ```bash
   npm install -g wrangler
   wrangler login
   ```
2. สร้างฐานข้อมูล D1 และนำ `database_id` ไปใส่ใน `wrangler.toml`:
   ```bash
   wrangler d1 create baanphak-db
   wrangler d1 execute baanphak-db --file=./schema.sql
   ```
3. สร้าง R2 Bucket สำหรับเก็บรูปภาพในแชท:
   ```bash
   wrangler r2 bucket create baanphak-chat-media
   ```
4. Deploy ขึ้น Cloudflare:
   ```bash
   wrangler deploy
   ```
