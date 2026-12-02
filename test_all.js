/**
 * SIP-KOMPETENSI — BAPPEDA PROVINSI LAMPUNG
 * Automated QA, Unit, Security & Hosting Readiness Test Suite
 *
 * Jalankan lokal:   node test_all.js
 * Cek juga cloud:   node test_all.js --cloud
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');

// Mock Browser Globals untuk memuat modul frontend secara aman di Node.js
global.window = global;
global.navigator = { userAgent: 'NodeTestRunner/1.0', onLine: true };
global.document = {
  documentElement: { setAttribute: () => {} },
  getElementById: () => null,
  querySelector: () => null,
  getElementsByName: () => []
};

const mockStorage = {};
global.localStorage = {
  getItem: (k) => (Object.prototype.hasOwnProperty.call(mockStorage, k) ? mockStorage[k] : null),
  setItem: (k, v) => { mockStorage[k] = String(v); },
  removeItem: (k) => { delete mockStorage[k]; }
};
global.sessionStorage = {
  getItem: () => null,
  setItem: () => {},
  removeItem: () => {}
};

// Muat BAPPEDA_DATA, SecurityService, dan Store
global.BAPPEDA_DATA = require('./js/bappeda_data.js');

const secCode = fs.readFileSync('./js/security.js', 'utf-8');
vm.runInThisContext(secCode.replace('const SecurityService =', 'global.SecurityService ='), { filename: 'js/security.js' });

const storeCode = fs.readFileSync('./js/store.js', 'utf-8');
vm.runInThisContext(storeCode.replace('const Store =', 'global.Store ='), { filename: 'js/store.js' });

let passed = 0;
let failed = 0;

async function test(name, fn) {
  try {
    await fn();
    console.log(`  [PASS] ${name}`);
    passed++;
  } catch (err) {
    console.error(`  [FAIL] ${name}: ${err.message}`);
    failed++;
  }
}

async function runSuite() {
  console.log('===================================================================');
  console.log('SIP-KOMPETENSI BAPPEDA LAMPUNG — AUTOMATED QA & SECURITY TEST SUITE');
  console.log('===================================================================');

  // 1. MASTER DATA & PEGAWAI
  console.log('\n1. Uji Data Master & Akun Resmi ASN');
  await test('Memuat seluruh 99 pegawai ASN resmi Bappeda Lampung', () => {
    assert.strictEqual(Store.state.employees.length, 99);
    assert.strictEqual(Store.state.masterData.metode.length, 25);
    assert.strictEqual(Store.state.monitoringUnits.length, 7);
  });

  await test('Akun simulasi resmi (Pegawai, Admin SDM, Pimpinan) tersedia dengan NIP benar', () => {
    const nips = Store.accounts.map(a => String(a.nip).replace(/\s+/g, ''));
    assert(nips.includes('197407072002121008'), 'NIP Pegawai Andi Arafat tidak ditemukan');
    assert(nips.includes('196910261992032002'), 'NIP Admin Cik Marya tidak ditemukan');
    assert(nips.includes('197507312000031002'), 'NIP Pimpinan Dr. Anang tidak ditemukan');
  });

  await test('Default theme portal adalah Mode Terang (light / putih bersih)', () => {
    assert.strictEqual(Store.state.theme, 'light');
  });

  // 2. LOGIKA BISNIS IDP & PERHITUNGAN JP
  console.log('\n2. Uji Logika IDP & Kepatuhan 20 JP');
  await test('Perhitungan getIdpSummary() dan penambahan program IDP berjalan akurat', async () => {
    const before = Store.getIdpSummary();
    await Store.addProgram({
      kompetensi: 'Perencanaan Strategis Daerah',
      metode: 'Bimbingan Teknis',
      topik: 'Uji Coba Tambah Program IDP QA',
      jp: 12,
      estimasi: 500000,
      status: 'Direncanakan'
    });
    const after = Store.getIdpSummary();
    assert.strictEqual(after.totalProgram, before.totalProgram + 1);
    assert.strictEqual(after.totalJp, before.totalJp + 12);
    assert.strictEqual(after.totalCost, before.totalCost + 500000);
  });

  await test('Pengalihan Tahun Anggaran (2026 <-> 2027) berjalan konsisten', () => {
    Store.setActiveYear(2027);
    assert.strictEqual(Store.getActiveYear(), 2027);
    Store.setActiveYear(2026);
    assert.strictEqual(Store.getActiveYear(), 2026);
  });

  // 3. ALUR BUKTI FISIK & PENGESAHAN ATASAN (EVIDENCE & VALIDATION LOOP)
  console.log('\n3. Uji Alur Bukti Hasil Kerja & Pengesahan Atasan (L4)');
  await test('Tambah Rencana Aksi -> Unggah Bukti -> Pengesahan Atasan (L4: 5/5)', async () => {
    const okCreate = Store.saveActionPlan({
      program: 'Pelatihan Evaluasi Kebijakan Publik',
      rencanaAksi: 'Menyusun Matriks QA Otomatis',
      outputKonkret: 'Dokumen SOP QA',
      targetWaktu: 'Triwulan IV 2026',
      status: 'Sedang Berjalan'
    });
    assert.strictEqual(okCreate, true);

    const createdPlan = Store.state.actionPlans[0];
    assert(createdPlan && createdPlan.id, 'Plan baru harus memiliki ID');

    const uploadRes = await Store.saveActionPlanEvidence(createdPlan.id, {
      buktiTindakLanjut: 'https://website-bappeda.vercel.app/dokumen-qa.pdf',
      tipeBukti: 'link',
      keteranganBukti: 'Laporan QA telah diunggah lengkap',
      status: 'Tuntas Terealisasi'
    });
    assert.strictEqual(uploadRes.plan.statusPengesahan, 'Menunggu Pengesahan Atasan');

    const validated = await Store.validateActionPlanBySupervisor(createdPlan.id, {
      statusPengesahan: 'Disahkan Atasan',
      nilaiDampak: 5,
      evaluasiAtasan: 'Sangat baik, berdampak nyata bagi sistem.'
    });
    assert.strictEqual(validated.statusPengesahan, 'Disahkan Atasan');
    assert.strictEqual(validated.nilaiDampak, 5);

    Store.deleteActionPlan(createdPlan.id);
    assert(!Store.state.actionPlans.some(p => p.id === createdPlan.id), 'Hapus Action Plan gagal');
  });

  // 4. KEAMANAN & VALIDASI INPUT
  console.log('\n4. Uji Keamanan Client, Sanitasi XSS & Konfigurasi');
  await test('SecurityService.sanitize() memblokir injeksi XSS & javascript: URI', () => {
    const dirty = `<img src=x onerror="alert(1)"><script>hack()</script>javascript:void(0)`;
    const clean = SecurityService.sanitize(dirty);
    assert(!clean.includes('<script>'), 'Tag script masih lolos');
    assert(!clean.includes('onerror'), 'Event onerror masih lolos');
    assert(!clean.includes('javascript:'), 'Skema javascript: masih lolos');
  });

  await test('SecurityService.maskNip() dan evaluatePasswordStrength() bekerja akurat', () => {
    assert.strictEqual(SecurityService.maskNip('197407072002121008'), '19740707••••••1008');
    assert.strictEqual(SecurityService.evaluatePasswordStrength('123').text, 'Lemah');
    assert.strictEqual(SecurityService.evaluatePasswordStrength('Bappeda@Lampung2026!').text, 'Sangat Kuat (Standar BSSN)');
  });

  await test('Tidak ada kode OTP statis lama (892601 / 742918) di js/security.js', () => {
    assert(!secCode.includes("'892601'"), 'Kode OTP 2FA statis masih ada di js/security.js');
    assert(!secCode.includes("'742918'"), 'Kode OTP reset password statis masih ada di js/security.js');
  });

  // 5. KONFIGURASI HOSTING, SINTAKS MODUL & MOBILE PARITY
  console.log('\n5. Uji Keamanan Hosting, Sintaks JS/JSX & Sinkronisasi Cache');
  await test('File sensitif/internal dikecualikan di .vercelignore dan 404.html tersedia', () => {
    assert(fs.existsSync('.vercelignore'), '.vercelignore tidak ditemukan');
    assert(fs.existsSync('404.html'), '404.html tidak ditemukan');
    assert(fs.existsSync('verif.html'), 'verif.html tidak ditemukan');
    const vIgnore = fs.readFileSync('.vercelignore', 'utf-8');
    ['*.sql', '*.py', 'temp_data.js', 'duk_2026_raw.json', 'prototype_*.html'].forEach(rule => {
      assert(vIgnore.includes(rule), `Aturan ${rule} belum ada di .vercelignore`);
    });
  });

  await test('vercel.json & manifest.json valid JSON dengan header keamanan lengkap', () => {
    const vj = JSON.parse(fs.readFileSync('vercel.json', 'utf-8'));
    const allHeaders = vj.headers.flatMap(h => h.headers.map(x => x.key));
    assert(allHeaders.includes('Content-Security-Policy'), 'CSP header belum terpasang di vercel.json');
    assert(allHeaders.includes('X-Frame-Options'), 'X-Frame-Options belum terpasang');
    assert(vj.rewrites.some(r => r.source === '/tte-verif'), 'Rewrite /tte-verif tidak ditemukan');

    const mf = JSON.parse(fs.readFileSync('manifest.json', 'utf-8'));
    assert.strictEqual(mf.background_color, '#f8fafc');
  });

  await test('Seluruh file JS utama bebas error sintaks (vm.Script parse check)', () => {
    const jsFiles = [
      'js/app.js',
      'js/store.js',
      'js/export.js',
      'js/security.js',
      'js/realtime.js',
      'js/charts.js',
      'js/icons.js',
      'assets/tte-service.js',
      'sw.js'
    ];
    jsFiles.forEach(file => {
      const code = fs.readFileSync(file, 'utf-8');
      new vm.Script(code, { filename: file });
    });
  });

  await test('Layar Mobile App (IdpScreen, VerificationScreen, LoginScreen) seimbang sintaks & terhubung action_plans', () => {
    const mobileFiles = [
      'mobile/src/screens/LoginScreen.js',
      'mobile/src/screens/IdpScreen.js',
      'mobile/src/screens/VerificationScreen.js',
      'mobile/src/services/realtime.js'
    ];
    mobileFiles.forEach(file => {
      const s = fs.readFileSync(file, 'utf-8');
      assert.strictEqual(s.split('{').length - 1, s.split('}').length - 1, `Kurung kurawal tidak seimbang di ${file}`);
      assert.strictEqual(s.split('(').length - 1, s.split(')').length - 1, `Kurung biasa tidak seimbang di ${file}`);
    });
    assert(fs.readFileSync('mobile/src/screens/IdpScreen.js', 'utf-8').includes("from('action_plans')"));
    assert(fs.readFileSync('mobile/src/screens/VerificationScreen.js', 'utf-8').includes("from('action_plans')"));
  });

  await test('Isolasi Rencana Aksi, Reset Sesi, XSS Escaping & Fallback Aman', () => {
    const storeCode = fs.readFileSync('js/store.js', 'utf-8');
    const appCode = fs.readFileSync('js/app.js', 'utf-8');
    const exportCode = fs.readFileSync('js/export.js', 'utf-8');

    assert(!storeCode.includes('Rizky Aditya Pratama'), 'Dummy Rizky Aditya masih ada di js/store.js');
    assert(!storeCode.includes('198701012010011001'), 'Dummy NIP 198701012010011001 masih ada di js/store.js');
    assert(!appCode.includes('Rizky Aditya Pratama'), 'Dummy Rizky Aditya masih ada di js/app.js');
    assert(!exportCode.includes('Rizky Aditya Pratama'), 'Dummy Rizky Aditya masih ada di js/export.js');
    assert(!storeCode.includes(".select('password"), 'Query langsung ke kolom pegawai.password masih ada di js/store.js');
    assert(!appCode.includes('sha256:${Math.random()'), 'Hash SHA-256 palsu (Math.random) masih ada di js/app.js');
    assert(appCode.includes('esc(val)'), 'Helper sanitasi App.esc belum tersedia di js/app.js');

    const otherPlans = Store.getActionPlans('199999999999999999');
    assert.strictEqual(otherPlans.length, 0, 'getActionPlans membocorkan data pegawai lain untuk NIP tanpa rencana aksi');

    Store.state.idpState.programs.push({ id: 999, topik: 'Test Program' });
    Store.logoutSession();
    assert.strictEqual(Store.state.idpState.programs.length, 0, 'logoutSession tidak mereset idpState.programs');
    assert.strictEqual(Store.state.notifications.length, 0, 'logoutSession tidak mereset notifications');
    assert(!SecurityService.sanitize('<img src=x onerror=alert(1)>').includes('<img'), 'Sanitasi XSS gagal memblokir tag HTML');
  });

  // 6. OPSIONAL: VERIFIKASI LIVE CLOUD (--cloud)
  if (process.argv.includes('--cloud')) {
    console.log('\n6. Uji Status Live Cloud (Vercel Hosting & Supabase Security)');
    await test('Hosting Vercel aktif & memblokir file internal (404)', async () => {
      const rHome = await fetch('https://website-bappeda.vercel.app/');
      assert.strictEqual(rHome.status, 200);
      assert(rHome.headers.get('content-security-policy'), 'Header CSP live belum aktif');

      const rSql = await fetch('https://website-bappeda.vercel.app/setup_security_hardened_v2.sql');
      assert.strictEqual(rSql.status, 404, 'File SQL masih dapat diakses publik!');
    });

    await test('Supabase Database Hardening (jalankan setup_security_hardened_v2.sql jika gagal)', async () => {
      const supaUrl = 'https://sgzpoxeoqicrxbrenrjk.supabase.co';
      const anonKey = 'sb_publishable_QcYPV_Qiwk6BIA2IbOg9Qg_jHl0XsiQ';
      const headers = { apikey: anonKey, Authorization: `Bearer ${anonKey}` };

      const rPass = await fetch(`${supaUrl}/rest/v1/pegawai?select=password&limit=1`, { headers });
      assert(rPass.status === 401 || rPass.status === 403, `Kolom pegawai.password masih terbuka publik (HTTP ${rPass.status}). Jalankan setup_security_hardened_v2.sql!`);

      const rAction = await fetch(`${supaUrl}/rest/v1/action_plans?select=id&limit=1`, { headers });
      assert.strictEqual(rAction.status, 200, `Tabel action_plans belum ada di Supabase (HTTP ${rAction.status}). Jalankan setup_security_hardened_v2.sql!`);

      const rRpc = await fetch(`${supaUrl}/rest/v1/rpc/auth_login_pegawai`, {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_nip: '197407072002121008', p_password: 'wrong' })
      });
      assert.strictEqual(rRpc.status, 200, `RPC auth_login_pegawai error (HTTP ${rRpc.status}). Jalankan setup_security_hardened_v2.sql!`);
    });
  }

  console.log('\n-------------------------------------------------------------------');
  console.log(`HASIL AKHIR: ${passed} LULUS, ${failed} GAGAL`);
  console.log('-------------------------------------------------------------------');
  if (failed > 0) process.exit(1);
}

runSuite();
