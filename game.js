// ===== ELZZ BOT: game, RPG, level, owner =====
import { readFileSync, writeFileSync, renameSync } from 'node:fs';
import { createCanvas, loadImage } from '@napi-rs/canvas';

export const OWNER = '6289666485923';
const FILE = './data.json';
const MAX = 61, BATAS_XP = 3000;
let db = {};
try { db = JSON.parse(readFileSync(FILE, 'utf8')); }
catch (e) { if (e.code !== 'ENOENT') throw new Error('data.json rusak, jangan ditimpa: ' + e.message); }
export const simpan = () => { writeFileSync(FILE + '.tmp', JSON.stringify(db)); renameSync(FILE + '.tmp', FILE); };

const nomor = (j) => (j || '').split('@')[0].split(':')[0];
export async function idAsli(sock, jid, alt) {
  for (const j of [alt, jid]) if (j?.endsWith('@s.whatsapp.net')) return nomor(j);
  if (jid?.endsWith('@lid')) {
    const pn = await sock.signalRepository?.lidMapping?.getPNForLID(jid).catch(() => null);
    if (pn) return nomor(pn);
  }
  return nomor(jid);
}
export const P = (id, nama) => {
  const p = (db[id] ||= { nama: 'Pemain', level: 1, xp: 0, koin: 0, tas: {}, alat: {}, waktu: {}, hari: '', xpHari: 0 });
  if (nama) p.nama = nama;
  return p;
};
const butuh = (l) => 100 + 6 * l * l;
const gelar = (l) => ['Pemula', 'Petualang', 'Pejuang', 'Ksatria', 'Master', 'Legenda', 'MITOS'][Math.min(6, Math.floor((l - 1) / 10))];
const hariIni = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });

function naik(p, xp, dibatasi = true) {
  if (dibatasi) {
    if (p.hari !== hariIni()) { p.hari = hariIni(); p.xpHari = 0; }
    xp = Math.min(xp, BATAS_XP - p.xpHari);
    p.xpHari += xp;
  }
  const awal = p.level;
  p.xp += xp;
  while (p.level < MAX && p.xp >= butuh(p.level)) p.xp -= butuh(p.level++);
  if (p.level >= MAX) p.xp = 0;
  return { xp, info: p.level > awal ? `\n🎉 *NAIK LEVEL ${p.level}* (${gelar(p.level)})` : '' };
}
function hadiah(p, xp, koin) {
  const r = naik(p, xp);
  p.koin += koin;
  simpan();
  return `+${r.xp} XP, +${koin} koin${r.info}`;
}

