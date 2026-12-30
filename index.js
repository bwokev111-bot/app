import makeWASocket, { useMultiFileAuthState, fetchLatestBaileysVersion, DisconnectReason, Browsers, downloadMediaMessage } from '@whiskeysockets/baileys';
import pino from 'pino';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, readFile, writeFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import readline from 'node:readline/promises';
import { readFileSync, writeFileSync, mkdtempSync, existsSync, rmSync } from 'node:fs';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
import { game, banner, MENU_GAME } from './game.js';
import { lain, mulaiJadwal, teksSambutan } from './lain.js';
import { baru, mulaiBaru } from './baru.js';

const exec = promisify(execFile);
const run = (c, a) => exec(c, a, { timeout: 90000 });
const DIRFONT = process.env.PREFIX ? `${process.env.PREFIX}/share/fonts/TTF` : '/usr/share/fonts/truetype/dejavu';
const TEBAL = `${DIRFONT}/DejaVuSans-Bold.ttf`, BIASA = `${DIRFONT}/DejaVuSans.ttf`;
const PACK = 'ELZZ BOT', AUTHOR = 'ELZZ';


const PANDUAN = `*Cara bikin stiker:*
1. Kirim foto/video dengan caption .s
2. Atau reply foto/video pakai .s

*Pakai tulisan (khusus foto):*
.s halo = tulisan di bawah
.s atas|bawah = tulisan atas dan bawah

Ketik .menu buat fitur lain.`;

const bersih = (t) => t.replace(/[%\\]/g, '').replace(/^[@\s]+/, '').slice(0, 100);

// ===== teks + emoji berwarna =====
const FILE_EMOJI = './emoji.ttf';
if (!existsSync(FILE_EMOJI)) {
  try {
    console.log('Mengunduh font emoji...');
    const r = await fetch('https://github.com/googlefonts/noto-emoji/raw/v2.047/fonts/NotoColorEmoji.ttf');
    if (!r.ok) throw new Error('HTTP ' + r.status);
    writeFileSync(FILE_EMOJI, Buffer.from(await r.arrayBuffer()));
  } catch (e) { console.log('Font emoji gagal diunduh:', e.message); }
}
GlobalFonts.registerFromPath(TEBAL, 'Tebal');
GlobalFonts.registerFromPath(BIASA, 'Biasa');
if (existsSync(FILE_EMOJI)) GlobalFonts.registerFromPath(FILE_EMOJI, 'Emoji');

const DIRTEKS = mkdtempSync(join(tmpdir(), 'teks-'));
const pemecah = new Intl.Segmenter();
let nomorTeks = 0;

const POLA_EMOJI = /\p{Emoji_Presentation}|\p{Regional_Indicator}|\uFE0F|\u20E3|(?![©®™])\p{Extended_Pictographic}/u;

function potong(teks) {
  const hasil = [];
  for (const { segment } of pemecah.segment(teks)) {
    const emoji = POLA_EMOJI.test(segment);
    const akhir = hasil[hasil.length - 1];
    if (akhir && akhir.emoji === emoji) akhir.isi += segment;
    else hasil.push({ emoji, isi: segment });
  }
  return hasil;
}

function lebarTeks(ctx, teks, ukuran, font) {
  return potong(teks).reduce((total, p) => {
    ctx.font = `${ukuran}px ${p.emoji ? 'Emoji' : font}`;
    return total + ctx.measureText(p.isi).width;
  }, 0);
}

function bungkus(ctx, teks, lebar, ukur) {
  const baris = [''];
  for (const kata of teks.split(/\s+/).filter(Boolean)) {
    const i = baris.length - 1;
    const coba = baris[i] ? `${baris[i]} ${kata}` : kata;
    if (ukur(coba) <= lebar) { baris[i] = coba; continue; }
    if (baris[i]) baris.push('');
    for (const { segment } of pemecah.segment(kata)) {
      const j = baris.length - 1;
      if (baris[j] && ukur(baris[j] + segment) > lebar) baris.push(segment);
      else baris[j] += segment;
    }
  }
  return baris;
}

function gambarTeks(teks, { w, h, warna, font, garis = false, kiri = false, latar }) {
  const c = createCanvas(w, h), ctx = c.getContext('2d');
  const tepi = 6;
  let ukuran = 120, baris;
  for (; ukuran >= 14; ukuran -= 4) {
    const ukur = (t) => lebarTeks(ctx, t, ukuran, font);
    baris = bungkus(ctx, teks, w - tepi * 2, ukur);
    const utuh = teks.split(/\s+/).every((t) => ukur(t) <= w - tepi * 2);
    if (baris.length * ukuran * 1.2 <= h && (utuh || ukuran <= 40)) break;
  }
  if (latar) { ctx.fillStyle = latar; ctx.fillRect(0, 0, w, h); }
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.lineJoin = 'round';
    baris.forEach((b, i) => {
    const y = h / 2 + (i - (baris.length - 1) / 2) * ukuran * 1.2;
    let x = kiri ? tepi : (w - lebarTeks(ctx, b, ukuran, font)) / 2;
    for (const p of potong(b)) {
      ctx.font = `${ukuran}px ${p.emoji ? 'Emoji' : font}`;
      if (garis && !p.emoji) { ctx.strokeStyle = 'black'; ctx.lineWidth = Math.max(3, ukuran / 9); ctx.strokeText(p.isi, x, y); }
      ctx.fillStyle = warna;
      ctx.fillText(p.isi, x, y);
      x += ctx.measureText(p.isi).width;
    }
  });
  const file = join(DIRTEKS, `${nomorTeks++}.png`);
  writeFileSync(file, c.toBuffer('image/png'));
  setTimeout(() => rmSync(file, { force: true }), 300000).unref();
  return file;
}

const huruf = (teks, warna, w, h) => ['(', gambarTeks(teks, { w, h, warna, font: 'Tebal', garis: true }), ')'];

