import { spawn } from 'node:child_process';

const isWin = process.platform === 'win32';
const cmd = isWin ? 'npx.cmd' : 'npx';

const server = spawn(cmd, ['tsx', 'watch', 'src/server/node-entry.ts'], {
  stdio: 'inherit',
  env: { ...process.env, PORT: '5201' }
});

const client = spawn(cmd, ['vite'], {
  stdio: 'inherit',
  env: { ...process.env }
});

const shutdown = () => {
  server.kill();
  client.kill();
  process.exit(0);
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