// ----- gambar: hitam putih + sedikit ungu neon -----
const UNGU = '#b026ff';
function dasar(w, h) {
  const c = createCanvas(w, h), x = c.getContext('2d');
  x.fillStyle = '#0a0a0c';
  x.fillRect(0, 0, w, h);
  x.strokeStyle = 'rgba(255,255,255,0.05)';
  for (let i = -h; i < w; i += 28) { x.beginPath(); x.moveTo(i, h); x.lineTo(i + h, 0); x.stroke(); }
  x.shadowColor = UNGU;
  x.shadowBlur = 18;
  x.strokeStyle = UNGU;
  x.lineWidth = 2;
  x.strokeRect(14, 14, w - 28, h - 28);
  x.shadowBlur = 0;
  return [c, x];
}
function tulis(x, teks, px, py, ukuran, { warna = 'white', rata = 'center', font = 'Tebal', maks, neon } = {}) {
  x.font = `${ukuran}px ${font}, Emoji`;
  x.fillStyle = warna;
  x.textAlign = rata;
  x.textBaseline = 'middle';
  if (neon) { x.shadowColor = UNGU; x.shadowBlur = 16; }
  x.fillText(teks, px, py, maks);
  x.shadowBlur = 0;
}
export function banner(judul = 'ELZZ BOT', sub = 'stiker • game • grup • download') {
  const [c, x] = dasar(900, 360);
  tulis(x, judul, 450, 165, judul.length > 10 ? 76 : 104, { neon: true, maks: 820 });
  x.fillStyle = UNGU;
  x.fillRect(370, 236, 160, 3);
  tulis(x, sub, 450, 285, 30, { warna: '#c9c9d1', font: 'Biasa', maks: 820 });
  return c.toBuffer('image/png');
}
function papan(g) {
  const [c, x] = dasar(600, 700);
  tulis(x, 'ELZZ • TIC TAC TOE', 300, 60, 36, { neon: true });
  x.fillStyle = '#ffffff';
  for (const i of [1, 2]) { x.fillRect(60 + i * 160 - 2, 120, 4, 480); x.fillRect(60, 120 + i * 160 - 2, 480, 4); }
  g.isi.forEach((v, i) => {
    const px = 140 + (i % 3) * 160, py = 200 + Math.floor(i / 3) * 160;
    if (!v) tulis(x, String(i + 1), px, py, 40, { warna: '#55555f' });
    else tulis(x, v, px, py, 110, { warna: v === 'X' ? 'white' : UNGU, neon: v === 'O' });
  });
  tulis(x, `Giliran: ${g.giliran ? 'O' : 'X'}`, 300, 645, 30, { warna: '#c9c9d1' });
  return c.toBuffer('image/png');
}
async function profil(sock, jid, id) {
  const p = P(id);
  const [c, x] = dasar(900, 500);
  let foto;
  try {
    const url = await sock.profilePictureUrl(jid, 'image');
    foto = await loadImage(Buffer.from(await (await fetch(url, { signal: AbortSignal.timeout(15000) })).arrayBuffer()));
  } catch {}
  x.save();
  x.beginPath();
  x.arc(170, 190, 105, 0, Math.PI * 2);
  x.clip();
  if (foto) x.drawImage(foto, 65, 85, 210, 210);
  else { x.fillStyle = '#1c1c22'; x.fillRect(65, 85, 210, 210); tulis(x, [...p.nama][0] || '?', 170, 190, 100); }
  x.restore();
  x.strokeStyle = UNGU;
  x.lineWidth = 4;
  x.beginPath();
  x.arc(170, 190, 111, 0, Math.PI * 2);
  x.stroke();
  const rank = Object.keys(db).sort((a, b) => db[b].level - db[a].level || db[b].xp - db[a].xp).indexOf(id) + 1;
  const kiri = { rata: 'left', maks: 540 };
  tulis(x, p.nama + (p.premium ? ' ⭐' : ''), 320, 110, 48, kiri);
  tulis(x, id === OWNER ? '👑 OWNER' : gelar(p.level), 320, 165, 30, { ...kiri, warna: UNGU });
  tulis(x, `Level ${p.level}`, 320, 235, 40, kiri);
  tulis(x, `Koin ${p.koin.toLocaleString('id-ID')}   •   Peringkat #${rank}`, 320, 290, 28, { ...kiri, warna: '#c9c9d1' });
  const perlu = butuh(p.level), rasio = p.level >= MAX ? 1 : p.xp / perlu;
  x.fillStyle = '#23232b';
  x.fillRect(60, 370, 780, 32);
  x.fillStyle = UNGU;
  x.fillRect(60, 370, 780 * rasio, 32);
  tulis(x, p.level >= MAX ? 'LEVEL MAKSIMAL' : `${p.xp} / ${perlu} XP`, 450, 435, 28);
  return c.toBuffer('image/png');
}

