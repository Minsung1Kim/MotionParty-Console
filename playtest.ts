import { fork, spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';

const fast = process.argv.includes('--fast') || process.env.FAST === '1';
const server = fork('server.ts', [], {
  execArgv: ['--import', 'tsx'],
  env: { ...process.env, PORT: '3000', NODE_ENV: fast ? 'production' : 'development' },
});
let tunnel: ChildProcess | undefined;
let publishedUrl: string | undefined;
let stopping = false;

function stop(code: number) {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  server.kill();
  tunnel?.kill();
  if (publishedUrl && fs.existsSync('.tunnel_url') && fs.readFileSync('.tunnel_url', 'utf8') === publishedUrl) {
    fs.rmSync('.tunnel_url', { force: true });
  }
}

function monitor(child: ChildProcess, label: string) {
  child.once('error', error => {
    console.error(label + ': ' + error.message);
    stop(1);
  });
  child.once('exit', code => stop(code ?? 1));
}

monitor(server, 'Game server');
process.once('SIGINT', () => stop(0));
process.once('SIGTERM', () => stop(0));

// Wait for our own listener before exposing anything on port 3000.
server.once('message', message => {
  if (stopping || message !== 'listening') return;
  fs.rmSync('.tunnel_url', { force: true });
  tunnel = spawn('cloudflared', ['tunnel', '--url', 'http://127.0.0.1:3000', '--protocol', 'http2', '--no-autoupdate'],
    { stdio: ['ignore', 'pipe', 'pipe'] });
  monitor(tunnel, 'Cloudflare tunnel (install cloudflared to use HTTPS playtests)');
  let buffer = '';
  function readOutput(chunk: Buffer) {
    process.stderr.write(chunk);
    if (publishedUrl || stopping) return;
    buffer = (buffer + chunk.toString()).slice(-8192);
    const match = buffer.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com\b/i);
    if (!match) return;
    publishedUrl = match[0];
    fs.writeFileSync('.tunnel_url', publishedUrl, { mode: 0o600 });
    console.log('Controller link: ' + publishedUrl + '/play');
  }
  tunnel.stdout?.on('data', readOutput);
  tunnel.stderr?.on('data', readOutput);
});
