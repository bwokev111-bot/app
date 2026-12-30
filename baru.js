// ===== fitur tambahan 30 Des =====
import { readFileSync, writeFileSync, renameSync } from 'node:fs';
import { statfs } from 'node:fs/promises';
import { downloadMediaMessage } from '@whiskeysockets/baileys';
import { idAsli, OWNER, P, simpan as simpanData, TOLAK, banner } from './game.js';

const FILE = './baru.json';
let db = { self: false, anticall: true, off: {}, grup: {}, unduh: {}, sw: [], jadwal: [], confess: {}, tolakConfess: [], sewa: '' };
try { db = { ...db, ...JSON.parse(readFileSync(FILE, 'utf8')) }; } catch (e) { if (e.code !== 'ENOENT') throw e; }
const simpan = () => { writeFileSync(FILE + '.tmp', JSON.stringify(db)); renameSync(FILE + '.tmp', FILE); };

const galat = [];
const logAsli = console.log;
console.log = (...a) => { if (String(a[0]).startsWith('Error')) { galat.push(a.join(' ').slice(0, 150)); galat.splice(0, galat.length - 5); } logAsli(...a); };

const nomor = (j) => (j || '').split('@')[0].split(':')[0];
const wib = () => new Date(Date.now() + 7 * 3600000).toISOString();
const rp = (n) => n.toLocaleString('id-ID');
const simpananPesan = new Map();
const lambat = new Map();
const KASAR = /(anjing|bangsat|kontol|memek|ngentot|goblok|tolol|jancok|bunuh|mati aja)/i;
let tolakLalu = -1;

const OWNER_CMD = ['self', 'public', 'restart', 'block', 'unblock', 'setpp', 'join', 'leave', 'panel', 'setsewa', 'anticall', 'sw', 'addsw', 'delsw', 'jadwalsw', 'sendchat'];
const ADMIN_CMD = ['off', 'on', 'antiedit', 'antihapus', 'slowmode', 'setnamagc', 'setdesk', 'setppgc', 'giveaway', 'pesanterjadwal'];
const BEBAS_CMD = ['confess', 'menfess', 'balas', 'tolakconfess', 'ikut', 'ulangtahun', 'rank', 'transfer', 'kerja', 'misi', 'upgrade', 'bank', 'nabung', 'tarik', 'rampok'];

let soket, jalan = false, menit = '';
export function mulaiBaru(sock) {
  soket = sock;
  if (!sock.__call) { sock.__call = true; sock.ev.on('call', async (daftar) => {
    for (const c of daftar) if (db.anticall && c.status === 'offer') {
      await sock.rejectCall(c.id, c.from).catch(() => {});
      await sock.sendMessage(c.from, { text: '📵 Bot nggak bisa ditelepon ya.' }).catch(() => {});
    }
  }); }
  if (jalan) return;
  jalan = true;
  setInterval(async () => {
    try {
      const jam = wib().slice(11, 16), hari = wib().slice(0, 10);
      for (const [jid, g] of Object.entries(db.grup)) {
        const ga = g.giveaway;
        if (ga && ga.selesai <= Date.now()) {
          const menang = ga.peserta[Math.floor(Math.random() * ga.peserta.length)];
          delete g.giveaway;
          simpan();
          await soket.sendMessage(jid, { text: menang ? `🎉 Pemenang *${ga.hadiah}*: @${nomor(menang)}` : `Giveaway ${ga.hadiah} batal, nggak ada peserta.`, mentions: menang ? [menang] : [] });
        }
      }
      if (jam === menit) return;
      menit = jam;
      for (const j of db.jadwal) {
        if (j.jam !== jam) continue;
        if (j.jid === 'status@broadcast') { if (db.sw.length) await soket.sendMessage(j.jid, { text: j.teks }, { statusJidList: db.sw, backgroundColor: '#1a0b2e', font: 1 }); }
        else await soket.sendMessage(j.jid, { text: j.teks });
      }
      if (jam === '07:00') for (const [jid, g] of Object.entries(db.grup)) {
        for (const [orang, tgl] of Object.entries(g.ultah || {})) {
          const [d, m] = tgl.split('-').map(Number);
          if (d === Number(hari.slice(8)) && m === Number(hari.slice(5, 7))) await soket.sendMessage(jid, { text: `🎂 Selamat ulang tahun @${nomor(orang)}! 🎉`, mentions: [orang] });
        }
      }
    } catch (e) { console.log('Error jadwal baru:', e.message); }
  }, 15000);
}