// ----- bank soal -----
const acak = (a) => a[Math.floor(Math.random() * a.length)];
const KATA = [['Alat buat lihat waktu', 'jam'], ['Hewan berleher panjang', 'jerapah'], ['Dipakai saat hujan', 'payung'], ['Ibu kota Jawa Barat', 'bandung'], ['Buah berduri yang baunya tajam', 'durian'], ['Kendaraan beroda dua tanpa mesin', 'sepeda'], ['Planet tempat kita tinggal', 'bumi'], ['Alat untuk memotong kertas', 'gunting'], ['Tempat menyimpan makanan biar dingin', 'kulkas'], ['Hewan yang bisa berubah warna', 'bunglon'], ['Penerang malam di langit', 'bulan'], ['Alat musik petik bersenar enam', 'gitar']];
const GAMBAR = [['🌧️🏹', 'pelangi'], ['🏠🤒', 'rumah sakit'], ['☀️🌻', 'bunga matahari'], ['🦷🖌️', 'sikat gigi'], ['🔥🗻', 'gunung api'], ['👁️👓', 'kacamata'], ['🚗🔥', 'kereta api'], ['🐟🦈', 'ikan hiu'], ['📚🏠', 'perpustakaan'], ['⚽🥅', 'sepak bola'], ['🌙🍰', 'terang bulan'], ['🔑🐔', 'kunci']];
const FAMILY = [['Benda yang dibawa ke sekolah', ['buku', 'pulpen', 'tas', 'pensil', 'penghapus']], ['Hewan peliharaan', ['kucing', 'anjing', 'ikan', 'burung', 'hamster']], ['Yang ada di dapur', ['kompor', 'panci', 'pisau', 'piring', 'wajan']], ['Minuman favorit', ['kopi', 'teh', 'susu', 'jus', 'air']], ['Alat transportasi', ['motor', 'mobil', 'kereta', 'pesawat', 'kapal']]];
const TRUTH = ['Siapa orang terakhir yang kamu stalking?', 'Hal paling malu-maluin yang pernah kamu lakuin?', 'Pernah pura-pura sibuk biar nggak diajak? Ceritain.', 'Lagu apa yang diam-diam kamu suka?', 'Kebohongan paling receh yang pernah kamu bilang?', 'Apa isi pencarian terakhirmu?'];
const DARE = ['Kirim VN nyanyi 10 detik.', 'Ganti nama WA jadi "Anak Baik" 10 menit.', 'Puji member di atas kamu.', 'Kirim stiker paling aneh yang kamu punya.', 'Ketik pakai huruf kapital selama 3 chat.', 'Ceritain mimpi terakhirmu.'];
const BARANG = { ikankecil: 20, ikanbesar: 60, hiu: 250, batu: 10, besi: 45, emas: 150, berlian: 600 };
const TOKO = { pancingemas: 3000, beliungemas: 5000 };
export const TOLAK = ['🚫 Eits, lu siapa? KTP owner-nya mana?', '😹 Mau jadi owner? Daftar dulu di kelurahan.', '🔒 Pintu ini cuma kebuka buat bos.', '🤨 Ketahuan ngintip menu rahasia. Gw catet ya.', '🗿 Akses ditolak. Coba lagi setelah jadi sultan.', '🐔 Ayam aja tahu itu bukan kandang lu.', '👮 Berhenti! Area khusus yang punya bot.', '🧢 Ngaku owner? Cap dulu deh.', '🛌 Bangun, lu lagi mimpi jadi owner.', '📵 Nomor yang anda tuju bukan owner.', '🥲 Kasihan, pengen ya? Nggak bisa.', '🕵️ Penyusup terdeteksi. Balik ke barisan.', '🍳 Owner bukan, masak telur aja sana.', '🎫 Tiket VIP lu palsu, bang.', '🙅 Nggak dulu. Bos gw cuma satu.'];
let tolakLalu = -1;

const kuis = new Map(), duel = new Map();
const OWNER_CMD = ['ownermenu', 'givekoin', 'givexp', 'setlevel', 'giveitem', 'premium', 'ban', 'unban', 'resetplayer', 'broadcast', 'backup'];
const GAME_CMD = ['profile', 'profil', 'top', 'owner', 'tebakkata', 'math', 'tebakgambar', 'family100', 'nyerah', 'ttt', 'tictactoe', 'suit', 'truth', 'dare', 'daily', 'mancing', 'nambang', 'jual', 'toko', 'beli', 'tas'];

export const MENU_GAME = [
  ['🎮 GAME', ['.tebakkata', '.math', '.tebakgambar', '.family100', '.nyerah', '.ttt @lawan', '.suit @lawan', '.truth', '.dare']],
  ['⚔️ RPG', ['.profile', '.top', '.daily', '.mancing', '.nambang', '.jual', '.toko', '.beli nama', '.tas']],
  ['📞 KONTAK', ['.owner']],
];

