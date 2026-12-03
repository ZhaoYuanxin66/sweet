import { createSweetApp } from './app.js';
import { CloudflareD1R2Adapter, type CloudflareEnv } from './storage-cf.js';
import { ensureVapidKeys, sendWebPushNotification } from './webpush.js';

export default {
  async fetch(request: Request, env: CloudflareEnv, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/media/')) {
      const storage = new CloudflareD1R2Adapter(env);
      await storage.ensureInitialized();
      if (url.pathname.startsWith('/api/')) {
        await ensureVapidKeys(storage);
      }
      const app = createSweetApp({
        getStorage: () => storage,
        notifyPartner: async (s, role, payload) => {
          await sendWebPushNotification(s, role, payload);
        }
      });
      return app.fetch(request, env, ctx);
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }
    return new Response('Not Found', { status: 404 });
  }
};
