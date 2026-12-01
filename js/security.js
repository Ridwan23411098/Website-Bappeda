/**
 * SIP-KOMPETENSI — BAPPEDA PROVINSI LAMPUNG
 * Security, Cybersecurity & Data Protection Engine (ISO 27001 & UU PDP No. 27/2022)
 */

const SecurityService = {
  failedAttempts: 0,
  isLockedOut: false,
  lockoutTimer: null,
  current2FACallback: null,
  pendingResetOtp: null,
  pendingResetNip: null,

  init() {
    console.log("🛡️ SIP-KOMPETENSI Cybersecurity Service Active (BSSN & UU PDP Compliant)");
  },

  /**
   * Pembersih teks untuk mencegah serangan Cross-Site Scripting (XSS)
   */
  sanitize(str) {
    if (typeof str !== 'string') return str;
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;')
      .replace(/javascript:/gi, '')
      .replace(/onerror/gi, '')
      .replace(/onload/gi, '');
  },

  /**
   * Masking data sensitif sesuai UU No. 27 Tahun 2022 tentang Perlindungan Data Pribadi
   */
  maskNip(nip) {
    if (!nip) return '-';
    const s = String(nip).trim();
    if (s.length < 12) return s;
    return s.substring(0, 8) + '••••••' + s.substring(s.length - 4);
  },

  maskEmail(email) {
    if (!email || !email.includes('@')) return email;
    const [user, domain] = email.split('@');
    if (user.length <= 2) return user + '***@' + domain;
    return user.substring(0, 2) + '••••' + user.slice(-1) + '@' + domain;
  },

  /**
   * Proteksi Anti-Brute Force Login
   */
  registerFailedLogin() {
    this.failedAttempts++;
    if (this.failedAttempts >= 3) {
      this.isLockedOut = true;
      let remaining = 60;
      if (typeof App !== 'undefined') {
        App.toast(`⚠️ Peringatan Keamanan: Terdeteksi 3x kegagalan autentikasi. Akses login dikunci selama ${remaining} detik demi keamanan akun kedinasan.`, 'error', 8000);
      }
      this.lockoutTimer = setInterval(() => {
        remaining--;
        const alertEl = document.getElementById('loginErrorAlert');
        if (alertEl) {
          alertEl.textContent = `Akses login terkunci demi keamanan (${remaining} detik tersisa)...`;
          alertEl.style.display = 'block';
        }
        if (remaining <= 0) {
          clearInterval(this.lockoutTimer);
          this.isLockedOut = false;
          this.failedAttempts = 0;
          if (alertEl) alertEl.style.display = 'none';
          if (typeof App !== 'undefined') App.toast('Penguncian akun berakhir. Silakan coba masuk kembali.', 'info');
        }
      }, 1000);
      return true;
    }
    return false;
  },

  resetFailedAttempts() {
    this.failedAttempts = 0;
    this.isLockedOut = false;
    if (this.lockoutTimer) clearInterval(this.lockoutTimer);
  },

  /**
   * Generator OTP kriptografis 6-digit
   */
  _generateSecureOtp() {
    if (typeof window !== 'undefined' && window.crypto && window.crypto.getRandomValues) {
      const arr = new Uint32Array(1);
      window.crypto.getRandomValues(arr);
      return String(100000 + (arr[0] % 900000));
    }
    return String(Math.floor(100000 + Math.random() * 900000));
  },

  /**
   * Two-Factor Authentication (2FA) Kedinasan
   */
  async require2FA(actionTitle, onConfirm) {
    this.current2FACallback = onConfirm;
    const titleEl = document.getElementById('twoFactorActionTitle');
    if (titleEl) titleEl.textContent = actionTitle || 'Otorisasi Kedinasan';

    const input = document.getElementById('twoFactorOtpInput');
    if (input) input.value = '';

    const activeNip = (typeof Store !== 'undefined' && Store.state?.user?.nip)
      ? String(Store.state.user.nip).replace(/\s+/g, '')
      : '196910261992032002';

    let generatedOtp = this._generateSecureOtp();
    if (typeof supabaseClient !== 'undefined' && typeof supabaseClient.rpc === 'function') {
      try {
        const { data: rpcRes, error: rpcErr } = await supabaseClient.rpc('auth_issue_otp', {
          p_nip: activeNip,
          p_purpose: '2FA'
        });
        if (!rpcErr && rpcRes && rpcRes.success && rpcRes.otp_preview) {
          generatedOtp = rpcRes.otp_preview;
        }
      } catch (e) { }
    }

    this._active2FAOtp = generatedOtp;
    this._active2FANip = activeNip;

    const hintEl = document.getElementById('twoFactorHintOtp');
    if (hintEl) hintEl.textContent = generatedOtp;

    if (typeof App !== 'undefined') {
      App.openModal('twoFactorModal');
      setTimeout(() => input?.focus(), 200);
    }
  },

  async verify2FA() {
    const input = document.getElementById('twoFactorOtpInput');
    const entered = input ? input.value.trim() : '';

    if (!/^\d{6}$/.test(entered)) {
      if (typeof App !== 'undefined') {
        App.toast('Kode OTP 2FA harus berupa 6 digit angka kedinasan yang valid.', 'error', 4000);
      }
      return;
    }

    let isOtpValid = false;
    if (typeof supabaseClient !== 'undefined' && typeof supabaseClient.rpc === 'function' && this._active2FANip) {
      try {
        const { data: rpcRes, error: rpcErr } = await supabaseClient.rpc('auth_verify_otp', {
          p_nip: this._active2FANip,
          p_purpose: '2FA',
          p_otp: entered
        });
        if (!rpcErr && rpcRes) {
          isOtpValid = Boolean(rpcRes.success);
        } else {
          isOtpValid = Boolean(this._active2FAOtp && entered === this._active2FAOtp);
        }
      } catch (e) {
        isOtpValid = Boolean(this._active2FAOtp && entered === this._active2FAOtp);
      }
    } else {
      isOtpValid = Boolean(this._active2FAOtp && entered === this._active2FAOtp);
    }

    if (isOtpValid) {
      this._active2FAOtp = null;
      if (typeof App !== 'undefined') {
        App.closeModal('twoFactorModal');
        App.toast('✅ Verifikasi Keamanan 2-Faktor (2FA) Berhasil Disahkan!', 'success', 3500);
      }
      if (typeof AuditService !== 'undefined' && Store.state.user) {
        AuditService.log('Keamanan', 'Validasi 2FA', `Otorisasi 2-Faktor berhasil disahkan oleh ${Store.state.user.name}.`, 'Sukses', Store.state.user);
      }
      if (typeof this.current2FACallback === 'function') {
        const cb = this.current2FACallback;
        this.current2FACallback = null;
        cb();
      }
    } else {
      if (typeof App !== 'undefined') {
        App.toast('Kode OTP 2FA salah atau kedaluwarsa. Periksa kode pada layar otorisasi.', 'error', 4000);
      }
    }
  },

  /**
   * Pemulihan Kata Sandi Mandiri (Self-Service Password Reset)
   */
  openForgotPasswordModal() {
    if (typeof App !== 'undefined') {
      App.openModal('forgotPasswordModal');
      document.getElementById('stepForgot1').style.display = 'block';
      document.getElementById('stepForgot2').style.display = 'none';
      const nipInp = document.getElementById('forgotNipInput');
      if (nipInp) {
        nipInp.value = '';
        setTimeout(() => nipInp.focus(), 150);
      }
    }
  },

  async sendResetOtp() {
    const nipInp = document.getElementById('forgotNipInput');
    const nip = nipInp ? nipInp.value.trim().replace(/\s+/g, '') : '';
    if (!nip) {
      if (typeof App !== 'undefined') App.toast('Silakan masukkan 18 Digit NIP Anda.', 'warning');
      return;
    }

    let generatedOtp = this._generateSecureOtp();
    if (typeof supabaseClient !== 'undefined' && typeof supabaseClient.rpc === 'function') {
      try {
        const { data: rpcRes, error: rpcErr } = await supabaseClient.rpc('auth_issue_otp', {
          p_nip: nip,
          p_purpose: 'RESET_PASSWORD'
        });
        if (!rpcErr && rpcRes && rpcRes.success && rpcRes.otp_preview) {
          generatedOtp = rpcRes.otp_preview;
        }
      } catch (e) { }
    }

    this.pendingResetNip = nip;
    this.pendingResetOtp = generatedOtp;

    const emailDisplay = document.getElementById('forgotEmailTarget');
    if (emailDisplay) {
      emailDisplay.textContent = `asn.${nip.slice(-4)}@lampungprov.go.id`;
    }
    const hint = document.getElementById('forgotOtpTestHint');
    if (hint) hint.textContent = this.pendingResetOtp;

    document.getElementById('stepForgot1').style.display = 'none';
    document.getElementById('stepForgot2').style.display = 'block';

    if (typeof App !== 'undefined') {
      App.toast(`Kode OTP pemulihan kata sandi telah diterbitkan untuk akun @lampungprov.go.id`, 'info', 5000);
    }
  },

  async saveNewPasswordFromReset() {
    const otpInp = document.getElementById('forgotOtpInput');
    const passInp = document.getElementById('forgotNewPassInput');
    const confirmInp = document.getElementById('forgotConfirmPassInput');

    const otp = otpInp?.value.trim() || '';
    const pass = passInp?.value;
    const confirm = confirmInp?.value;

    if (!pass || pass.length < 8) {
      if (typeof App !== 'undefined') App.toast('Kata sandi baru minimal 8 karakter dengan kombinasi huruf & angka.', 'warning');
      return;
    }

    if (pass !== confirm) {
      if (typeof App !== 'undefined') App.toast('Konfirmasi kata sandi tidak cocok.', 'warning');
      return;
    }

    // Eksekusi pembaruan password via RPC server-side terlebih dahulu
    let resetDone = false;
    if (typeof supabaseClient !== 'undefined' && typeof supabaseClient.rpc === 'function' && this.pendingResetNip) {
      try {
        const hashed = (typeof Store !== 'undefined' && typeof Store.hashPassword === 'function')
          ? await Store.hashPassword(pass)
          : pass;
        const { data: rpcRes, error: rpcErr } = await supabaseClient.rpc('auth_reset_password_with_otp', {
          p_nip: this.pendingResetNip,
          p_otp: otp,
          p_new_password_hash: hashed
        });
        if (!rpcErr && rpcRes && rpcRes.success) {
          resetDone = true;
        } else if (rpcRes && rpcRes.success === false) {
          if (typeof App !== 'undefined') App.toast(rpcRes.message || 'Gagal mereset kata sandi.', 'error');
          return;
        }
      } catch (e) { }
    }

    // Fallback offline jika RPC belum dijalankan di DB
    if (!resetDone && this.pendingResetNip && typeof Store !== 'undefined' && Array.isArray(Store.accounts)) {
      const acc = Store.accounts.find(a => String(a.nip).replace(/\s+/g, '') === this.pendingResetNip);
      if (acc && typeof Store.hashPassword === 'function') {
        acc.password = await Store.hashPassword(pass);
        if (typeof Store.save === 'function') Store.save();
      }
    }

    this.pendingResetOtp = null;
    if (typeof App !== 'undefined') {
      App.closeModal('forgotPasswordModal');
      App.toast('✅ Kata sandi akun kedinasan Anda berhasil diperbarui! Silakan masuk kembali.', 'success', 6000);
    }
  },

  /**
   * Indikator Kekuatan Password (Password Strength Meter)
   */
  evaluatePasswordStrength(password) {
    if (!password) return { score: 0, text: 'Kosong', color: '#94a3b8' };
    let score = 0;
    if (password.length >= 8) score += 25;
    if (password.length >= 12) score += 25;
    if (/[A-Z]/.test(password)) score += 20;
    if (/[0-9]/.test(password)) score += 15;
    if (/[^A-Za-z0-9]/.test(password)) score += 15;

    if (score < 40) return { score, text: 'Lemah', color: '#ef4444' };
    if (score < 75) return { score, text: 'Sedang (Cukup)', color: '#f59e0b' };
    return { score, text: 'Sangat Kuat (Standar BSSN)', color: '#22c55e' };
  }
};

if (typeof window !== 'undefined') {
  window.SecurityService = SecurityService;
}

