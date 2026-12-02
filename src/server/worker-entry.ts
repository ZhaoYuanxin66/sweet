import { createSweetApp } from './app.js';
import { CloudflareD1R2Adapter, type CloudflareEnv } from './storage-cf.js';

export default {
  async fetch(request: Request, env: CloudflareEnv, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/media/')) {
      const storage = new CloudflareD1R2Adapter(env);
      const app = createSweetApp({
        getStorage: () => storage
      });
      return app.fetch(request, env, ctx);
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }
    return new Response('Not Found', { status: 404 });
  }
};
