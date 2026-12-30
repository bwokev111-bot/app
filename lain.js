// ===== Alat, Media, Grup tambahan =====
import { readFileSync, writeFileSync, renameSync } from 'node:fs';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { randomInt } from 'node:crypto';
import { downloadMediaMessage } from '@whiskeysockets/baileys';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { idAsli, OWNER, banner } from './game.js';

const exec = promisify(execFile);
const run = (c, a) => exec(c, a, { timeout: 180000, maxBuffer: 5e6 });
const FILE = './lain.json';
let db = { grup: {}, ingat: [], backup: '' };
try { db = { ...db, ...JSON.parse(readFileSync(FILE, 'utf8')) }; } catch (e) { if (e.code !== 'ENOENT') throw e; }
const simpan = () => { writeFileSync(FILE + '.tmp', JSON.stringify(db)); renameSync(FILE + '.tmp', FILE); };
const G = (jid) => (db.grup[jid] ||= { list: {}, absen: null, poll: null, chat: {}, mute: [] });

export const teksSambutan = (jid, action) => db.grup[jid]?.[action === 'add' ? 'welcome' : 'leave'];

const nomor = (j) => (j || '').split('@')[0].split(':')[0];
const cacheMeta = new Map();
async function meta(sock, jid) {
  const c = cacheMeta.get(jid);
  if (c && Date.now() - c.t < 30000) return c.d;
  const d = await sock.groupMetadata(jid);
  cacheMeta.set(jid, { d, t: Date.now() });
  return d;
}
const anggota = (m, ids) => {
  const mau = ids.filter(Boolean).map(nomor);
  return m.participants.find((p) => [p.id, p.lid, p.phoneNumber].some((x) => x && mau.includes(nomor(x))));
};
async function ambil(url, jenis = 'json') {
  const r = await fetch(url, { signal: AbortSignal.timeout(30000), headers: { 'User-Agent': 'ElzzBot/1.0' } });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r[jenis]();
}

// ----- jadwal: tutup/buka grup, pengumuman, pengingat, backup -----
let soket, jalan = false, menitLalu = '';
const wib = () => new Date(Date.now() + 7 * 3600000).toISOString();
export function mulaiJadwal(sock) {
  soket = sock;
  if (jalan) return;
  jalan = true;
  setInterval(async () => {
    try {
      const sekarang = Date.now(), jam = wib().slice(11, 16), tanggal = wib().slice(0, 10);
      const jatuh = db.ingat.filter((i) => i.waktu <= sekarang);
      for (const i of jatuh) {
        await soket.sendMessage(i.jid, { text: i.teks, mentions: i.mentions });
        db.ingat.splice(db.ingat.indexOf(i), 1);
        simpan();
      }
      if (jam !== menitLalu) {
        menitLalu = jam;
        for (const [jid, g] of Object.entries(db.grup)) {
          if (g.jadwal && jam === g.jadwal[0]) await soket.groupSettingUpdate(jid, 'announcement').catch(() => {});
          if (g.jadwal && jam === g.jadwal[1]) await soket.groupSettingUpdate(jid, 'not_announcement').catch(() => {});
        }
      }
      if (db.backup !== tanggal) {
        for (const f of ['data.json', 'lain.json', 'grup.json']) {
          try { await soket.sendMessage(OWNER + '@s.whatsapp.net', { document: readFileSync('./' + f), mimetype: 'application/json', fileName: `${tanggal}-${f}` }); }
          catch (e) { if (e.code !== 'ENOENT') throw e; }
        }
        db.backup = tanggal;
        simpan();
      }
    } catch (e) { console.log('Error jadwal:', e.message); }
  }, 20000);
}