const brat = (teks, latar) => {
  const kotak = gambarTeks(teks, { w: 470, h: 470, warna: 'black', font: 'Biasa', kiri: true, latar });
  return ['(', kotak, '-background', latar, '-gravity', 'center', '-extent', '512x512', '-blur', '0x1.2', ')'];
};

const animasi = (frames, out, delay = 12) =>
  run('magick', ['-delay', String(delay), '-dispose', 'background', ...frames, '-loop', '0', '-quality', '60', out]);

async function exif(dir, file, pack = PACK, author = AUTHOR) {
  const json = Buffer.from(JSON.stringify({ 'sticker-pack-id': 'stikerbot', 'sticker-pack-name': pack, 'sticker-pack-publisher': author, emojis: ['✨'] }));
  const head = Buffer.from([0x49, 0x49, 0x2a, 0, 8, 0, 0, 0, 1, 0, 0x41, 0x57, 7, 0, 0, 0, 0, 0, 0x16, 0, 0, 0]);
  head.writeUInt32LE(json.length, 14);
  await writeFile(join(dir, 'x.exif'), Buffer.concat([head, json]));
  const hasil = join(dir, 'final.webp');
  await run('webpmux', ['-set', 'exif', join(dir, 'x.exif'), file, '-o', hasil]);
  return readFile(hasil);
}

async function teksStiker(cmd, t, out) {
  if (cmd === 'brat') return run('magick', [...brat(t.toLowerCase(), 'white'), out]);
  if (cmd === 'bratijo') return run('magick', [...brat(t.toLowerCase(), '#8ACE00'), out]);
  if (cmd === 'bratvid') {
    const kata = t.toLowerCase().split(/\s+/).slice(0, 12);
    const frames = kata.flatMap((_, i) => ['-delay', i === kata.length - 1 ? '150' : '40',
      ...brat(kata.slice(0, i + 1).join(' '), 'white')]);
    return run('magick', ['-dispose', 'background', ...frames, '-loop', '0', '-quality', '60', out]);
  }
  const lapis = (w) => ['(', '-size', '512x512', 'xc:none', ...huruf(t, w, 480, 480), '-gravity', 'center', '-composite', ')'];
  if (cmd === 'teks') return run('magick', [...lapis('white'), out]);
  return animasi(['red', 'orange', 'yellow', 'lime', 'cyan', 'magenta'].flatMap(lapis), out, 20);
}

// ===== efek gerak =====
const geser = (titik) => titik.map(([x, y]) => ['-distort', 'SRT', `256,256 1 0 ${256 + x},${256 + y}`]);
const skala = (daftar) => daftar.map((s) => ['-distort', 'SRT', `256,256 ${s} 0`]);
const EFEK = {
  spin: Array.from({ length: 12 }, (_, i) => ['-distort', 'SRT', `${i * 30}`]),
  goyang: geser([[-20, 0], [20, -10], [-10, 15], [15, 10], [0, -20], [-15, -10]]),
  gempa: geser([[-30, 8], [25, -20], [-15, 25], [30, 12], [-25, -25], [10, 30], [-30, -5], [20, -15]]),
  loncat: geser([0, -30, -55, -65, -55, -30, 0, 0].map((y) => [0, y])),
  zoom: skala([0.5, 0.65, 0.8, 0.95, 1.1, 0.95, 0.8, 0.65]),
  denyut: skala([1, 1.18, 1, 1.18, 1, 1]),
  gepeng: skala(['1.3,0.65', '1,1', '0.75,1.25', '1,1']),
  balik: skala(['1,1', '0.6,1', '0.2,1', '-0.2,1', '-0.6,1', '-1,1', '-0.6,1', '-0.2,1', '0.2,1', '0.6,1']),
  ayun: [-20, -10, 0, 10, 20, 10, 0, -10].map((d) => ['-distort', 'SRT', `${d}`]),
  pelangi: [100, 133, 166, 200, 233, 266].map((h) => ['-modulate', `100,130,${h}`]),
  pusing: [0, 60, 120, 180, 120, 60].map((d) => ['-swirl', `${d}`]),
  kepalagede: [0, -0.4, -0.8, -1.2, -0.8, -0.4].map((n) => ['-implode', `${n}`]),
  penyok: [0, 0.3, 0.6, 0.8, 0.6, 0.3].map((n) => ['-implode', `${n}`]),
};

async function gambar(src, out, cmd, arg, dir) {
  const penuh = ['crop', 'bulat', 'tumpul'].includes(cmd);
  const a = [`${src}[0]`, '-auto-orient', '-alpha', 'set', '-background', 'none',
    '-resize', penuh ? '512x512^' : '512x512', '-gravity', 'center', '-extent', '512x512'];
  const topeng = (gbr) => a.push('(', '-size', '512x512', 'xc:none', '-fill', 'white', '-draw', gbr, ')', '-compose', 'DstIn', '-composite');
  if (cmd === 'bulat') topeng('circle 256,256 256,1');
  if (cmd === 'tumpul') topeng('roundrectangle 0,0 511,511 80,80');
  if (cmd === 'bw') a.push('-colorspace', 'Gray', '-colorspace', 'sRGB');
  if (cmd === 'negatif') a.push('-channel', 'RGB', '-negate', '+channel');
  if (cmd === 'blur') a.push('-blur', '0x6');
  if (cmd === 'pixel') a.push('-scale', '10%', '-scale', '512x512!');
  if (cmd === 'sketsa') a.push('-colorspace', 'Gray', '-charcoal', '2', '-colorspace', 'sRGB');
  if (cmd === 'flip') a.push('-flop');
  if (cmd === 'putar') a.push('-rotate', '90');
  if (cmd === 'meme') {
    const [atas, bawah] = arg.split('|').map((t) => bersih(t || '').toUpperCase());
    if (atas) a.push(...huruf(atas, 'white', 500, 130), '-gravity', 'north', '-compose', 'over', '-composite');
    if (bawah) a.push(...huruf(bawah, 'white', 500, 130), '-gravity', 'south', '-compose', 'over', '-composite');
  }
  if (!EFEK[cmd]) return run('magick', [...a, out]);

  const dasar = join(dir, 'dasar.png');
  await run('magick', [...a, '-resize', '370x370', '-extent', '512x512', dasar]);
  const frames = EFEK[cmd].flatMap((o) => ['(', dasar, '-virtual-pixel', 'transparent', ...o, ')']);
  await animasi(frames, out, cmd === 'spin' ? 8 : 9);
}