// true = pesan sudah diurus
export async function game(sock, msg, jid) {
  const isi = msg.message?.ephemeralMessage?.message || msg.message;
  const teks = (isi?.conversation || isi?.extendedTextMessage?.text || isi?.imageMessage?.caption || isi?.videoMessage?.caption || '').trim();
  if (!teks) return false;
  const pengirim = msg.key.participant || jid;
  const id = await idAsli(sock, pengirim, msg.key.participant ? msg.key.participantAlt : msg.key.remoteJidAlt);
  const [, kata = '', arg = ''] = teks.match(/^\.(\S*)\s*([\s\S]*)$/) || [];
  const cmd = kata.toLowerCase(), kecil = teks.toLowerCase();
  const balas = (text, mentions) => sock.sendMessage(jid, { text, mentions }, { quoted: msg });
  const kirim = (image, caption, mentions) => sock.sendMessage(jid, { image, caption, mentions }, { quoted: msg });
  if (cmd && id !== OWNER && db[id]?.ban) return true;

  // jawaban kuis
  const q = kuis.get(jid);
  if (q && !cmd) {
    const i = q.jawab.indexOf(kecil);
    if (i >= 0) {
      q.jawab.splice(i, 1);
      const h = hadiah(P(id, msg.pushName), q.xp, q.koin);
      if (!q.jawab.length) { clearTimeout(q.timer); kuis.delete(jid); }
      await balas(`✅ *${kecil}* benar! ${h}${kuis.has(jid) ? `\nSisa ${q.jawab.length} jawaban.` : ''}`);
      return true;
    }
  }

  // duel
  const cariDuel = () => duel.get(jid) || [...duel.values()].find((d) => d.jenis === 'suit' && d.main && !jid.endsWith('@g.us') && d.id.includes(id));
  const d = !cmd && cariDuel();
  if (d) {
    const n = d.id.indexOf(id);
    if (!d.main && n === 1 && (kecil === 'terima' || kecil === 'tolak')) {
      if (kecil === 'tolak') { clearTimeout(d.timer); duel.delete(d.grup); await balas('Tantangan ditolak.'); return true; }
      d.main = true;
      d.batas(180000);
      if (d.jenis === 'ttt') await kirim(papan(d), `X: @${nomor(d.jid[0])}\nO: @${nomor(d.jid[1])}\nKetik angka 1-9. Ketik *menyerah* buat udahan.`, d.jid);
      else await balas('Diterima! Kalian berdua chat pribadi bot: *batu*, *gunting*, atau *kertas*.');
      return true;
    }
    if (d.main && n >= 0 && d.jenis === 'ttt' && jid === d.grup) {
      const selesai = () => { clearTimeout(d.timer); duel.delete(d.grup); };
      if (kecil === 'menyerah') { selesai(); await balas(`🏳️ Menyerah. Pemenang: @${nomor(d.jid[1 - n])}`, [d.jid[1 - n]]); return true; }
      const k = Number(kecil) - 1;
      if (!/^[1-9]$/.test(kecil) || n !== d.giliran || d.isi[k]) return false;
      d.isi[k] = n ? 'O' : 'X';
      const menang = ['012', '345', '678', '036', '147', '258', '048', '246'].some((g) => [...g].every((i) => d.isi[i] === d.isi[k]));
      d.giliran = 1 - n;
      if (menang) { selesai(); await kirim(papan(d), `🏆 @${nomor(d.jid[n])} menang! ${hadiah(P(id), 60, 50)}`, [d.jid[n]]); }
      else if (d.isi.every(Boolean)) { selesai(); await kirim(papan(d), '🤝 Seri!'); }
      else { d.batas(180000); await kirim(papan(d), `Giliran @${nomor(d.jid[d.giliran])}`, [d.jid[d.giliran]]); }
      return true;
    }
    if (d.main && n >= 0 && d.jenis === 'suit' && !jid.endsWith('@g.us') && ['batu', 'gunting', 'kertas'].includes(kecil)) {
      d.pilih[n] = kecil;
      await balas('Pilihan dikunci 🔒');
      if (d.pilih[0] && d.pilih[1]) {
        clearTimeout(d.timer);
        duel.delete(d.grup);
        const lawan = { batu: 'gunting', gunting: 'kertas', kertas: 'batu' };
        const w = d.pilih[0] === d.pilih[1] ? -1 : lawan[d.pilih[0]] === d.pilih[1] ? 0 : 1;
        const hasil = w < 0 ? '🤝 Seri!' : `🏆 @${nomor(d.jid[w])} menang! ${hadiah(P(d.id[w]), 20, 20)}`;
        await sock.sendMessage(d.grup, { image: banner('SUIT', `${d.pilih[0]}  vs  ${d.pilih[1]}`), caption: hasil, mentions: d.jid });
      }
      return true;
    }
  }
  if (!cmd || ![...GAME_CMD, ...OWNER_CMD].includes(cmd)) return false;

  const info = isi?.extendedTextMessage?.contextInfo;
  const sasaran = info?.mentionedJid?.[0] || info?.participant;

  if (OWNER_CMD.includes(cmd)) {
    if (id !== OWNER) {
      let n;
      do n = Math.floor(Math.random() * TOLAK.length); while (n === tolakLalu);
      tolakLalu = n;
      await balas(TOLAK[n]);
      return true;
    }
    if (cmd === 'ownermenu') {
      await kirim(banner('OWNER PANEL', 'khusus bos'), '╭─「 👑 *OWNER* 」\n│ ◦ .givekoin @orang 500\n│ ◦ .givexp @orang 500\n│ ◦ .setlevel @orang 20\n│ ◦ .giveitem @orang pancingemas\n│ ◦ .premium @orang\n│ ◦ .ban @orang\n│ ◦ .unban @orang\n│ ◦ .resetplayer @orang\n│ ◦ .broadcast teks\n│ ◦ .backup\n╰────────────\n_Bisa reply, tag, atau tulis nomor 62xxx_');
      return true;
    }
    if (cmd === 'backup') {
      simpan();
      await sock.sendMessage(msg.key.participant || jid, { document: readFileSync(FILE), mimetype: 'application/json', fileName: 'data.json' });
      return true;
    }
    if (cmd === 'broadcast') {
      if (!arg) { await balas('Contoh: .broadcast halo semua'); return true; }
      const grup = Object.keys(await sock.groupFetchAllParticipating());
      for (const g of grup) { await sock.sendMessage(g, { text: `📢 *INFO OWNER*\n\n${arg}` }); await new Promise((r) => setTimeout(r, 3000)); }
      await balas(`✅ Terkirim ke ${grup.length} grup.`);
      return true;
    }
    const nomorTulis = arg.match(/^\+?(62\d{7,13}|0\d{8,13})/)?.[1]?.replace(/^0/, '62');
    const t = sasaran ? await idAsli(sock, sasaran) : nomorTulis;
    if (!t) { await balas(`Tag, reply, atau tulis nomor. Contoh: .${cmd} @orang`); return true; }
    const nilai = arg.trim().split(/\s+/).pop().toLowerCase();
    const angka = Number(nilai);
    const p = P(t);
    if (['givekoin', 'givexp', 'setlevel'].includes(cmd) && !(Number.isInteger(angka) && Math.abs(angka) <= 1e7)) { await balas(`Tulis angkanya. Contoh: .${cmd} @orang 100`); return true; }
    if (cmd === 'givekoin') p.koin = Math.max(0, p.koin + angka);
    if (cmd === 'givexp') naik(p, Math.max(0, angka), false);
    if (cmd === 'setlevel') { p.level = Math.min(MAX, Math.max(1, angka)); p.xp = 0; }
    if (cmd === 'giveitem') {
      if (TOKO[nilai]) p.alat[nilai] = true;
      else if (BARANG[nilai]) p.tas[nilai] = (p.tas[nilai] || 0) + 1;
      else { await balas('Item: ' + [...Object.keys(TOKO), ...Object.keys(BARANG)].join(', ')); return true; }
    }
    if (cmd === 'premium') p.premium = !p.premium;
    if (cmd === 'ban') p.ban = true;
    if (cmd === 'unban') p.ban = false;
    if (cmd === 'resetplayer') delete db[t];
    simpan();
    await balas(`✅ ${cmd} beres.${cmd === 'premium' ? (p.premium ? ' Premium aktif.' : ' Premium dicabut.') : ''}`);
    return true;
  }

  if (cmd === 'owner') { await kirim(banner('OWNER', 'ELZZ BOT'), `👑 Chat owner:\nhttps://wa.me/${OWNER}`); return true; }
  if (cmd === 'truth' || cmd === 'dare') { await kirim(banner(cmd.toUpperCase(), 'ELZZ GAME'), acak(cmd === 'truth' ? TRUTH : DARE)); return true; }

  const p = P(id, msg.pushName);
  if (['tebakkata', 'math', 'tebakgambar', 'family100'].includes(cmd)) {
    if (kuis.has(jid)) { await balas('Masih ada soal yang belum kejawab. Ketik .nyerah buat ganti.'); return true; }
    let soal, jawab, xp = 40, koin = 30, judul = 'TEBAK KATA';
    if (cmd === 'tebakkata') { const [s, j] = acak(KATA); soal = `${s}\n(${j.length} huruf, awalan *${j[0]}*)`; jawab = [j]; }
    if (cmd === 'tebakgambar') { const [s, j] = acak(GAMBAR); judul = 'TEBAK GAMBAR'; soal = `${s}\nGambar di atas artinya apa? (${j.length} karakter)`; jawab = [j]; }
    if (cmd === 'math') {
      const a = 2 + Math.floor(Math.random() * 40), b = 2 + Math.floor(Math.random() * 12), op = acak(['+', '-', 'x']);
      judul = 'MATH'; soal = `Berapa ${a} ${op} ${b} ?`; jawab = [String(op === '+' ? a + b : op === '-' ? a - b : a * b)]; xp = 30; koin = 20;
    }
    if (cmd === 'family100') { const [s, j] = acak(FAMILY); judul = 'FAMILY 100'; soal = `${s} (${j.length} jawaban)`; jawab = [...j]; xp = 25; koin = 15; }
    const q2 = { jawab, xp, koin };
    q2.timer = setTimeout(() => {
      kuis.delete(jid);
      sock.sendMessage(jid, { text: `⏰ Waktu habis. Jawaban: ${q2.jawab.join(', ')}` }).catch(() => {});
    }, 60000);
    kuis.set(jid, q2);
    await kirim(banner(judul, 'ELZZ GAME • 60 detik'), `${soal}\n\nLangsung ketik jawabannya.`);
    return true;
  }
  if (cmd === 'nyerah') {
    if (!q) { await balas('Nggak ada soal.'); return true; }
    clearTimeout(q.timer);
    kuis.delete(jid);
    await balas(`Jawabannya: ${q.jawab.join(', ')}`);
    return true;
  }
  if (cmd === 'ttt' || cmd === 'tictactoe' || cmd === 'suit') {
    if (!jid.endsWith('@g.us')) { await balas('Duel cuma bisa di grup.'); return true; }
    if (duel.has(jid)) { await balas('Masih ada duel di grup ini.'); return true; }
    const t = sasaran && await idAsli(sock, sasaran);
    const bot = [nomor(sock.user?.id), nomor(sock.user?.lid)];
    if (!t || t === id || bot.includes(nomor(sasaran))) { await balas(`Tag lawannya. Contoh: .${cmd} @teman`); return true; }
    const baru = { jenis: cmd === 'suit' ? 'suit' : 'ttt', grup: jid, id: [id, t], jid: [pengirim, sasaran], isi: Array(9).fill(''), giliran: 0, pilih: [], main: false };
    baru.batas = (ms) => {
      clearTimeout(baru.timer);
      baru.timer = setTimeout(() => { duel.delete(jid); sock.sendMessage(jid, { text: '⏰ Duel hangus.' }).catch(() => {}); }, ms);
    };
    baru.batas(60000);
    duel.set(jid, baru);
    await kirim(banner(baru.jenis === 'ttt' ? 'TIC TAC TOE' : 'SUIT', 'ELZZ DUEL'), `@${nomor(sasaran)}, ditantang @${nomor(pengirim)}!\nKetik *terima* atau *tolak* (60 detik).`, baru.jid);
    return true;
  }

  // RPG
  if (cmd === 'profile' || cmd === 'profil') {
    const t = sasaran ? await idAsli(sock, sasaran) : id;
    P(t);
    simpan();
    await kirim(await profil(sock, sasaran || pengirim, t), `*ELZZ PROFILE*${t === id ? `\nXP hari ini: ${p.hari === hariIni() ? p.xpHari : 0}/${BATAS_XP}` : ''}`);
    return true;
  }
  if (cmd === 'top') {
    const urut = Object.values(db).sort((a, b) => b.level - a.level || b.xp - a.xp).slice(0, 10);
    await kirim(banner('LEADERBOARD', 'ELZZ BOT'), urut.map((u, i) => `${['🥇', '🥈', '🥉'][i] || i + 1 + '.'} ${u.nama} • Lv ${u.level} • ${u.koin} koin`).join('\n'));
    return true;
  }
  const tunggu = (nama, detik) => {
    const sisa = Math.ceil(((p.waktu[nama] || 0) + detik * 1000 - Date.now()) / 1000);
    if (sisa > 0) return sisa;
    p.waktu[nama] = Date.now();
    return 0;
  };
  if (cmd === 'daily') {
    const sisa = tunggu('daily', 86400);
    if (sisa) { await balas(`⏳ Balik lagi ${Math.ceil(sisa / 3600)} jam lagi.`); return true; }
    const r = naik(p, 200, false);
    p.koin += 200;
    simpan();
    await balas(`🎁 Hadiah harian: +200 XP, +200 koin${r.info}`);
    return true;
  }
  if (cmd === 'mancing' || cmd === 'nambang') {
    const sisa = tunggu(cmd, (cmd === 'mancing' ? 60 : 90) / (p.premium ? 2 : 1));
    if (sisa) { await balas(`⏳ Tunggu ${sisa} detik.`); return true; }
    const emas = p.alat[cmd === 'mancing' ? 'pancingemas' : 'beliungemas'];
    const r = Math.random() * (emas ? 0.7 : 1);
    const dapat = cmd === 'mancing' ? (r < 0.07 ? 'hiu' : r < 0.35 ? 'ikanbesar' : 'ikankecil') : (r < 0.03 ? 'berlian' : r < 0.15 ? 'emas' : r < 0.45 ? 'besi' : 'batu');
    p.tas[dapat] = (p.tas[dapat] || 0) + 1;
    await balas(`${cmd === 'mancing' ? '🎣' : '⛏️'} Dapat *${dapat}*! ${hadiah(p, 15 + Math.floor(Math.random() * 26), 0)}`);
    return true;
  }
  if (cmd === 'tas') {
    const isiTas = Object.entries(p.tas).filter(([, n]) => n).map(([b, n]) => `◦ ${b} x${n}`).join('\n') || 'kosong';
    await balas(`🎒 *TAS ${p.nama}*\n${isiTas}\nAlat: ${Object.keys(p.alat).join(', ') || '-'}\n💰 ${p.koin} koin`);
    return true;
  }
  if (cmd === 'jual') {
    const total = Object.entries(p.tas).reduce((s, [b, n]) => s + (BARANG[b] || 0) * n, 0);
    p.tas = {};
    p.koin += total;
    simpan();
    await balas(total ? `💰 Terjual semua: +${total} koin` : 'Tas kosong.');
    return true;
  }
  if (cmd === 'toko') {
    await kirim(banner('TOKO', 'ELZZ RPG'), Object.entries(TOKO).map(([b, h]) => `◦ ${b} : ${h} koin`).join('\n') + '\n\nBeli: .beli pancingemas');
    return true;
  }
  if (cmd === 'beli') {
    const b = arg.toLowerCase().trim();
    if (!TOKO[b]) await balas('Lihat daftar di .toko');
    else if (p.alat[b]) await balas('Sudah punya.');
    else if (p.koin < TOKO[b]) await balas('Koin kurang.');
    else { p.koin -= TOKO[b]; p.alat[b] = true; simpan(); await balas(`✅ Beli ${b} berhasil.`); }
    return true;
  }
  return false;
}