// ----- alat bantu -----
function hitung(s) {
  const t = s.replace(/x/gi, '*').replace(/:/g, '/').replace(/,/g, '.').replace(/\^/g, '**');
  if (!/^[\d+\-*/().%\s]{1,100}$/.test(t)) throw new Error('bukan hitungan');
  return Function(`"use strict"; return (${t})`)();
}
const BULAN = ['januari', 'februari', 'maret', 'april', 'mei', 'juni', 'juli', 'agustus', 'september', 'oktober', 'november', 'desember'];
const HARI_BESAR = { ramadan: ['2027-02-08', '2028-01-28'], lebaran: ['2027-03-10', '2028-02-27'], paskah: ['2027-03-28', '2028-04-16'], imlek: ['2027-02-06', '2028-01-26'], natal: ['2027-12-25', '2028-12-25'], 'tahun baru': ['2027-01-01', '2028-01-01'] };
const tampil = (t) => new Date(t + 'T00:00:00Z').toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
function tanggalDari(s) {
  const hari = wib().slice(0, 10), iso = (y, m, d) => {
    const x = new Date(Date.UTC(y, m - 1, d));
    return x.getUTCMonth() === m - 1 && x.getUTCDate() === d ? x.toISOString().slice(0, 10) : null;
  };
  if (HARI_BESAR[s]) return HARI_BESAR[s].find((t) => t >= hari) || null;
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return iso(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})\s+([a-z]+)(?:\s+(\d{4}))?/);
  if (!m || !BULAN.includes(m[2])) return null;
  const tahun = +(m[3] || hari.slice(0, 4)), t = iso(tahun, BULAN.indexOf(m[2]) + 1, +m[1]);
  return !m[3] && t && t < hari ? iso(tahun + 1, BULAN.indexOf(m[2]) + 1, +m[1]) : t;
}
const durasi = (s) => {
  const m = s?.match(/^(\d+)(d|m|j|h)$/i);
  return m ? +m[1] * { d: 1000, m: 60000, j: 3600000, h: 86400000 }[m[2].toLowerCase()] : 0;
};
// PDF satu gambar per halaman, tanpa library
function buatPdf(gambar) {
  const bagian = [Buffer.from('%PDF-1.4\n')], posisi = [];
  let panjang = bagian[0].length;
  const tambah = (...b) => { for (const x of b) { const buf = Buffer.from(x); bagian.push(buf); panjang += buf.length; } };
  const obj = (n, ...isi) => { posisi[n] = panjang; tambah(`${n} 0 obj\n`, ...isi, '\nendobj\n'); };
  obj(1, '<</Type/Catalog/Pages 2 0 R>>');
  obj(2, `<</Type/Pages/Count ${gambar.length}/Kids[${gambar.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}]>>`);
  gambar.forEach((g, i) => {
    const n = 3 + i * 3, w = 595, h = Math.round((595 * g.h) / g.w), isi = `q ${w} 0 0 ${h} 0 0 cm /I Do Q`;
    obj(n, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${w} ${h}]/Resources<</XObject<</I ${n + 2} 0 R>>>>/Contents ${n + 1} 0 R>>`);
    obj(n + 1, `<</Length ${isi.length}>>\nstream\n${isi}\nendstream`);
    obj(n + 2, `<</Type/XObject/Subtype/Image/Width ${g.w}/Height ${g.h}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${g.jpg.length}>>\nstream\n`, g.jpg, '\nendstream');
  });
  const xref = panjang;
  tambah(`xref\n0 ${posisi.length}\n0000000000 65535 f \n${posisi.slice(1).map((p) => String(p).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<</Size ${posisi.length}/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF`);
  return Buffer.concat(bagian);
}
async function keJpg(buf) {
  const img = await loadImage(buf), skala = Math.min(1, 1600 / Math.max(img.width, img.height));
  const w = Math.round(img.width * skala), h = Math.round(img.height * skala);
  const c = createCanvas(w, h), x = c.getContext('2d');
  x.fillStyle = 'white';
  x.fillRect(0, 0, w, h);
  x.drawImage(img, 0, 0, w, h);
  return { w, h, jpg: c.toBuffer('image/jpeg', 90) };
}
const halamanPdf = new Map();

// ----- media (ffmpeg) -----
export function argMedia(cmd, arg, masuk, keluar) {
  if (cmd === 'tomp3') return ['-y', '-i', masuk, '-vn', '-c:a', 'libmp3lame', '-q:a', '4', keluar];
  if (cmd === 'tovn') return ['-y', '-i', masuk, '-vn', '-c:a', 'libopus', '-ac', '1', '-b:a', '64k', keluar];
  if (cmd === 'kompres') return ['-y', '-i', masuk, '-vf', 'scale=480:-2', '-c:v', 'libx264', '-crf', '32', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '64k', keluar];
  if (cmd === 'hd') return ['-y', '-i', masuk, '-vf', 'scale=iw*2:ih*2:flags=lanczos,hqdn3d=2,unsharp=5:5:1.0', '-frames:v', '1', '-q:v', '2', keluar];
  const [a, b] = arg.split(/\s+/).map(Number);
  if (!(a >= 0 && b > a && b - a <= 600)) return null;
  return ['-y', '-ss', String(a), '-t', String(b - a), '-i', masuk, ...(keluar.endsWith('.mp3') ? ['-vn', '-c:a', 'libmp3lame'] : ['-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-c:a', 'aac']), keluar];
}

const MEDIA = ['tomp3', 'tovn', 'cut', 'kompres', 'hd'];
const ALAT = ['tr', 'wiki', 'kbbi', 'ocr', 'sholat', 'hitungmundur', 'hari', 'ingatkan', 'cuaca', 'gempa', 'kurs', 'qr', 'readqr', 'shortlink', 'ssweb', 'topdf', 'kalkulator', 'password', 'ping', 'lapor'];
const BEBAS = ['rules', 'list', 'absen', 'poll', 'vote', 'totalchat', 'listadmin'];
const ADMIN = ['del', 'setrules', 'antispam', 'antifoto', 'antistiker', 'antivirtex', 'jadwaltutup', 'setwelcome', 'setleave', 'mute', 'unmute', 'pengumuman', 'ceksider', 'listwarn'];
const laju = new Map();

// true = pesan sudah diurus
export async function lain(sock, msg, jid) {
  let isi = msg.message?.ephemeralMessage?.message || msg.message;
  if (!isi) return false;
  isi = isi.viewOnceMessage?.message || isi.viewOnceMessageV2?.message || isi.documentWithCaptionMessage?.message || isi;
  soket = sock;
  const teks = (isi.conversation || isi.extendedTextMessage?.text || isi.imageMessage?.caption || isi.videoMessage?.caption || isi.documentMessage?.caption || '').trim();
  const info = isi.extendedTextMessage?.contextInfo || isi.imageMessage?.contextInfo || isi.videoMessage?.contextInfo;
  const grup = jid.endsWith('@g.us');
  const pengirim = msg.key.participant || jid;
  const balas = (text, mentions) => sock.sendMessage(jid, { text, mentions }, { quoted: msg });
  const [, kata = '', arg = ''] = teks.match(/^\.(\S*)\s*([\s\S]*)$/) || [];
  const cmd = kata.toLowerCase();
  const adalahAdmin = async (id, alt) => !!anggota(await meta(sock, jid), [id, alt])?.admin;
  const botAdmin = () => adalahAdmin(sock.user.id, sock.user.lid);
  const hapus = () => sock.sendMessage(jid, { delete: msg.key });

  // penjaga grup
  if (grup) {
    const g = G(jid);
    const c = (g.chat[pengirim] ||= { n: 0 });
    c.n++;
    const riwayat = [...(laju.get(jid + pengirim) || []).filter((t) => Date.now() - t < 7000), Date.now()];
    laju.set(jid + pengirim, riwayat);
    const langgar = g.mute.includes(pengirim) || (g.antispam && riwayat.length > 6) || (g.antivirtex && teks.length > 4000)
      || (g.antifoto && isi.imageMessage) || (g.antistiker && (isi.stickerMessage || isi.lottieStickerMessage));
    if (langgar && !(await adalahAdmin(pengirim, msg.key.participantAlt)) && await botAdmin()) { await hapus(); return true; }
    if (c.n % 20 === 0) simpan();
  }
  if (!cmd || ![...MEDIA, ...ALAT, ...BEBAS, ...ADMIN].includes(cmd)) return false;

  // ----- grup -----
  if (BEBAS.includes(cmd) || ADMIN.includes(cmd)) {
    if (!grup) { await balas('Command ini cuma buat di grup.'); return true; }
    const g = G(jid), m = await meta(sock, jid);
    const admin = await adalahAdmin(pengirim, msg.key.participantAlt);
    if (ADMIN.includes(cmd) && !admin) { await balas('🔒 Khusus admin grup.'); return true; }
    const sasaran = info?.mentionedJid?.[0] || info?.participant;
    const tag = (j) => `@${nomor(j)}`;

    if (cmd === 'rules') await balas(g.rules || 'Belum ada aturan. Admin: .setrules teks');
    else if (cmd === 'listadmin') { const a = m.participants.filter((p) => p.admin).map((p) => p.id); await balas('👑 Admin:\n' + a.map(tag).join('\n'), a); }
    else if (cmd === 'totalchat') {
      const top = Object.entries(g.chat).sort((a, b) => b[1].n - a[1].n).slice(0, 10);
      await balas('💬 Paling rame:\n' + top.map(([j, v], i) => `${i + 1}. ${tag(j)} : ${v.n}`).join('\n'), top.map((t) => t[0]));
    } else if (cmd === 'list') {
      const [sub, nama, ...sisa] = arg.split(/\s+/);
      if (sub === 'add' && admin && nama && sisa.length) { g.list['_' + nama.toLowerCase()] = arg.replace(/^add\s+\S+\s+/i, ''); await balas('✅ Disimpan.'); }
      else if (sub === 'del' && admin && nama) { delete g.list['_' + nama.toLowerCase()]; await balas('✅ Dihapus.'); }
      else if (sub && g.list['_' + sub.toLowerCase()]) await balas(g.list['_' + sub.toLowerCase()]);
      else await balas('📋 Daftar: ' + (Object.keys(g.list).map((k) => k.slice(1)).join(', ') || 'kosong') + '\nLihat: .list nama\nAdmin: .list add nama isi / .list del nama');
    } else if (cmd === 'absen') {
      if (arg.startsWith('mulai') && admin) { g.absen = { judul: arg.slice(5).trim() || 'Absen', hadir: [] }; await balas(`📝 *${g.absen.judul}* dibuka. Ketik .absen`); }
      else if (arg === 'tutup' && admin) { g.absen = null; await balas('Absen ditutup.'); }
      else if (!g.absen) await balas('Belum ada absen. Admin: .absen mulai judul');
      else {
        if (!g.absen.hadir.includes(pengirim)) g.absen.hadir.push(pengirim);
        await balas(`📝 *${g.absen.judul}*\n${g.absen.hadir.map((j, i) => `${i + 1}. ${tag(j)}`).join('\n')}`, g.absen.hadir);
      }
    } else if (cmd === 'poll') {
      const [tanya, ...opsi] = arg.split('|').map((s) => s.trim()).filter(Boolean);
      if (opsi.length < 2 || opsi.length > 12) await balas('Contoh: .poll Main kapan?|Sore|Malam');
      else await sock.sendMessage(jid, { poll: { name: tanya, values: opsi, selectableCount: 1 } });
    } else if (cmd === 'vote') await balas('Pakai .poll pertanyaan|opsi1|opsi2');
    else if (cmd === 'del') {
      if (!info?.stanzaId) await balas('Reply pesan yang mau dihapus.');
      else await sock.sendMessage(jid, { delete: { remoteJid: jid, id: info.stanzaId, participant: info.participant, fromMe: [nomor(sock.user.id), nomor(sock.user.lid)].includes(nomor(info.participant)) } });
    } else if (['setrules', 'setwelcome', 'setleave'].includes(cmd)) {
      g[cmd.slice(3)] = arg;
      await balas(arg ? `✅ Tersimpan.${cmd === 'setwelcome' ? ' Pakai @user dan @grup di teksnya, lalu .welcome on' : ''}` : '✅ Dikembalikan ke bawaan.');
    } else if (['antispam', 'antifoto', 'antistiker', 'antivirtex'].includes(cmd)) {
      if (!['on', 'off'].includes(arg)) await balas(`Contoh: .${cmd} on`);
      else { g[cmd] = arg === 'on'; await balas(`✅ ${cmd} ${arg}`); }
    } else if (cmd === 'jadwaltutup') {
      const jam = arg.replace(/\./g, ':').split(/\s+/);
      if (arg === 'off') { delete g.jadwal; await balas('✅ Jadwal dimatikan.'); }
      else if (jam.length !== 2 || !jam.every((j) => /^([01]\d|2[0-3]):[0-5]\d$/.test(j))) await balas('Contoh: .jadwaltutup 22.00 05.00 (WIB) / .jadwaltutup off');
      else { g.jadwal = jam; await balas(`✅ Tutup ${jam[0]}, buka ${jam[1]} WIB. Bot harus admin.`); }
    } else if (cmd === 'mute' || cmd === 'unmute') {
      const t = sasaran && anggota(m, [sasaran]);
      if (!t || t.admin) await balas('Tag atau reply member (bukan admin).');
      else { g.mute = g.mute.filter((j) => j !== t.id); if (cmd === 'mute') g.mute.push(t.id); await balas(`✅ ${tag(t.id)} ${cmd}`, [t.id]); }
    } else if (cmd === 'pengumuman') {
      const [lama, ...sisa] = arg.split(/\s+/);
      if (!durasi(lama) || !sisa.length) await balas('Contoh: .pengumuman 2j rapat dimulai (d=detik, m=menit, j=jam, h=hari)');
      else { db.ingat.push({ jid, waktu: Date.now() + durasi(lama), teks: '📢 ' + sisa.join(' '), mentions: m.participants.map((p) => p.id) }); await balas('✅ Dijadwalkan.'); }
    } else if (cmd === 'ceksider') {
      const diam = m.participants.filter((p) => !g.chat[p.id]).map((p) => p.id);
      await balas(`👀 Belum pernah chat sejak dihitung (${diam.length}):\n${diam.map(tag).join('\n')}`, diam);
    } else if (cmd === 'listwarn') {
      let w = {};
      try { w = JSON.parse(readFileSync('./grup.json', 'utf8'))[jid]?.warn || {}; } catch {}
      await balas('⚠️ Peringatan:\n' + (Object.entries(w).map(([j, n]) => `${tag(j)} : ${n}/3`).join('\n') || 'bersih'), Object.keys(w));
    }
    simpan();
    return true;
  }

  // ----- media & alat -----
  const kutip = info?.quotedMessage?.ephemeralMessage?.message || info?.quotedMessage;
  const sumber = kutip && Object.keys(kutip).some((k) => /Message$/.test(k) && k !== 'extendedTextMessage') ? kutip : isi;
  const media = sumber.imageMessage || sumber.videoMessage || sumber.audioMessage || sumber.documentMessage;
  const unduh = () => downloadMediaMessage({ key: msg.key, message: sumber }, 'buffer', {});
  const argTeks = arg || kutip?.conversation || kutip?.extendedTextMessage?.text || '';
  const dir = await mkdtemp(join(tmpdir(), 'a-'));
  try {
    if (MEDIA.includes(cmd)) {
      const foto = !!sumber.imageMessage, video = !!sumber.videoMessage, audio = !!sumber.audioMessage;
      const cocok = cmd === 'hd' ? foto : cmd === 'kompres' ? video : video || audio;
      if (!cocok || Number(media?.fileLength || 0) > 50e6) { await balas(`Reply ${cmd === 'hd' ? 'foto' : cmd === 'kompres' ? 'video' : 'video/audio'} (maks 50 MB) pakai .${cmd}`); return true; }
      const ext = cmd === 'hd' ? 'jpg' : cmd === 'tovn' ? 'ogg' : cmd === 'tomp3' || (cmd === 'cut' && audio) ? 'mp3' : 'mp4';
      const masuk = join(dir, 'in'), keluar = join(dir, 'out.' + ext);
      const a = argMedia(cmd, arg.trim(), masuk, keluar);
      if (!a) { await balas('Contoh: .cut 5 15 (detik, maks 10 menit)'); return true; }
      if (cmd === 'hd' && sumber.imageMessage.width * sumber.imageMessage.height > 4e6) { await balas('Fotonya sudah besar.'); return true; }
      await writeFile(masuk, await unduh());
      await run('ffmpeg', a);
      const data = await readFile(keluar);
      await sock.sendMessage(jid, ext === 'jpg' ? { image: data } : ext === 'mp4' ? { video: data } : { audio: data, mimetype: ext === 'ogg' ? 'audio/ogg; codecs=opus' : 'audio/mpeg', ptt: ext === 'ogg' }, { quoted: msg });
    } else if (cmd === 'ping') {
      const u = Math.floor(process.uptime() / 60);
      await balas(`🏓 Pong! ${Math.max(0, Date.now() - Number(msg.messageTimestamp) * 1000)} ms\n⏱️ Aktif ${Math.floor(u / 60)}j ${u % 60}m`);
    } else if (cmd === 'lapor') {
      if (!arg) await balas('Contoh: .lapor fitur ttt error');
      else { const id = await idAsli(sock, pengirim, msg.key.participantAlt || msg.key.remoteJidAlt); await sock.sendMessage(OWNER + '@s.whatsapp.net', { text: `🐞 *Laporan* dari wa.me/${id}\n${arg.slice(0, 500)}` }); await balas('✅ Terkirim ke owner.'); }
    } else if (cmd === 'kalkulator') {
      try { await balas(`🧮 ${hitung(arg)}`); } catch { await balas('Contoh: .kalkulator (5+3)*2'); }
    } else if (cmd === 'password') {
      if (grup) await balas('Pakai di chat pribadi ya.');
      else {
        const huruf = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789!@#$%&*?';
        const n = Math.min(64, Math.max(8, Number(arg) || 14));
        await balas(Array.from({ length: n }, () => huruf[randomInt(huruf.length)]).join(''));
      }
    } else if (cmd === 'hari' || cmd === 'hitungmundur') {
      const q = arg.toLowerCase().trim(), t = tanggalDari(q);
      if (!t) await balas(`Contoh: .${cmd} 17 agustus / 2027-08-17${cmd === 'hitungmundur' ? ' / ' + Object.keys(HARI_BESAR).join(', ') : ''}`);
      else if (cmd === 'hari') await balas(`📅 ${tampil(t)}`);
      else {
        const n = Math.round((Date.parse(t) - Date.parse(wib().slice(0, 10))) / 86400000);
        await balas(`⏳ ${n >= 0 ? n + ' hari lagi' : -n + ' hari yang lalu'} (${tampil(t)})${['ramadan', 'lebaran'].includes(q) ? '\n_Perkiraan, menunggu sidang isbat._' : ''}`);
      }
    } else if (cmd === 'ingatkan') {
      const [lama, ...sisa] = arg.split(/\s+/);
      if (!durasi(lama) || !sisa.length) await balas('Contoh: .ingatkan 10m matiin kompor (d, m, j, h)');
      else if (db.ingat.length >= 200) await balas('Antrean pengingat penuh.');
      else { db.ingat.push({ jid, waktu: Date.now() + durasi(lama), teks: `⏰ @${nomor(pengirim)} ${sisa.join(' ')}`, mentions: [pengirim] }); simpan(); await balas('✅ Siap, nanti diingatkan.'); }
    } else if (cmd === 'tr') {
      const m = arg.match(/^([a-z]{2})(?:\s+([\s\S]+))?$/i);
      const isiTeks = m?.[2] || kutip?.conversation || kutip?.extendedTextMessage?.text;
      if (!m || !isiTeks) await balas('Contoh: .tr en aku lapar, atau reply chat: .tr id');
      else { const r = await ambil(`https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${m[1]}&dt=t&q=${encodeURIComponent(isiTeks.slice(0, 1500))}`); await balas(r[0].map((x) => x[0]).join('')); }
    } else if (cmd === 'wiki') {
      if (!argTeks) await balas('Contoh: .wiki borobudur');
      else {
        const r = await ambil(`https://id.wikipedia.org/w/api.php?action=query&format=json&generator=search&gsrlimit=1&prop=extracts&exintro&explaintext&redirects=1&gsrsearch=${encodeURIComponent(argTeks)}`);
        const h = Object.values(r.query?.pages || {})[0];
        await balas(h ? `📖 *${h.title}*\n\n${h.extract.slice(0, 1200)}\n\n_Sumber: Wikipedia_` : 'Nggak ketemu.');
      }
    } else if (cmd === 'kbbi') {
      if (!arg) await balas('Contoh: .kbbi rumah');
      else {
        const r = await ambil(`https://id.wiktionary.org/w/api.php?action=query&format=json&prop=extracts&explaintext&titles=${encodeURIComponent(arg.toLowerCase().trim())}`);
        const h = Object.values(r.query.pages)[0];
        await balas(h.extract ? `${h.extract.slice(0, 900)}\n\n_Sumber: Wiktionary, bukan KBBI resmi_` : 'Nggak ketemu.');
      }
    } else if (cmd === 'sholat') {
      if (!arg) await balas('Contoh: .sholat semarang');
      else {
        const r = await ambil(`https://api.aladhan.com/v1/timingsByCity?city=${encodeURIComponent(arg)}&country=Indonesia&method=20`);
        const t = r.data.timings;
        await balas(`🕌 *${arg}* (${r.data.date.readable})\nImsak ${t.Imsak}\nSubuh ${t.Fajr}\nDzuhur ${t.Dhuhr}\nAshar ${t.Asr}\nMaghrib ${t.Maghrib}\nIsya ${t.Isha}`);
      }
    } else if (cmd === 'cuaca') {
      if (!arg) await balas('Contoh: .cuaca semarang');
      else {
        const r = await ambil(`https://wttr.in/${encodeURIComponent(arg)}?format=j1&lang=id`), c = r.current_condition[0];
        await balas(`🌦️ *${arg}*\n${c.lang_id?.[0]?.value || c.weatherDesc[0].value}\n🌡️ ${c.temp_C}°C (terasa ${c.FeelsLikeC}°C)\n💧 ${c.humidity}%`);
      }
    } else if (cmd === 'gempa') {
      const g = (await ambil('https://data.bmkg.go.id/DataMKG/TEWS/autogempa.json')).Infogempa.gempa;
      await balas(`🌏 *Gempa terbaru*\n${g.Tanggal} ${g.Jam}\nM ${g.Magnitude}, kedalaman ${g.Kedalaman}\n${g.Wilayah}\n${g.Potensi}\n\n_Sumber: BMKG_`);
    } else if (cmd === 'kurs') {
      const [j = '1', dari = 'USD'] = arg.split(/\s+/).filter(Boolean);
      const r = await ambil(`https://open.er-api.com/v6/latest/${encodeURIComponent(dari.toUpperCase())}`);
      if (!r.rates?.IDR || !(Number(j) > 0)) await balas('Contoh: .kurs 10 usd');
      else await balas(`💱 ${j} ${dari.toUpperCase()} = Rp ${Math.round(j * r.rates.IDR).toLocaleString('id-ID')}`);
    } else if (cmd === 'qr') {
      if (!argTeks) await balas('Contoh: .qr https://google.com');
      else { const QR = (await import('qrcode')).default; await sock.sendMessage(jid, { image: await QR.toBuffer(argTeks, { width: 600, margin: 2 }) }, { quoted: msg }); }
    } else if (cmd === 'readqr') {
      if (!sumber.imageMessage) await balas('Reply foto QR pakai .readqr');
      else {
        const jsQR = (await import('jsqr')).default, img = await loadImage(await unduh());
        const c = createCanvas(img.width, img.height), x = c.getContext('2d');
        x.drawImage(img, 0, 0);
        const h = jsQR(x.getImageData(0, 0, img.width, img.height).data, img.width, img.height);
        await balas(h ? `🔍 ${h.data}` : 'QR nggak kebaca.');
      }
    } else if (cmd === 'ocr') {
      if (!sumber.imageMessage) await balas('Reply foto tulisan pakai .ocr');
      else {
        await balas('Lagi dibaca...');
        const { createWorker } = await import('tesseract.js');
        const w = await createWorker(['ind', 'eng']);
        try { const { data } = await w.recognize(await unduh()); await balas(data.text.trim() || 'Nggak ada tulisan kebaca.'); }
        finally { await w.terminate(); }
      }
    } else if (cmd === 'shortlink' || cmd === 'ssweb') {
      let u;
      try { u = new URL(arg.trim()); } catch {}
      if (!u || !/^https?:$/.test(u.protocol)) await balas(`Contoh: .${cmd} https://google.com`);
      else if (cmd === 'shortlink') await balas(await ambil('https://is.gd/create.php?format=simple&url=' + encodeURIComponent(u.href), 'text'));
      else await sock.sendMessage(jid, { image: Buffer.from(await ambil('https://image.thum.io/get/width/900/crop/1200/png/' + u.href, 'arrayBuffer')), caption: u.href }, { quoted: msg });
    } else if (cmd === 'topdf') {
      const kunci = jid + pengirim, daftar = halamanPdf.get(kunci) || [];
      if (arg === 'selesai') {
        if (!daftar.length) await balas('Belum ada foto.');
        else { await sock.sendMessage(jid, { document: buatPdf(daftar), mimetype: 'application/pdf', fileName: 'tugas.pdf' }, { quoted: msg }); halamanPdf.delete(kunci); }
      } else if (arg === 'batal') { halamanPdf.delete(kunci); await balas('Dibatalkan.'); }
      else if (!sumber.imageMessage) await balas('Reply foto pakai .topdf (satu-satu), lalu .topdf selesai');
      else if (daftar.length >= 20) await balas('Maksimal 20 halaman. Ketik .topdf selesai');
      else { daftar.push(await keJpg(await unduh())); halamanPdf.set(kunci, daftar); await balas(`📄 Halaman ${daftar.length} masuk. Lanjut, atau .topdf selesai`); }
    }
  } catch (e) {
    console.log('Error', cmd, e.message);
    await balas('Gagal. Coba lagi nanti, bisa jadi layanannya lagi error.');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
  return true;
}