async function video(src, out, penuh) {
  const bentuk = penuh
    ? 'scale=512:512:force_original_aspect_ratio=increase,crop=512:512'
    : 'scale=512:512:force_original_aspect_ratio=decrease,format=rgba,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=black@0';
  for (const q of [50, 30, 15, 5]) {
    await run('ffmpeg', ['-y', '-i', src, '-t', '6', '-an', '-vf', `fps=10,${bentuk}`, '-c:v', 'libwebp', '-q:v', String(q), '-loop', '0', out]);
    if ((await readFile(out)).length < 1000000) return;
  }
}

// ===== stiker bubble chat =====
function buatQc(teks, nama) {
  const c = createCanvas(512, 512), ctx = c.getContext('2d');
  const gambarBaris = (baris, x, y, ukuran, font, warna) => {
    for (const p of potong(baris)) {
      ctx.font = `${ukuran}px ${p.emoji ? 'Emoji' : font}`;
      ctx.fillStyle = warna;
      ctx.fillText(p.isi, x, y);
      x += ctx.measureText(p.isi).width;
    }
  };
  let ukuran = 56, baris;
  for (; ukuran >= 20; ukuran -= 4) {
    baris = bungkus(ctx, teks, 432, (t) => lebarTeks(ctx, t, ukuran, 'Biasa'));
    if (baris.length * ukuran * 1.25 <= 400) break;
  }
  let pendek = [...pemecah.segment(nama)].slice(0, 18).map((s) => s.segment).join('');
  const lebar = Math.min(496, Math.max(lebarTeks(ctx, pendek, 32, 'Tebal'), ...baris.map((b) => lebarTeks(ctx, b, ukuran, 'Biasa'))) + 56);
  const tinggi = 84 + baris.length * ukuran * 1.25;
  const x = (512 - lebar) / 2, y = (512 - tinggi) / 2;
  ctx.fillStyle = '#202c33';
  ctx.beginPath();
  ctx.roundRect(x, y, lebar, tinggi, 28);
  ctx.fill();
  ctx.textBaseline = 'middle';
  gambarBaris(pendek, x + 28, y + 38, 32, 'Tebal', '#53bdeb');
  baris.forEach((b, i) => gambarBaris(b, x + 28, y + 68 + (i + 0.5) * ukuran * 1.25, ukuran, 'Biasa', '#e9edef'));
  return c.toBuffer('image/png');
}

// ===== gabung, ship, quote, tts =====
const namaOrang = new Map();
const fotoPertama = new Map();

