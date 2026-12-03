import fs from 'node:fs';
import path from 'node:path';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { createSweetApp } from './app.js';
import { NodeSqliteAdapter } from './storage-node.js';
import { ensureVapidKeys, sendWebPushNotification } from './webpush.js';

const storage = new NodeSqliteAdapter();
await storage.ensureInitialized();
await ensureVapidKeys(storage);

const app = createSweetApp({
  getStorage: () => storage,
  notifyPartner: async (s, role, payload) => {
    await sendWebPushNotification(s, role, payload);
  }
});

// Serve built client static files in production / standalone mode
const distClientDir = path.resolve(process.cwd(), 'dist', 'client');
const publicDir = path.resolve(process.cwd(), 'public');

if (fs.existsSync(distClientDir)) {
  app.use('/*', serveStatic({ root: './dist/client' }));
  app.get('*', (c) => {
    const indexHtml = path.join(distClientDir, 'index.html');
    if (fs.existsSync(indexHtml)) {
      return c.html(fs.readFileSync(indexHtml, 'utf-8'));
    }
    return c.notFound();
  });
} else if (fs.existsSync(publicDir)) {
  app.use('/*', serveStatic({ root: './public' }));
}

const port = Number(process.env.PORT || 5200);
serve({
  fetch: app.fetch,
  port,
  hostname: '0.0.0.0'
});

console.log(`\n✨ Sweet 小屋服务端已启动：`);
console.log(`   本机访问：http://localhost:${port}`);
console.log(`   默认恋爱暗号：520（可在「小屋设置」中随时修改）\n`);
