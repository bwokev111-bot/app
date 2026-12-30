import { execSync } from 'node:child_process';
for (const c of ['node -v', 'ffmpeg -version', 'magick -version', 'webpmux -version', 'ls /usr/share/fonts/truetype/dejavu']) {
  try { console.log('ADA    :', c, '->', execSync(c, { stdio: 'pipe' }).toString().split('\n')[0]); }
  catch { console.log('TIDAK  :', c); }
}
setInterval(() => {}, 60000);