async function suara(teks, nama) {
  const tts = new MsEdgeTTS();
  const aman = teks.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  let batas;
  try {
    const proses = async () => {
      await tts.setMetadata(nama, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
      const bagian = [];
      for await (const c of tts.toStream(aman).audioStream) bagian.push(c);
      return Buffer.concat(bagian);
    };
    const data = await Promise.race([proses(), new Promise((_, tolak) => { batas = setTimeout(() => tolak(new Error('TTS timeout')), 90000); })]);
    if (!data.length) throw new Error('TTS kosong');
    return data;
  } finally {
    clearTimeout(batas);
    tts.close();
  }
}

async function ekstra(sock, msg, jid, isi, cmd, arg, balas, wmNama, wmBuat) {
  const info = isi?.extendedTextMessage?.contextInfo || isi?.imageMessage?.contextInfo;
  const kutip = info?.quotedMessage?.ephemeralMessage?.message || info?.quotedMessage;
  const dir = await mkdtemp(join(tmpdir(), 'x-'));
  const out = join(dir, 'out.webp');
  const kirim = async () => balas({ sticker: await exif(dir, out, wmNama || PACK, wmBuat || AUTHOR) });
  const simpanPng = async (buf) => {
    const png = join(dir, 'in.png');
    await writeFile(png, buf);
    await run('magick', [png, out]);
    await kirim();
  };
  try {
    if (cmd === 'quote') {
      const teks = bersih(kutip?.conversation || kutip?.extendedTextMessage?.text || kutip?.imageMessage?.caption || '');
      if (!teks) return await balas({ text: 'Reply chat yang ada tulisannya pakai .quote' });
      const siapa = info.participant || jid;
      return await simpanPng(buatQc(teks, namaOrang.get(siapa) || 'User ' + siapa.split('@')[0].slice(-4)));
    }
    if (cmd === 'ship') {
      const [a, b] = arg.split('|').map((t) => bersih(t || '').trim().slice(0, 20));
      if (!a || !b) return await balas({ text: 'Contoh: .ship Budi|Siti' });
      const nilai = [...[a, b].map((t) => t.toLowerCase()).sort().join('+')].reduce((n, h) => (n * 31 + h.codePointAt(0)) % 101, 7);
      const komentar = nilai > 80 ? 'Gas nikah 💍' : nilai > 50 ? 'Ada harapan 😳' : nilai > 25 ? 'Temenan dulu 🤝' : 'Kabur aja 🏃';
      const c = createCanvas(512, 512), ctx = c.getContext('2d');
      ctx.fillStyle = '#ff5c8a';
      ctx.beginPath();
      ctx.roundRect(0, 0, 512, 512, 60);
      ctx.fill();
      ctx.textBaseline = 'middle';
      [[a, 34], ['❤️', 60], [b, 34], [nilai + '%', 110], [komentar, 34]].reduce((y, [t, u]) => {
        const uk = Math.min(u, Math.floor((u * 460) / Math.max(460, lebarTeks(ctx, t, u, 'Tebal'))));
        let x = (512 - lebarTeks(ctx, t, uk, 'Tebal')) / 2;
        for (const p of potong(t)) {
          ctx.font = `${uk}px ${p.emoji ? 'Emoji' : 'Tebal'}`;
          ctx.fillStyle = 'white';
          ctx.fillText(p.isi, x, y + u * 0.7);
          x += ctx.measureText(p.isi).width;
        }
        return y + u * 1.5;
      }, 25);
      return await simpanPng(c.toBuffer('image/png'));
    }
    if (cmd === 'tts' || cmd === 'ttsc') {
      const teks = (arg || kutip?.conversation || kutip?.extendedTextMessage?.text || '').trim();
      if (!teks || teks.length > 1500) return await balas({ text: `Contoh: .${cmd} halo semuanya (maks 1500 karakter, punyamu ${teks.length})` });
      const ogg = join(dir, 's.ogg'), mp3 = join(dir, 's.mp3');
      await writeFile(mp3, await suara(teks, cmd === 'ttsc' ? 'id-ID-GadisNeural' : 'id-ID-ArdiNeural'));
      await run('ffmpeg', ['-y', '-i', mp3, '-c:a', 'libopus', '-ac', '1', '-b:a', '48k', ogg]);
      return await balas({ audio: await readFile(ogg), mimetype: 'audio/ogg; codecs=opus', ptt: true });
    }
    // gabung dua foto
    const kunci = jid + (msg.key.participant || '');
    const unduh = (m) => downloadMediaMessage({ key: msg.key, message: m }, 'buffer', {});
    const foto = [];
    if (kutip?.imageMessage) foto.push(await unduh(kutip));
    if (isi?.imageMessage) foto.push(await unduh(isi));
    if (!foto.length) return await balas({ text: 'Reply foto pertama pakai .gabung, lalu reply foto kedua pakai .gabung juga.' });
    const lama = fotoPertama.get(kunci);
    if (foto.length === 1 && lama && Date.now() - lama.waktu < 300000) foto.unshift(lama.data);
    if (foto.length === 1) {
      fotoPertama.set(kunci, { data: foto[0], waktu: Date.now() });
      return await balas({ text: 'Foto pertama disimpan. Sekarang reply foto kedua pakai .gabung' });
    }
    fotoPertama.delete(kunci);
    const separuh = [];
    for (const [i, data] of foto.entries()) {
      const file = join(dir, 'f' + i);
      await writeFile(file, data);
      separuh.push('(', `${file}[0]`, '-auto-orient', '-resize', '256x512^', '-gravity', 'center', '-extent', '256x512', ')');
    }
    await run('magick', [...separuh, '+append', out]);
    await kirim();
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

// ===== downloader YouTube =====
const YTDLP = process.env.PREFIX ? 'yt-dlp' : './yt-dlp';
if (!process.env.PREFIX && !existsSync(YTDLP)) {
  try {
    console.log('Mengunduh yt-dlp...');
    const nama = process.arch === 'arm64' ? 'yt-dlp_linux_aarch64' : 'yt-dlp_linux';
    const r = await fetch('https://github.com/yt-dlp/yt-dlp/releases/latest/download/' + nama);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    writeFileSync(YTDLP, Buffer.from(await r.arrayBuffer()), { mode: 0o755 });
  } catch (e) { console.log('yt-dlp gagal diunduh:', e.message); }
}

async function youtube(cmd, url, balas) {
  const tt = cmd === 'tt' || cmd === 'tiktok';
  const pola = tt
    ? /^https?:\/\/((www|m|vm|vt)\.)?tiktok\.com\/\S+$/i
    : /^https?:\/\/((www|m|music)\.)?(youtube\.com|youtu\.be)\/\S+$/i;
  if (!pola.test(url)) {
    return balas({ text: `Contoh: .${cmd} ${tt ? 'https://vt.tiktok.com/xxxx' : 'https://youtu.be/xxxx'}` });
  }
  const dir = await mkdtemp(join(tmpdir(), 'yt-'));
  try {
    await balas({ text: 'Lagi diunduh, tunggu ya...' });
    const pilihan = tt ? ['-S', 'vcodec:h264', '-f', 'b'] : cmd === 'ytmp3'
      ? ['-f', 'ba/b', '-x', '--audio-format', 'mp3', '--audio-quality', '96K']
      : ['-f', 'bv*[height<=480][vcodec^=avc1]+ba[ext=m4a]/b[height<=480][ext=mp4]', '--merge-output-format', 'mp4'];
    await exec(YTDLP, ['--no-playlist', '--js-runtimes', 'node', '--max-filesize', cmd === 'ytmp3' ? '250M' : '60M',
      '--match-filters', `duration<=${cmd === 'ytmp3' ? 5400 : 600} & !is_live`, ...pilihan, '-o', join(dir, 'hasil.%(ext)s'), url],
      { timeout: 900000, maxBuffer: 10 * 1024 * 1024 });
    const file = join(dir, cmd === 'ytmp3' ? 'hasil.mp3' : 'hasil.mp4');
    if (!existsSync(file)) return await balas({ text: 'Nggak bisa diambil. MP3 maks 1,5 jam, MP4 maks 10 menit (60 MB), bukan live.' });
    if (cmd !== 'ytmp3') return await balas({ video: { url: file }, mimetype: 'video/mp4' });
    const besar = (await stat(file)).size > 16 * 1024 * 1024;
    await balas(besar
      ? { document: { url: file }, mimetype: 'audio/mpeg', fileName: 'lagu.mp3' }
      : { audio: { url: file }, mimetype: 'audio/mpeg' });
  } catch (e) {
    console.log('Error yt:', e.stderr || e.message);
    await balas({ text: 'Gagal download. Cek link-nya, atau situsnya lagi nolak server ini.' });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

const TEKS = ['brat', 'bratijo', 'bratvid', 'teks', 'ateks', 'qc'];
const FOTO = ['s', 'crop', 'bulat', 'tumpul', 'meme', 'bw', 'negatif', 'blur', 'pixel', 'sketsa', 'flip', 'putar', ...Object.keys(EFEK)];
const OLAH = ['wm', 'toimg', 'tovideo'];

async function proses(sock, msg, jid) {
  const isi = msg.message?.ephemeralMessage?.message || msg.message;
  const teks = (isi?.conversation || isi?.extendedTextMessage?.text || isi?.imageMessage?.caption || isi?.videoMessage?.caption || '').trim();
  if (msg.pushName) namaOrang.set(msg.key.participant || jid, msg.pushName);
  if (!teks.startsWith('.')) return;
  const wm = teks.match(/\s*•\s*wm\s+([\s\S]+)$/i);
  const [wmNama, wmBuat] = wm ? wm[1].split('|').map((t) => t.trim()) : [];
  const [, kata = '', arg = ''] = (wm ? teks.slice(0, wm.index) : teks).match(/^\.(\S*)\s*([\s\S]*)$/);
  const cmd = kata.toLowerCase();
  const balas = (c) => sock.sendMessage(jid, c, { quoted: msg });
  if (cmd === 'menu') return kirimMenu(sock, msg, jid, arg.trim().toLowerCase());
  if (['gabung', 'ship', 'quote', 'tts', 'ttsc'].includes(cmd)) return ekstra(sock, msg, jid, isi, cmd, arg, balas, wmNama, wmBuat);
  if (['ytmp3', 'ytmp4', 'tt', 'tiktok'].includes(cmd)) return youtube(cmd, arg.trim(), balas);
  if (![...TEKS, ...FOTO, ...OLAH].includes(cmd)) {
    if (/^[a-z]+$/.test(cmd) && !jid.endsWith('@g.us')) await balas({ text: 'Command .' + cmd + ' tidak ada.\n\n' + PANDUAN });
    return;
  }

  const kutip = isi?.extendedTextMessage?.contextInfo?.quotedMessage;
  const media = kutip?.ephemeralMessage?.message || kutip || isi;
  const jenis = ['imageMessage', 'videoMessage', 'stickerMessage'].find((k) => media?.[k]);
  const dir = await mkdtemp(join(tmpdir(), 's-'));
  const out = join(dir, 'out.webp');
  const kirim = async (file, p = wmNama || PACK, a = wmBuat || AUTHOR) => balas({ sticker: await exif(dir, file, p, a) });
  try {
    await sock.sendMessage(jid, { react: { text: '⏳', key: msg.key } });
    if (TEKS.includes(cmd)) {
      const t = bersih(arg);
      if (!t) return await balas({ text: `Contoh: .${cmd} halo dunia` });
      if (cmd === 'qc') {
        const png = join(dir, 'qc.png');
        await writeFile(png, buatQc(t, msg.pushName || 'Anonim'));
        await run('magick', [png, out]);
      } else await teksStiker(cmd, t, out);
      return await kirim(out);
    }
    if (!jenis) return await balas({ text: PANDUAN });
    if ((media[jenis].seconds || 0) > 15) return await balas({ text: 'Video maksimal 15 detik.' });

    const src = join(dir, 'in');
    await writeFile(src, await downloadMediaMessage({ key: msg.key, message: media }, 'buffer', {}));
    const stiker = jenis === 'stickerMessage';
    const gerak = jenis === 'videoMessage' || (stiker && media[jenis].isAnimated);
    let aksi = cmd, tulisan = arg;
    if (cmd === 'meme' && !arg) return await balas({ text: 'Tulisannya mana? Contoh: .meme atas|bawah' });
    if (cmd === 's' && arg) {
      if (jenis === 'videoMessage') return await balas({ text: 'Tulisan cuma bisa buat foto. Untuk video kirim .s aja.' });
      aksi = 'meme';
      tulisan = arg.includes('|') ? arg : '|' + arg;
    }

    if (OLAH.includes(cmd) && !stiker) return await balas({ text: 'Command ini buat reply stiker.' });
    if (cmd === 'wm') {
      const [p, a] = arg.split('|');
      return await kirim(src, p || PACK, a || AUTHOR);
    }
    if (cmd === 'toimg') {
      const png = join(dir, 'o.png');
      await run('magick', [`${src}[0]`, png]);
      return await balas({ image: await readFile(png) });
    }
    if (cmd === 'tovideo') {
      if (!gerak) return await balas({ text: 'Stikernya harus yang gerak.' });
      const gif = join(dir, 'o.gif'), mp4 = join(dir, 'o.mp4');
      await run('magick', [src, '-coalesce', '-background', 'white', '-alpha', 'remove', gif]);
      await run('ffmpeg', ['-y', '-i', gif, '-pix_fmt', 'yuv420p', '-movflags', 'faststart', '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', mp4]);
      return await balas({ video: await readFile(mp4), gifPlayback: true });
    }
    if (stiker && gerak) {
      if (EFEK[aksi]) {
        await gambar(src, out, aksi, tulisan, dir);
        return await kirim(out);
      }
      if (aksi === 's') return await kirim(src);
      if (aksi !== 'meme') return await balas({ text: 'Stiker gerak bisanya .s, .s teks, atau efek gerak di .menu' });
      const [atas, bawah] = tulisan.split('|').map((t) => bersih(t || '').toUpperCase());
      const lapisan = join(dir, 'lapisan.png');
      const a = ['-size', '512x512', 'xc:none'];
      if (atas) a.push(...huruf(atas, 'white', 500, 130), '-gravity', 'north', '-composite');
      if (bawah) a.push(...huruf(bawah, 'white', 500, 130), '-gravity', 'south', '-composite');
      await run('magick', [...a, lapisan]);
      await run('magick', [src, '-coalesce', '-background', 'none', '-resize', '512x512', '-gravity', 'center', '-extent', '512x512', 'null:', lapisan, '-layers', 'composite', '-loop', '0', '-quality', '60', out]);
      return await kirim(out);
    }
    if (gerak) {
      if (jenis !== 'videoMessage' || !['s', 'crop'].includes(cmd)) return await balas({ text: 'Video cuma bisa .s atau .crop' });
      await video(src, out, cmd === 'crop');
    } else await gambar(src, out, aksi, tulisan, dir);
    await kirim(out);
  } finally {
    await rm(dir, { recursive: true, force: true });
    await sock.sendMessage(jid, { react: { text: '', key: msg.key } }).catch(() => {});
  }
}

// ===== fitur grup, anti-spam, tampilan menu =====
const FILE_GRUP = './grup.json';
let setelan = {};
try { setelan = JSON.parse(readFileSync(FILE_GRUP, 'utf8')); } catch {}
const simpanSetelan = () => writeFileSync(FILE_GRUP, JSON.stringify(setelan));
const aturan = (jid) => (setelan[jid] ||= { antilink: false, antitoxic: false, welcome: false, warn: {} });

const cacheGrup = new Map();
async function infoGrup(sock, jid) {
  const c = cacheGrup.get(jid);
  if (c && Date.now() - c.waktu < 60000) return c.data;
  const data = await sock.groupMetadata(jid);
  cacheGrup.set(jid, { data, waktu: Date.now() });
  return data;
}
const nomor = (id) => (id || '').split('@')[0].split(':')[0];
const cari = (meta, ids) => {
  const mau = ids.filter(Boolean).map(nomor);
  return meta.participants.find((p) => [p.id, p.lid, p.phoneNumber].some((x) => x && mau.includes(nomor(x))));
};

const jedaOrang = new Map();
const afk = new Map();
const KATA_KASAR = /(^|\W)(anjing|bangsat|kontol|memek|ngentot|goblok|tolol|babi|asu|jancok)(\W|$)/i;
const LINK_GRUP = /(chat\.whatsapp\.com\/|whatsapp\.com\/channel\/)\S+/i;
const PERINTAH_GRUP = ['kick', 'add', 'promote', 'demote', 'tutup', 'buka', 'hidetag', 'tagall', 'antilink', 'antitoxic', 'welcome', 'warn', 'resetwarn', 'infogrup', 'linkgrup'];

// true = pesan sudah diurus di sini, jangan diteruskan
async function jaga(sock, msg, jid) {
  const isi = msg.message?.ephemeralMessage?.message || msg.message;
  if (!isi) return true;
  const teks = (isi.conversation || isi.extendedTextMessage?.text || isi.imageMessage?.caption || isi.videoMessage?.caption || '').trim();
  const info = isi.extendedTextMessage?.contextInfo || isi.imageMessage?.contextInfo;
  const grup = jid.endsWith('@g.us');
  const pengirim = msg.key.participant || jid;
  const balas = (text, mentions) => sock.sendMessage(jid, { text, mentions }, { quoted: msg });
  const [, kata = '', arg = ''] = teks.match(/^\.(\S*)\s*([\s\S]*)$/) || [];
  const cmd = kata.toLowerCase();

  // AFK
  if (afk.has(pengirim) && cmd !== 'afk') {
    const a = afk.get(pengirim);
    afk.delete(pengirim);
    await balas(`👋 Selamat datang lagi, kamu AFK ${Math.round((Date.now() - a.sejak) / 60000)} menit.`);
  }
  for (const orang of new Set([...(info?.mentionedJid || []), info?.participant])) {
    const a = orang && afk.get(orang);
    if (a) await balas(`💤 @${nomor(orang)} lagi AFK: ${a.alasan}`, [orang]);
  }

  // penjaga pesan (admin dikecualikan)
  if (grup && !PERINTAH_GRUP.includes(cmd)) {
    const g = aturan(jid);
    const link = g.antilink && LINK_GRUP.test(teks);
    const kasar = g.antitoxic && KATA_KASAR.test(teks);
    if (link || kasar) {
      const meta = await infoGrup(sock, jid);
      if (!cari(meta, [pengirim, msg.key.participantAlt])?.admin && cari(meta, [sock.user.id, sock.user.lid])?.admin) {
        await sock.sendMessage(jid, { delete: msg.key });
        await sock.sendMessage(jid, { text: `🚫 @${nomor(pengirim)} ${link ? 'dilarang kirim link grup/saluran' : 'jaga omongan ya'}.`, mentions: [pengirim] });
        return true;
      }
    }
  }

  if (!teks.startsWith('.') || !cmd) return false;

  // anti-spam
  const sekarang = Date.now();
  const j = jedaOrang.get(pengirim) || { waktu: 0, ditegur: false };
  if (sekarang - j.waktu < 2000) {
    if (!j.ditegur) await balas('⏳ Pelan-pelan, tunggu beberapa detik ya.');
    jedaOrang.set(pengirim, { ...j, ditegur: true });
    return true;
  }
  jedaOrang.set(pengirim, { waktu: sekarang, ditegur: false });

  if (cmd === 'afk') {
    afk.set(pengirim, { alasan: arg || 'tanpa alasan', sejak: sekarang });
    await balas(`💤 Kamu sekarang AFK: ${arg || 'tanpa alasan'}`);
    return true;
  }
  if (!PERINTAH_GRUP.includes(cmd)) return false;
  if (!grup) { await balas('Command ini cuma buat di grup.'); return true; }

  const meta = await infoGrup(sock, jid);
  if (cmd === 'infogrup') {
    const g = aturan(jid), s = (v) => (v ? '✅' : '❌');
    await balas(`*${meta.subject}*\n👥 ${meta.participants.length} member\nAntilink ${s(g.antilink)}\nAntitoxic ${s(g.antitoxic)}\nWelcome ${s(g.welcome)}`);
    return true;
  }
  if (!cari(meta, [pengirim, msg.key.participantAlt])?.admin) { await balas('🔒 Khusus admin grup.'); return true; }

  if (['antilink', 'antitoxic', 'welcome'].includes(cmd)) {
    const v = arg.toLowerCase();
    if (v !== 'on' && v !== 'off') await balas(`Contoh: .${cmd} on / .${cmd} off`);
    else { aturan(jid)[cmd] = v === 'on'; simpanSetelan(); await balas(`✅ ${cmd} ${v}`); }
    return true;
  }
  if (cmd === 'hidetag' || cmd === 'tagall') {
    const semua = meta.participants.map((p) => p.id);
    const daftar = cmd === 'tagall' ? '\n\n' + semua.map((x) => `• @${nomor(x)}`).join('\n') : '';
    await sock.sendMessage(jid, { text: `📢 ${arg || 'Halo semua!'}${daftar}`, mentions: semua });
    return true;
  }
  if (!cari(meta, [sock.user.id, sock.user.lid])?.admin) { await balas('Jadikan bot admin dulu ya.'); return true; }

  if (cmd === 'tutup' || cmd === 'buka') {
    await sock.groupSettingUpdate(jid, cmd === 'tutup' ? 'announcement' : 'not_announcement');
    await balas(cmd === 'tutup' ? '🔒 Grup ditutup, cuma admin yang bisa chat.' : '🔓 Grup dibuka.');
    return true;
  }
  if (cmd === 'linkgrup') {
    await balas('https://chat.whatsapp.com/' + await sock.groupInviteCode(jid));
    return true;
  }
  if (cmd === 'add') {
    const no = arg.replace(/\D/g, '').replace(/^0/, '62');
    if (no.length < 9) { await balas('Contoh: .add 62812xxxx'); return true; }
    const [h] = await sock.groupParticipantsUpdate(jid, [`${no}@s.whatsapp.net`], 'add');
    await balas(h?.status === '200' ? '✅ Ditambahkan.' : 'Gagal. Bisa jadi privasinya nolak, kirim link grup aja.');
    return true;
  }

  const target = info?.mentionedJid?.[0] || info?.participant;
  const t = target && cari(meta, [target]);
  if (!t) { await balas(`Tag atau reply orangnya. Contoh: .${cmd} @orang`); return true; }
  const aksi = async (a) => { await sock.groupParticipantsUpdate(jid, [t.id], a); cacheGrup.delete(jid); };
  if (cmd === 'resetwarn') { delete aturan(jid).warn[t.id]; simpanSetelan(); await balas('✅ Peringatan direset.'); return true; }
  if ((cmd === 'kick' || cmd === 'warn') && (t.admin || cari(meta, [sock.user.id, sock.user.lid])?.id === t.id)) {
    await balas('Nggak bisa ke admin atau bot.');
    return true;
  }
  if (cmd === 'warn') {
    const g = aturan(jid);
    g.warn[t.id] = (g.warn[t.id] || 0) + 1;
    const n = g.warn[t.id];
    if (n >= 3) { delete g.warn[t.id]; await aksi('remove'); }
    simpanSetelan();
    await balas(n >= 3 ? `👢 @${nomor(t.id)} dikeluarkan (3x peringatan).` : `⚠️ @${nomor(t.id)} peringatan ${n}/3`, [t.id]);
    return true;
  }
  await aksi({ kick: 'remove', promote: 'promote', demote: 'demote' }[cmd]);
  await balas('✅ Beres.');
  return true;
}

async function sambutan(sock, { id, participants, action }) {
  cacheGrup.delete(id);
  if (!aturan(id).welcome || !['add', 'remove'].includes(action)) return;
  const meta = await infoGrup(sock, id);
  for (const p of participants) {
    const orang = typeof p === 'string' ? p : p.id;
    const khusus = teksSambutan(id, action);
    const text = khusus ? khusus.replaceAll('@user', '@' + nomor(orang)).replaceAll('@grup', meta.subject) : action === 'add'
      ? `╭─「 *SELAMAT DATANG* 」\n│ 👋 @${nomor(orang)}\n│ di *${meta.subject}*\n╰─ Kenalan dulu yuk!`
      : `╭─「 *SAMPAI JUMPA* 」\n╰─ 👋 @${nomor(orang)}`;
    await sock.sendMessage(id, { text, mentions: [orang] });
  }
}

const KATEGORI = {
  stiker: ['🖼️ STIKER', ['*Stiker biasa*', '.s [teks]', '.crop', '.bulat', '.tumpul', '.meme atas|bawah', '.bw', '.negatif', '.blur', '.pixel', '.sketsa', '.flip', '.putar', '.gabung',
    '', '*Stiker gerak*', '.spin', '.goyang', '.gempa', '.loncat', '.zoom', '.denyut', '.ayun', '.balik', '.pelangi', '.gepeng', '.pusing', '.kepalagede', '.penyok',
    '', '*Stiker teks*', '.brat', '.bratijo', '.bratvid', '.teks', '.ateks', '.qc', '.quote', '.ship nama|nama',
    '', '*Olah stiker*', '.wm nama|pembuat', '.toimg', '.tovideo', 'akhiran •wm nama|pembuat']],
  download: ['📥 DOWNLOAD & SUARA', ['.ytmp3 link', '.ytmp4 link', '.tt link', '.tts teks (cowok)', '.ttsc teks (cewek)']],
  media: ['🎧 MEDIA', ['.tomp3', '.tovn', '.cut 5 15', '.kompres', '.hd']],
  alat: ['🧰 ALAT', ['*Teks*', '.tr en teks', '.wiki', '.kbbi', '.ocr', '', '*Waktu*', '.sholat kota', '.hitungmundur lebaran', '.hari 17 agustus', '.ingatkan 10m teks',
    '', '*Info*', '.cuaca kota', '.gempa', '.kurs 10 usd', '', '*Link & file*', '.qr', '.readqr', '.shortlink', '.ssweb', '.topdf', '.kalkulator', '.password', '', '*Bot*', '.ping', '.lapor teks']],
  game: MENU_GAME[0],
  rpg: MENU_GAME[1],
  grup: ['👥 GRUP', ['*Admin*', '.kick', '.add', '.promote', '.demote', '.warn', '.resetwarn', '.listwarn', '.mute', '.unmute', '.del', '.tutup', '.buka', '.jadwaltutup 22.00 05.00', '.tagall', '.hidetag', '.linkgrup', '.pengumuman 2j teks', '.ceksider',
    '', '*Penjaga (on/off)*', '.antilink on/off', '.antitoxic on/off', '.antispam on/off', '.antifoto on/off', '.antistiker on/off', '.antivirtex on/off',
    '', '*Aturan & sambutan*', '.setrules', '.setwelcome', '.setleave', '.welcome on/off',
    '', '*Semua member*', '.rules', '.list', '.absen', '.poll', '.totalchat', '.listadmin', '.infogrup', '.afk']],
  kontak: MENU_GAME[2],
};

async function kirimMenu(sock, msg, jid, pilih) {
  const jam = Number(new Date().toLocaleString('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone: 'Asia/Jakarta' }));
  const salam = jam < 11 ? 'Selamat pagi' : jam < 15 ? 'Selamat siang' : jam < 18 ? 'Selamat sore' : 'Selamat malam';
  const kotak = (judul, isi) => `╭─「 *${judul}* 」\n${isi.map((x) => (!x ? '│' : x.startsWith('*') ? `│ ${x}` : `│ ◦ ${x}`)).join('\n')}\n╰────────────`;
  if (Object.hasOwn(KATEGORI, pilih)) {
    const [judul, isi] = KATEGORI[pilih];
    return sock.sendMessage(jid, { image: banner(judul.replace(/^\S+\s/, ''), 'ELZZ BOT'), caption: kotak(judul, isi) }, { quoted: msg });
  }
  const daftar = kotak('📂 KATEGORI', Object.keys(KATEGORI).map((k) => `.menu ${k}`));
  await sock.sendMessage(jid, { image: banner(), caption: `${salam}, *${msg.pushName || 'kak'}* 👋\n\n${daftar}\n\nKetik salah satu, contoh: *.menu stiker*` }, { quoted: msg });
}

KATEGORI.nomor = ['💌 NOMOR BOT', ['.confess 62xxx|pesan', '.balas teks', '.tolakconfess on/off']];
KATEGORI.keamanan = ['🛡️ KEAMANAN', ['.off', '.on', '.antiedit on/off', '.antihapus on/off', '.slowmode 10', 'anti-telepon otomatis']];
KATEGORI.grup[1].push('', '*Tambahan*', '.setnamagc', '.setdesk', '.setppgc', '.giveaway 1j hadiah', '.ikut', '.ulangtahun 20-12', '.rank', '.pesanterjadwal 07.00 teks');
KATEGORI.rpg = ['⚔️ RPG', [...MENU_GAME[1][1], '.kerja', '.misi', '.upgrade', '.bank', '.nabung 100', '.tarik 100', '.transfer @orang 100', '.rampok @orang']];

const antrean = { cepat: Promise.resolve(), berat: Promise.resolve(), yt: Promise.resolve() };

async function mulai() {
  const { state, saveCreds } = await useMultiFileAuthState('auth');
  const { version } = await fetchLatestBaileysVersion();
  const sock = makeWASocket({ version, auth: state, logger: pino({ level: 'silent' }), browser: Browsers.ubuntu('Chrome'), syncFullHistory: false, markOnlineOnConnect: false });
  sock.ev.on('creds.update', saveCreds);
  let minta = false;

  sock.ev.on('connection.update', async ({ connection, lastDisconnect, qr }) => {
    if (qr && !minta) {
      minta = true;
      const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
      const nomor = await rl.question('Nomor WA bot (62xxx): ');
      rl.close();
      console.log('Kode pairing:', await sock.requestPairingCode(nomor.replace(/\D/g, '')));
    }
    if (connection === 'open') { console.log('ELZZ BOT nyala!'); mulaiJadwal(sock); mulaiBaru(sock); }
    if (connection === 'close') {
      if (lastDisconnect?.error?.output?.statusCode === DisconnectReason.loggedOut) console.log('Logout. Hapus folder auth.');
      else setTimeout(mulai, 3000);
    }
  });

  sock.ev.on('group-participants.update', (u) => sambutan(sock, u).catch((e) => console.log('Error welcome:', e.message)));

  sock.ev.on('messages.upsert', ({ messages, type }) => {
    if (type !== 'notify') return;
    for (const msg of messages) {
      const jid = msg.key.remoteJid;
      if (!jid || msg.key.fromMe) continue;
      const isiPesan = msg.message?.ephemeralMessage?.message || msg.message;
      const tulis = isiPesan?.conversation || isiPesan?.extendedTextMessage?.text || '';
      const jalur = /^\.(menu|brat|bratijo|teks|ateks|qc|quote|ship|tts|ttsc)(\s|•|$)/i.test(tulis) ? 'cepat' : /^\.(ytmp[34]|tt|tiktok)(\s|$)/i.test(tulis) ? 'yt' : 'berat';
      baru(sock, msg, jid).then(async (stop) => stop || jaga(sock, msg, jid)).then((selesai) => {
        if (selesai) return;
        game(sock, msg, jid).then(async (g) => g || lain(sock, msg, jid)).then((diurus) => {
        if (diurus) return;
        antrean[jalur] = antrean[jalur].then(() => proses(sock, msg, jid)).catch(async (e) => {
        console.log('Error:', e.message);
        await sock.sendMessage(jid, { text: 'Gagal bikin stiker, coba lagi.' }).catch(() => {});
        });
        }).catch((e) => console.log('Error game:', e.message));
      }).catch((e) => console.log('Error grup:', e.message));
    }
  });
}

mulai();
