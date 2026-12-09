// Lokal ishlab chiqish: server (node --watch) va klient (Vite) birga ishga tushadi. Ctrl+C ikkalasini ham to'xtatadi.
import { spawn } from 'node:child_process';

const win = process.platform === 'win32';
const npm = win ? 'npm.cmd' : 'npm';
const procs = [
  ['server', ['run', 'dev', '--prefix', 'server'], '\x1b[34m'],
  ['client', ['run', 'dev', '--prefix', 'client'], '\x1b[32m'],
].map(([name, args, color]) => {
  // Har biri alohida jarayonlar guruhida: to'xtatganda npm ichidagi node/vite ham to'xtaydi
  const p = spawn(npm, args, { stdio: ['ignore', 'pipe', 'pipe'], shell: win, detached: !win });
  const tag = `${color}[${name}]\x1b[0m `;
  for (const s of [p.stdout, p.stderr]) {
    let rest = '';
    s.on('data', (d) => {
      const lines = (rest + d).split('\n');
      rest = lines.pop();
      for (const l of lines) process.stdout.write(tag + l + '\n');
    });
  }
  p.on('exit', (code) => {
    console.log(`${tag}to'xtadi (${code})`);
    stop();
  });
  return p;
});

let stopping = false;
function stop() {
  if (stopping) return;
  stopping = true;
  for (const p of procs) {
    if (p.exitCode !== null) continue;
    try {
      if (win) p.kill();
      else process.kill(-p.pid, 'SIGTERM');
    } catch {
      /* allaqachon to'xtagan */
    }
  }
}
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