// true = pesan berhenti di sini
export async function baru(sock, msg, jid) {
  soket = sock;
  if (jid === 'status@broadcast') { await sock.readMessages([msg.key]).catch(() => {}); return true; }
  const isi = msg.message?.ephemeralMessage?.message || msg.message;
  if (!isi) return false;
  const grup = jid.endsWith('@g.us');
  const pengirim = msg.key.participant || jid;
  const id = await idAsli(sock, pengirim, msg.key.participant ? msg.key.participantAlt : msg.key.remoteJidAlt);
  const owner = id === OWNER;
  const teks = (isi.conversation || isi.extendedTextMessage?.text || isi.imageMessage?.caption || isi.videoMessage?.caption || '').trim();
  const info = isi.extendedTextMessage?.contextInfo || isi.imageMessage?.contextInfo;
  const [, kata = '', arg = ''] = teks.match(/^\.(\S*)\s*([\s\S]*)$/) || [];
  const cmd = kata.toLowerCase();
  const balas = (text, mentions) => sock.sendMessage(jid, { text, mentions }, { quoted: msg });
  let metaData;
  const meta = async () => (metaData ||= await sock.groupMetadata(jid));
  const anggota = async (ids) => { const mau = ids.filter(Boolean).map(nomor); return (await meta()).participants.find((p) => [p.id, p.lid, p.phoneNumber].some((x) => x && mau.includes(nomor(x)))); };
  const admin = async () => owner || !!(await anggota([pengirim, msg.key.participantAlt]))?.admin;
  const botAdmin = async () => !!(await anggota([sock.user.id, sock.user.lid]))?.admin;

  if (db.self && !owner) return true;
  if (grup && db.off[jid] && !(cmd === 'on')) return true;

  // antiedit, antihapus, slowmode
  if (grup) {
    const g = db.grup[jid] || {};
    const pm = isi.protocolMessage || isi.editedMessage?.message?.protocolMessage;
    if (pm) {
      const lama = simpananPesan.get(jid + pm.key?.id);
      if (lama && g.antihapus && pm.type === 0) await sock.sendMessage(jid, { text: `🗑️ @${nomor(lama.dari)} menghapus:\n${lama.teks}`, mentions: [lama.dari] });
      if (lama && g.antiedit && pm.type === 14) {
        const kini = pm.editedMessage?.conversation || pm.editedMessage?.extendedTextMessage?.text || '';
        await sock.sendMessage(jid, { text: `✏️ @${nomor(lama.dari)} mengedit:\nSebelum: ${lama.teks}\nSesudah: ${kini}`, mentions: [lama.dari] });
        lama.teks = kini;
      }
      return true;
    }
    if (teks && (g.antihapus || g.antiedit)) {
      simpananPesan.set(jid + msg.key.id, { dari: pengirim, teks: teks.slice(0, 1000) });
      if (simpananPesan.size > 1000) simpananPesan.delete(simpananPesan.keys().next().value);
    }
    if (g.slowmode && !(await admin())) {
      if (Date.now() - (lambat.get(jid + pengirim) || 0) < g.slowmode * 1000 && await botAdmin()) { await sock.sendMessage(jid, { delete: msg.key }); return true; }
      lambat.set(jid + pengirim, Date.now());
    }
  }
  if (!cmd) return false;

  // saklar on/off: tanpa on/off tampilkan status
  if (grup && ['antilink', 'antitoxic', 'welcome', 'antispam', 'antifoto', 'antistiker', 'antivirtex', 'antiedit', 'antihapus'].includes(cmd)) {
    const v = arg.trim().toLowerCase();
    if (v !== 'on' && v !== 'off') { await balas(`*.${cmd}*\nNyalakan: .${cmd} on\nMatikan: .${cmd} off`); return true; }
    if (v === 'on' && cmd !== 'welcome' && (await admin())) {
      await balas((await botAdmin()) ? 'ℹ️ Catatan: pesan dari *admin* nggak dihapus. Tes pakai member biasa.' : '⚠️ Jadikan bot *admin* dulu, kalau nggak fiturnya nggak jalan.');
    }
  }

  if (['ytmp3', 'ytmp4', 'tt', 'tiktok'].includes(cmd) && !owner) {
    const u = db.unduh[id]?.hari === wib().slice(0, 10) ? db.unduh[id] : (db.unduh[id] = { hari: wib().slice(0, 10), n: 0 });
    if (u.n >= (P(id).premium ? 30 : 10)) { await balas('📥 Batas download hari ini habis.'); return true; }
    u.n++;
    simpan();
  }

  if (cmd === 'ownermenu' && owner) {
    await sock.sendMessage(jid, { image: banner('OWNER PANEL', 'ELZZ BOT'), caption: '╭─「 👑 *OWNER* 」\n' + ['.panel', '.setsewa 2027-01-30', '.self / .public', '.restart', '.anticall on/off', '.block / .unblock 62xxx', '.setpp (reply foto)', '.join link', '.leave', '.sw teks (atau reply foto)', '.addsw / .delsw 62xxx', '.jadwalsw 19.00 teks / off', '.sendchat 62xxx|pesan', '.givekoin @orang 500', '.givexp @orang 500', '.setlevel @orang 20', '.giveitem @orang pancingemas', '.premium / .ban / .unban', '.resetplayer @orang', '.broadcast teks', '.backup'].map((x) => '│ ◦ ' + x).join('\n') + '\n╰────────────' }, { quoted: msg });
    return true;
  }
  if (![...OWNER_CMD, ...ADMIN_CMD, ...BEBAS_CMD].includes(cmd)) return false;

  const unduhGambar = () => {
    const k = info?.quotedMessage;
    const m = k?.imageMessage ? k : isi.imageMessage ? isi : null;
    return m && downloadMediaMessage({ key: msg.key, message: m }, 'buffer', {});
  };
  const jidDari = (s) => { const n = (s || '').replace(/\D/g, '').replace(/^0/, '62'); return n.length >= 9 ? n + '@s.whatsapp.net' : null; };
  const sasaran = info?.mentionedJid?.[0] || info?.participant;

  try {
    if (OWNER_CMD.includes(cmd)) {
      if (!owner) {
        let n;
        do n = Math.floor(Math.random() * TOLAK.length); while (n === tolakLalu);
        tolakLalu = n;
        await balas(TOLAK[n]);
      } else if (cmd === 'self' || cmd === 'public') { db.self = cmd === 'self'; await balas('✅ Mode ' + cmd); }
      else if (cmd === 'restart') { await balas('♻️ Restart. Kalau nggak nyala lagi, tekan Start di panel.'); simpan(); setTimeout(() => process.exit(1), 2000); }
      else if (cmd === 'anticall') { db.anticall = arg !== 'off'; await balas('✅ anticall ' + (db.anticall ? 'on' : 'off')); }
      else if (cmd === 'block' || cmd === 'unblock') {
        const t = sasaran || jidDari(arg);
        if (!t) await balas(`Contoh: .${cmd} 62812xxxx`);
        else { await sock.updateBlockStatus(t, cmd); await balas('✅ ' + cmd); }
      } else if (cmd === 'setpp') {
        const g = await unduhGambar();
        if (!g) await balas('Reply foto pakai .setpp');
        else { await sock.updateProfilePicture(sock.user.id.replace(/:\d+/, ''), g); await balas('✅ Foto diganti.'); }
      } else if (cmd === 'join') {
        const kode = arg.match(/chat\.whatsapp\.com\/([\w-]+)/)?.[1];
        if (!kode) await balas('Contoh: .join https://chat.whatsapp.com/xxxx');
        else { await sock.groupAcceptInvite(kode); await balas('✅ Sudah gabung.'); }
      } else if (cmd === 'leave') {
        if (!grup) await balas('Ketik di grupnya.');
        else { await balas('👋 Pamit ya.'); await sock.groupLeave(jid); }
      } else if (cmd === 'setsewa') {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(arg)) await balas('Contoh: .setsewa 2027-01-30');
        else { db.sewa = arg; await balas('✅ Tersimpan.'); }
      } else if (cmd === 'panel') {
        const d = await statfs('.');
        const u = Math.floor(process.uptime() / 60);
        const sisa = db.sewa ? Math.ceil((Date.parse(db.sewa) - Date.parse(wib().slice(0, 10))) / 86400000) + ' hari' : 'belum diisi (.setsewa)';
        const jumlah = Object.keys(await sock.groupFetchAllParticipating()).length;
        let pemain = 0;
        try { pemain = Object.keys(JSON.parse(readFileSync('./data.json', 'utf8'))).length; } catch {}
        await balas(`🖥️ *INFO PANEL*\nRAM bot: ${Math.round(process.memoryUsage().rss / 1e6)} MB\nDisk server kosong: ${(d.bavail * d.bsize / 1e9).toFixed(1)} GB\nAktif: ${Math.floor(u / 60)}j ${u % 60}m\nNode: ${process.version}\nGrup: ${jumlah} • Pemain: ${pemain}\nSisa sewa: ${sisa}\nError terakhir:\n${galat.join('\n') || '-'}`);
      } else if (cmd === 'addsw' || cmd === 'delsw') {
        const t = jidDari(arg);
        if (!t) await balas(`Contoh: .${cmd} 62812xxxx`);
        else { db.sw = db.sw.filter((x) => x !== t); if (cmd === 'addsw') db.sw.push(t); await balas(`✅ Penonton status: ${db.sw.length}`); }
      } else if (cmd === 'sw') {
        const g = await unduhGambar();
        if (!db.sw.length) await balas('Daftarkan penonton dulu: .addsw 62xxx');
        else if (!g && !arg) await balas('Contoh: .sw halo');
        else { await sock.sendMessage('status@broadcast', g ? { image: g, caption: arg } : { text: arg }, { statusJidList: db.sw, backgroundColor: '#1a0b2e', font: 1 }); await balas('✅ Status dibuat.'); }
      } else if (cmd === 'jadwalsw') {
        const m = arg.match(/^([01]\d|2[0-3])[.:]([0-5]\d)\s+([\s\S]+)$/);
        if (arg === 'off') { db.jadwal = db.jadwal.filter((j) => j.jid !== 'status@broadcast'); await balas('✅ Dimatikan.'); }
        else if (!m) await balas('Contoh: .jadwalsw 19.00 selamat malam');
        else { db.jadwal.push({ jid: 'status@broadcast', jam: `${m[1]}:${m[2]}`, teks: m[3] }); await balas('✅ Tiap hari jam ' + m[1] + ':' + m[2]); }
      } else if (cmd === 'sendchat') {
        const [no, ...sisa] = arg.split('|');
        const t = jidDari(no);
        if (!t || !sisa.length) await balas('Contoh: .sendchat 62812xxxx|halo');
        else { await sock.sendMessage(t, { text: sisa.join('|') }); await balas('✅ Terkirim.'); }
      }
    } else if (ADMIN_CMD.includes(cmd)) {
      if (!grup) await balas('Khusus grup.');
      else if (!(await admin())) await balas('🔒 Khusus admin grup.');
      else {
        const g = (db.grup[jid] ||= {});
        if (cmd === 'off' || cmd === 'on') { if (cmd === 'off') db.off[jid] = true; else delete db.off[jid]; await balas(cmd === 'off' ? '😴 Bot dimatikan di grup ini. Ketik .on buat nyalain.' : '✅ Bot aktif.'); }
        else if (cmd === 'antiedit' || cmd === 'antihapus') {
          if (!['on', 'off'].includes(arg)) await balas(`Contoh: .${cmd} on`);
          else { g[cmd] = arg === 'on'; await balas(g[cmd] ? `👁️ ${cmd} aktif. Info buat semua member: pesan teks yang di${cmd === 'antiedit' ? 'edit' : 'hapus'} akan ditampilkan bot.` : `✅ ${cmd} off`); }
        } else if (cmd === 'slowmode') {
          const d = arg === 'off' ? 0 : Number(arg);
          if (!(d >= 0 && d <= 3600)) await balas('Contoh: .slowmode 10 (detik) / off');
          else { g.slowmode = d; await balas(d ? `🐢 Slowmode ${d} detik. Bot harus admin.` : '✅ Slowmode mati.'); }
        } else if (cmd === 'giveaway') {
          const m = arg.match(/^(\d+)(m|j)\s+([\s\S]+)$/);
          if (!m) await balas('Contoh: .giveaway 1j pulsa 10rb');
          else { g.giveaway = { selesai: Date.now() + m[1] * (m[2] === 'j' ? 3600000 : 60000), hadiah: m[3], peserta: [] }; await balas(`🎁 *GIVEAWAY* ${m[3]}\nKetik .ikut (waktu ${m[1]}${m[2]})`); }
        } else if (cmd === 'pesanterjadwal') {
          const m = arg.match(/^([01]\d|2[0-3])[.:]([0-5]\d)\s+([\s\S]+)$/);
          if (arg === 'off') { db.jadwal = db.jadwal.filter((j) => j.jid !== jid); await balas('✅ Dimatikan.'); }
          else if (!m) await balas('Contoh: .pesanterjadwal 07.00 selamat pagi / off');
          else if (db.jadwal.filter((j) => j.jid === jid).length >= 5) await balas('Maksimal 5 jadwal.');
          else { db.jadwal.push({ jid, jam: `${m[1]}:${m[2]}`, teks: m[3] }); await balas('✅ Terjadwal tiap hari.'); }
        } else if (!(await botAdmin())) await balas('Jadikan bot admin dulu.');
        else if (cmd === 'setnamagc' || cmd === 'setdesk') {
          if (!arg) await balas(`Contoh: .${cmd} teks`);
          else { if (cmd === 'setnamagc') await sock.groupUpdateSubject(jid, arg.slice(0, 100)); else await sock.groupUpdateDescription(jid, arg); await balas('✅ Beres.'); }
        } else if (cmd === 'setppgc') {
          const foto = await unduhGambar();
          if (!foto) await balas('Reply foto pakai .setppgc');
          else { await sock.updateProfilePicture(jid, foto); await balas('✅ Foto grup diganti.'); }
        }
      }
    } else if (cmd === 'confess' || cmd === 'menfess') {
      // nomor tujuan
      const [no, ...sisa] = arg.split('|');
      const t = jidDari(no), pesan = sisa.join('|').trim().slice(0, 500);
      const hari = wib().slice(0, 10);
      const c = db.confess['n' + id]?.hari === hari ? db.confess['n' + id] : (db.confess['n' + id] = { hari, n: 0 });
      if (grup) await balas('Kirim lewat chat pribadi bot ya, biar tetap rahasia.');
      else if (!t || !pesan) await balas(`Contoh: .${cmd} 62812xxxx|aku mau bilang...`);
      else if (KASAR.test(pesan)) await balas('🚫 Ada kata kasar atau ancaman, nggak dikirim.');
      else if (db.tolakConfess.includes(nomor(t))) await balas('Orang ini menolak pesan anonim. (Kalau itu kamu: .tolakconfess off)');
      else if (sock.onWhatsApp && !(await sock.onWhatsApp(t))?.[0]?.exists) await balas('Nomor itu nggak terdaftar di WhatsApp.');
      else if (c.n >= 3) await balas('Jatah hari ini habis (3x).');
      else {
        await sock.sendMessage(t, { text: `💌 *PESAN ANONIM*\n\n${pesan}\n\n_Balas: .balas teks_\n_Nggak mau terima lagi: .tolakconfess_` });
        c.n++;
        db.confess['u' + nomor(t)] = { dari: pengirim };
        const lid = await sock.signalRepository?.lidMapping?.getLIDForPN(t).catch(() => null);
        if (lid) db.confess['u' + nomor(lid)] = { dari: pengirim };
        await balas('✅ Terkirim tanpa nama.');
      }
    } else if (cmd === 'balas') {
      const asal = db.confess['u' + id] || db.confess['u' + nomor(pengirim)];
      if (!arg) await balas('Contoh: .balas makasih ya');
      else if (!asal) await balas('Belum ada confess masuk buat kamu. .balas cuma dipakai penerima confess.');
      else if (KASAR.test(arg)) await balas('🚫 Jaga kata-katanya.');
      else { await sock.sendMessage(asal.dari.includes('@') ? asal.dari : asal.dari + '@s.whatsapp.net', { text: `📩 *Balasan confess*\n\n${arg.slice(0, 500)}` }); await balas('✅ Terkirim.'); }
    } else if (cmd === 'tolakconfess') {
      const v = arg.trim().toLowerCase();
      if (v !== 'on' && v !== 'off') await balas(`*Tolak confess:* ${db.tolakConfess.includes(id) ? 'ON' : 'OFF'}\n.tolakconfess on = nggak mau terima\n.tolakconfess off = terima lagi`);
      else {
        db.tolakConfess = db.tolakConfess.filter((x) => x !== id);
        if (v === 'on') db.tolakConfess.push(id);
        await balas(v === 'on' ? '✅ Kamu nggak akan terima confess.' : '✅ Kamu bisa terima confess lagi.');
      }
    } else if (['ikut', 'ulangtahun', 'rank'].includes(cmd)) {
      if (!grup) await balas('Khusus grup.');
      else if (cmd === 'ikut') {
        const ga = db.grup[jid]?.giveaway;
        if (!ga) await balas('Nggak ada giveaway.');
        else { if (!ga.peserta.includes(pengirim)) ga.peserta.push(pengirim); await balas(`✅ Ikut! Peserta: ${ga.peserta.length}`); }
      } else if (cmd === 'ulangtahun') {
        const m = arg.match(/^(\d{1,2})-(\d{1,2})$/);
        if (!m || m[1] < 1 || m[1] > 31 || m[2] < 1 || m[2] > 12) await balas('Contoh: .ulangtahun 20-12');
        else { ((db.grup[jid] ||= {}).ultah ||= {})[pengirim] = arg; await balas('🎂 Tersimpan, diucapin jam 07.00.'); }
      } else {
        let chat = {};
        try { chat = JSON.parse(readFileSync('./lain.json', 'utf8')).grup[jid]?.chat || {}; } catch {}
        const urut = Object.entries(chat).sort((a, b) => b[1].n - a[1].n);
        const posisi = urut.findIndex((u) => u[0] === pengirim) + 1;
        await balas(posisi ? `📊 Peringkat keaktifanmu #${posisi} dari ${urut.length} (${urut[posisi - 1][1].n} chat)` : 'Datanya belum ada, coba lagi nanti.');
      }
    } else {
      // RPG
      const p = P(id, msg.pushName);
      p.bank ||= 0;
      const hari = wib().slice(0, 10);
      if (p.misi?.hari !== hari) p.misi = { hari, kerja: 0, klaim: false };
      const jumlah = Number(arg.trim().split(/\s+/).pop());
      const sah = Number.isInteger(jumlah) && jumlah > 0;
      const siap = (nama, detik) => { const s = Math.ceil(((p.waktu[nama] || 0) + detik * 1000 - Date.now()) / 1000); if (s <= 0) p.waktu[nama] = Date.now(); return s; };
      if (cmd === 'kerja') {
        const s = siap('kerja', 600);
        if (s > 0) await balas(`⏳ Capek, tunggu ${Math.ceil(s / 60)} menit.`);
        else { const gaji = 50 + Math.floor(Math.random() * 101); p.koin += gaji; p.misi.kerja++; await balas(`💼 Gaji ${gaji} koin.`); }
      } else if (cmd === 'misi') {
        if (p.misi.klaim) await balas('✅ Misi hari ini sudah diklaim.');
        else if (p.misi.kerja < 3) await balas(`📜 Misi: .kerja ${p.misi.kerja}/3\nHadiah 500 koin, lalu ketik .misi`);
        else { p.misi.klaim = true; p.koin += 500; await balas('🏅 Misi selesai! +500 koin'); }
      } else if (cmd === 'upgrade') {
        const lv = p.tasLv || 1, harga = lv * 2000;
        if (lv >= 10) await balas('Tas sudah maksimal.');
        else if (arg !== 'ya') await balas(`🎒 Tas Lv ${lv}. Upgrade ${rp(harga)} koin, bonus gaji kerja +20. Ketik .upgrade ya`);
        else if (p.koin < harga) await balas('Koin kurang.');
        else { p.koin -= harga; p.tasLv = lv + 1; await balas(`✅ Tas jadi Lv ${p.tasLv}`); }
      } else if (cmd === 'bank') await balas(`🏦 Bank: ${rp(p.bank)}\n👛 Dompet: ${rp(p.koin)}\n.nabung 100 / .tarik 100`);
      else if (cmd === 'nabung' || cmd === 'tarik') {
        if (!sah || jumlah > (cmd === 'nabung' ? p.koin : p.bank)) await balas('Jumlah nggak cukup atau salah.');
        else { const d = cmd === 'nabung' ? jumlah : -jumlah; p.koin -= d; p.bank += d; await balas(`✅ Bank: ${rp(p.bank)} • Dompet: ${rp(p.koin)}`); }
      } else if (cmd === 'transfer' || cmd === 'rampok') {
        const t = sasaran && await idAsli(sock, sasaran);
        if (!t || t === id) await balas(`Tag orangnya. Contoh: .${cmd} @teman${cmd === 'transfer' ? ' 100' : ''}`);
        else if (cmd === 'transfer') {
          if (!sah || jumlah > p.koin) await balas('Koin kurang atau jumlah salah.');
          else { p.koin -= jumlah; P(t).koin += jumlah; await balas(`💸 ${rp(jumlah)} koin terkirim.`); }
        } else {
          const k = P(t), s = siap('rampok', 3600);
          if (s > 0) await balas(`⏳ Sembunyi dulu ${Math.ceil(s / 60)} menit.`);
          else if (k.koin < 100) await balas('Dia miskin, kasihan.');
          else if (Math.random() < 0.45) { const n = Math.ceil(k.koin * (0.05 + Math.random() * 0.15)); k.koin -= n; p.koin += n; await balas(`🥷 Berhasil nyolong ${rp(n)} koin!`); }
          else { const n = Math.min(p.koin, 150); p.koin -= n; await balas(`👮 Ketangkep! Denda ${n} koin.`); }
        }
      }
      if (cmd === 'kerja' && p.tasLv > 1 && p.misi.kerja && Date.now() - p.waktu.kerja < 1000) p.koin += (p.tasLv - 1) * 20;
      simpanData();
    }
    simpan();
  } catch (e) {
    console.log('Error baru', cmd, e.message);
    await balas('Gagal. Cek izin admin atau coba lagi.');
  }
  return true;
}
