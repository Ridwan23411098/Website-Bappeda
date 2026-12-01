import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  Modal,
  TextInput,
  RefreshControl,
  Linking
} from 'react-native';
import { supabase } from '../services/supabase';
import { realtimeService } from '../services/realtime';

const DEFAULT_PROGRAMS = [
  {
    id: 1,
    kompetensi: 'Analisis Data Perencanaan',
    metode: 'Klasikal / Workshop',
    topik: 'Pelatihan Analisis Data Perencanaan dengan Python & PowerBI',
    penyelenggara: 'BPSDM Provinsi Lampung',
    jp: 20,
    periode: 'Triwulan I (Maret 2026)',
    status: 'Disetujui'
  },
  {
    id: 2,
    kompetensi: 'Perumusan Kebijakan Publik',
    metode: 'Non-Klasikal / E-Learning',
    topik: 'Penyusunan Kajian Naskah Akademik Dokumen RKPD & RPJMD',
    penyelenggara: 'Pusbindiklatren Bappenas',
    jp: 15,
    periode: 'Triwulan II (Juni 2026)',
    status: 'Direncanakan'
  },
  {
    id: 3,
    kompetensi: 'Manajemen Risiko SPBE',
    metode: 'Bimbingan Teknis',
    topik: 'Penerapan Sistem Informasi Manajemen Talenta ASN & SPBE',
    penyelenggara: 'Diskominfotik & Bappeda Lampung',
    jp: 10,
    periode: 'Triwulan III (September 2026)',
    status: 'Direncanakan'
  }
];

const DEFAULT_ACTION_PLANS = [
  {
    id: 1,
    program: 'Pelatihan Analisis Data Perencanaan dengan Python & PowerBI',
    rencanaAksi: 'Membangun Dashboard Real-time Monitoring IKU Bappeda Provinsi Lampung TA 2026',
    outputKonkret: 'Aplikasi Dashboard PowerBI',
    targetWaktu: 'April 2026',
    status: 'Tuntas Terealisasi',
    tipeBukti: 'link',
    buktiTindakLanjut: 'https://website-bappeda.vercel.app',
    buktiUrl: 'https://website-bappeda.vercel.app',
    keteranganBukti: 'Dashboard IKU terintegrasi telah beroperasi di lingkup Bappeda Lampung.',
    statusPengesahan: 'Disahkan Atasan',
    nilaiDampak: 5,
    namaVerifikator: 'Dr. ANANG RISGIYANTO, S.K.M., M.Kes.',
    evaluasiAtasan: 'Sangat berdampak terhadap percepatan pemantauan kinerja IKU daerah.'
  },
  {
    id: 2,
    program: 'Penyusunan Kajian Naskah Akademik Dokumen RKPD & RPJMD',
    rencanaAksi: 'Menyusun Bab IV Analisis Proyeksi Pendapatan & Belanja Daerah RKPD 2027',
    outputKonkret: 'Draft Bab IV RKPD',
    targetWaktu: 'Juli 2026',
    status: 'Sedang Berjalan',
    tipeBukti: 'file',
    buktiTindakLanjut: '',
    buktiUrl: '',
    keteranganBukti: '',
    statusPengesahan: 'Belum Diunggah',
    nilaiDampak: 5,
    evaluasiAtasan: ''
  }
];

export default function IdpScreen({ user }) {
  const cleanUserNip = String(user?.nip || '').replace(/\s+/g, '');
  const isSupervisor = user?.role === 'admin' || user?.role === 'pimpinan';

  const [programs, setPrograms] = useState(DEFAULT_PROGRAMS);
  const [actionPlans, setActionPlans] = useState(DEFAULT_ACTION_PLANS);
  const [submitting, setSubmitting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [idpStatus, setIdpStatus] = useState('Diajukan ke Atasan');

  // Upload Evidence Modal State
  const [uploadModalVisible, setUploadModalVisible] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState(null);
  const [evidenceType, setEvidenceType] = useState('link');
  const [evidenceDocName, setEvidenceDocName] = useState('');
  const [evidenceUrl, setEvidenceUrl] = useState('');
  const [evidenceDesc, setEvidenceDesc] = useState('');
  const [savingEvidence, setSavingEvidence] = useState(false);

  // View & Validate Evidence Modal State
  const [viewModalVisible, setViewModalVisible] = useState(false);
  const [viewingPlan, setViewingPlan] = useState(null);
  const [supRating, setSupRating] = useState(5);
  const [supNotes, setSupNotes] = useState('');
  const [validating, setValidating] = useState(false);

  // Add / Edit Action Plan Modal State
  const [planModalVisible, setPlanModalVisible] = useState(false);
  const [editingPlanId, setEditingPlanId] = useState(null);
  const [formProgram, setFormProgram] = useState('');
  const [formAksi, setFormAksi] = useState('');
  const [formOutput, setFormOutput] = useState('');
  const [formTarget, setFormTarget] = useState('Triwulan III 2026');

  const fetchCloudData = useCallback(async () => {
    setRefreshing(true);
    try {
      if (cleanUserNip) {
        const { data: sub } = await supabase
          .from('idp_submissions')
          .select('status')
          .eq('nip', cleanUserNip)
          .limit(1)
          .maybeSingle();
        if (sub && sub.status) setIdpStatus(sub.status);

        const { data: progRows } = await supabase
          .from('idp_programs')
          .select('*')
          .eq('nip', cleanUserNip)
          .order('id', { ascending: true });
        if (progRows && progRows.length > 0) {
          setPrograms(progRows.map(p => ({
            id: p.id,
            kompetensi: p.kompetensi,
            metode: p.metode,
            topik: p.topik,
            penyelenggara: p.penyelenggara || 'Bappeda Prov. Lampung',
            jp: p.jp || 0,
            periode: p.periode || '2026',
            status: p.status || 'Direncanakan'
          })));
        }

        const { data: apRows, error: apErr } = await supabase
          .from('action_plans')
          .select('*')
          .eq('nip', cleanUserNip)
          .order('updated_at', { ascending: false });
        if (!apErr && apRows && apRows.length > 0) {
          setActionPlans(apRows.map(r => ({
            id: Number(r.id),
            nip: r.nip,
            pegawai: r.pegawai,
            program: r.program,
            rencanaAksi: r.rencana_aksi,
            outputKonkret: r.output_konkret,
            targetWaktu: r.target_waktu,
            status: r.status,
            tipeBukti: r.tipe_bukti || 'file',
            buktiTindakLanjut: r.bukti_tindak_lanjut,
            buktiUrl: r.bukti_url || '',
            namaFileBukti: r.nama_file_bukti,
            keteranganBukti: r.keterangan_bukti || '',
            tanggalUnggah: r.tanggal_unggah,
            statusPengesahan: r.status_pengesahan || 'Belum Diunggah',
            evaluasiAtasan: r.evaluasi_atasan || '',
            nilaiDampak: r.nilai_dampak || 5,
            namaVerifikator: r.nama_verifikator || '',
            tanggalPengesahan: r.tanggal_pengesahan || ''
          })));
        }
      }
    } catch (e) {
      console.warn('Mobile IdpScreen cloud sync notice:', e.message);
    } finally {
      setRefreshing(false);
    }
  }, [cleanUserNip]);

  useEffect(() => {
    fetchCloudData();
    const unsub = realtimeService.subscribe((event) => {
      if (
        event.type === 'ACTION_PLAN_CHANGED' ||
        event.type === 'ACTION_PLAN_VALIDATED' ||
        event.type === 'IDP_VERIFIED' ||
        event.type === 'IDP_SUBMISSION_CHANGED'
      ) {
        fetchCloudData();
      }
    });
    return () => unsub();
  }, [fetchCloudData]);

  const totalJp = programs.reduce((acc, p) => acc + (p.jp || 0), 0);
  const tuntasCount = actionPlans.filter(p => p.statusPengesahan === 'Disahkan Atasan' || p.status === 'Selesai' || p.status === 'Tuntas Terealisasi').length;
  const berjalanCount = Math.max(0, actionPlans.length - tuntasCount);

  const upsertActionPlanToCloud = async (plan) => {
    try {
      await supabase.from('action_plans').upsert({
        id: Number(plan.id),
        nip: cleanUserNip || '197407072002121008',
        pegawai: user?.name || 'Pegawai ASN Bappeda',
        unit_kerja: user?.unitKerja || 'Bappeda Provinsi Lampung',
        tahun: 2026,
        program: plan.program || '',
        rencana_aksi: plan.rencanaAksi || '',
        output_konkret: plan.outputKonkret || '',
        target_waktu: plan.targetWaktu || '2026',
        status: plan.status || 'Sedang Berjalan',
        bukti_tindak_lanjut: plan.buktiTindakLanjut || '',
        bukti_url: plan.buktiUrl || '',
        nama_file_bukti: plan.namaFileBukti || null,
        tipe_bukti: plan.tipeBukti || 'file',
        keterangan_bukti: plan.keteranganBukti || '',
        tanggal_unggah: plan.tanggalUnggah || null,
        status_pengesahan: plan.statusPengesahan || 'Belum Diunggah',
        evaluasi_atasan: plan.evaluasiAtasan || '',
        nilai_dampak: Number(plan.nilaiDampak) || 5,
        nama_verifikator: plan.namaVerifikator || null,
        tanggal_pengesahan: plan.tanggalPengesahan || null,
        updated_at: new Date().toISOString()
      }, { onConflict: 'id' });
    } catch (e) {
      console.warn('Cloud action_plans upsert note:', e.message);
    }
  };

  const handleOpenUploadModal = (ap) => {
    setSelectedPlan(ap);
    setEvidenceType(ap.tipeBukti === 'file' ? 'file' : 'link');
    setEvidenceDocName(ap.namaFileBukti || (ap.tipeBukti === 'file' ? ap.buktiTindakLanjut : '') || '');
    setEvidenceUrl(ap.buktiUrl || (ap.tipeBukti === 'link' ? ap.buktiTindakLanjut : '') || '');
    setEvidenceDesc(ap.keteranganBukti || '');
    setUploadModalVisible(true);
  };

  const handleSaveEvidence = async () => {
    if (!selectedPlan) return;
    if (evidenceType === 'link' && !evidenceUrl.trim()) {
      Alert.alert('Perhatian', 'Harap masukkan tautan (URL) produk hasil kerja atau Google Drive / portal.');
      return;
    }
    if (evidenceType === 'file' && !evidenceDocName.trim()) {
      Alert.alert('Perhatian', 'Harap masukkan nama dokumen / nomor arsip bukti fisik hasil kerja.');
      return;
    }

    setSavingEvidence(true);
    try {
      const now = new Date();
      const dateStr = now.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
      const buktiLabel = evidenceType === 'link' ? evidenceUrl.trim() : evidenceDocName.trim();

      const updatedPlan = {
        ...selectedPlan,
        tipeBukti: evidenceType,
        buktiTindakLanjut: buktiLabel,
        buktiUrl: evidenceType === 'link' ? evidenceUrl.trim() : '',
        namaFileBukti: evidenceType === 'file' ? evidenceDocName.trim() : null,
        keteranganBukti: evidenceDesc.trim() || 'Bukti hasil implementasi diunggah melalui aplikasi mobile.',
        tanggalUnggah: `${dateStr}, ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')} WIB`,
        status: 'Tuntas Terealisasi',
        statusPengesahan: 'Menunggu Pengesahan Atasan'
      };

      setActionPlans(prev => prev.map(p => (p.id === updatedPlan.id ? updatedPlan : p)));
      await upsertActionPlanToCloud(updatedPlan);

      await supabase.from('notifikasi').insert([{
        penerima: 'admin',
        pengirim: user?.name || 'Pegawai ASN',
        judul: 'Bukti Hasil Kerja Diunggah (Mobile)',
        pesan: `${user?.name || 'Pegawai'} mengunggah bukti "${buktiLabel}" untuk rencana aksi "${updatedPlan.rencanaAksi}".`,
        tipe: 'info',
        dibaca: false,
        created_at: now.toISOString()
      }]);

      await realtimeService.broadcast('ACTION_PLAN_EVIDENCE_UPLOADED', {
        planId: updatedPlan.id,
        nip: cleanUserNip,
        pegawai: user?.name,
        rencanaAksi: updatedPlan.rencanaAksi
      }, user);

      setUploadModalVisible(false);
      Alert.alert('✅ Bukti Berhasil Diunggah', 'Bukti fisik tersimpan ke Cloud dan menunggu pengesahan Atasan Langsung.');
    } catch (e) {
      Alert.alert('Gagal Menyimpan', e.message);
    } finally {
      setSavingEvidence(false);
    }
  };

  const handleOpenViewModal = (ap) => {
    setViewingPlan(ap);
    setSupRating(ap.nilaiDampak || 5);
    setSupNotes(ap.evaluasiAtasan || '');
    setViewModalVisible(true);
  };

  const handleSupervisorValidate = async (newApprovalStatus) => {
    if (!viewingPlan) return;
    setValidating(true);
    try {
      const now = new Date();
      const dateStr = now.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
      const evalText = supNotes.trim() || (newApprovalStatus === 'Disahkan Atasan'
        ? 'Disahkan. Bukti hasil kerja nyata relevan dan berdampak positif bagi kinerja Bappeda.'
        : 'Perlu penyempurnaan dokumen bukti hasil kerja.');

      const updated = {
        ...viewingPlan,
        statusPengesahan: newApprovalStatus,
        nilaiDampak: supRating,
        evaluasiAtasan: evalText,
        namaVerifikator: user?.name || 'Atasan Langsung',
        tanggalPengesahan: dateStr
      };

      setActionPlans(prev => prev.map(p => (p.id === updated.id ? updated : p)));
      setViewingPlan(updated);
      await upsertActionPlanToCloud(updated);

      if (updated.nip) {
        await supabase.from('notifikasi').insert([{
          penerima: String(updated.nip).replace(/\s+/g, ''),
          pengirim: user?.name || 'Atasan Langsung',
          judul: newApprovalStatus === 'Disahkan Atasan' ? '✅ Hasil Kerja Disahkan Atasan' : '⚠️ Bukti Rencana Aksi Perlu Perbaikan',
          pesan: `"${updated.rencanaAksi}" dievaluasi (L4: ${supRating}/5): ${evalText}`,
          tipe: newApprovalStatus === 'Disahkan Atasan' ? 'success' : 'warning',
          dibaca: false,
          created_at: now.toISOString()
        }]);
      }

      await realtimeService.broadcast('ACTION_PLAN_VALIDATED', {
        planId: updated.id,
        statusPengesahan: newApprovalStatus,
        nilaiDampak: supRating
      }, user);

      setViewModalVisible(false);
      Alert.alert('✅ Pengesahan Tersimpan', `Status: ${newApprovalStatus} (Skor Dampak L4: ${supRating}/5).`);
    } catch (e) {
      Alert.alert('Gagal Mengesahkan', e.message);
    } finally {
      setValidating(false);
    }
  };

  const handleOpenPlanModal = (existing = null) => {
    if (existing) {
      setEditingPlanId(existing.id);
      setFormProgram(existing.program || '');
      setFormAksi(existing.rencanaAksi || '');
      setFormOutput(existing.outputKonkret || '');
      setFormTarget(existing.targetWaktu || 'Triwulan III 2026');
    } else {
      setEditingPlanId(null);
      setFormProgram(programs[0]?.topik || 'Program Pengembangan Kompetensi 2026');
      setFormAksi('');
      setFormOutput('');
      setFormTarget('Triwulan III 2026');
    }
    setPlanModalVisible(true);
  };

  const handleSavePlan = async () => {
    if (!formAksi.trim() || !formOutput.trim()) {
      Alert.alert('Perhatian', 'Uraian rencana aksi dan wujud hasil konkret wajib diisi.');
      return;
    }

    let targetPlan;
    if (editingPlanId) {
      const prevPlan = actionPlans.find(p => p.id === editingPlanId) || {};
      targetPlan = {
        ...prevPlan,
        program: formProgram.trim(),
        rencanaAksi: formAksi.trim(),
        outputKonkret: formOutput.trim(),
        targetWaktu: formTarget.trim()
      };
      setActionPlans(prev => prev.map(p => (p.id === editingPlanId ? targetPlan : p)));
    } else {
      targetPlan = {
        id: Date.now(),
        nip: cleanUserNip,
        pegawai: user?.name || 'Pegawai ASN',
        program: formProgram.trim(),
        rencanaAksi: formAksi.trim(),
        outputKonkret: formOutput.trim(),
        targetWaktu: formTarget.trim(),
        status: 'Sedang Berjalan',
        statusPengesahan: 'Belum Diunggah',
        buktiTindakLanjut: '',
        buktiUrl: ''
      };
      setActionPlans(prev => [targetPlan, ...prev]);
    }

    setPlanModalVisible(false);
    await upsertActionPlanToCloud(targetPlan);
    Alert.alert('✅ Tersimpan', 'Rencana aksi berhasil disimpan & disinkronkan ke server.');
  };

  const handleDeleteProgram = (id) => {
    Alert.alert('Hapus Program', 'Apakah Anda yakin ingin menghapus program ini dari rencana IDP?', [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Hapus',
        style: 'destructive',
        onPress: () => setPrograms(prev => prev.filter(p => p.id !== id))
      }
    ]);
  };

  const handleDeleteActionPlan = (id) => {
    Alert.alert('Hapus Rencana Aksi', 'Apakah Anda yakin ingin menghapus komitmen tindak lanjut ini?', [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Hapus',
        style: 'destructive',
        onPress: async () => {
          setActionPlans(prev => prev.filter(p => p.id !== id));
          try {
            await supabase.from('action_plans').delete().eq('id', Number(id));
          } catch (e) {}
        }
      }
    ]);
  };

  const handleDownloadDoc = (docTitle) => {
    Alert.alert('📄 Berkas Portofolio Resmi', `Menyiapkan pratinjau/unduhan ${docTitle} melalui portal web resmi.`, [
      { text: 'Tutup', style: 'cancel' },
      { text: 'Buka di Browser', onPress: () => Linking.openURL('https://website-bappeda.vercel.app') }
    ]);
  };

  const handleSubmitIdp = async () => {
    setSubmitting(true);
    try {
      await supabase
        .from('idp_submissions')
        .upsert({
          nip: cleanUserNip,
          tahun: '2026',
          status: 'Diajukan ke Atasan',
          progress: Math.min(100, Math.round((totalJp / 20) * 100)),
          submitted_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        });

      await supabase.from('notifikasi').insert([{
        penerima: 'admin',
        pengirim: user.name,
        judul: 'Pengajuan IDP Baru (Mobile)',
        pesan: `${user.name} mengajukan usulan rencana IDP 2026 via aplikasi smartphone (${totalJp} JP).`,
        tipe: 'info',
        dibaca: false,
        created_at: new Date().toISOString()
      }]);

      await realtimeService.broadcast('IDP_SUBMITTED', {
        pegawai: user.name,
        nip: cleanUserNip,
        totalJp: totalJp,
        totalProgram: programs.length,
        tahun: 2026
      }, user);

      setIdpStatus('Diajukan ke Atasan');
      Alert.alert(
        '🚀 Pengajuan Berhasil Disiarkan',
        `Rancangan IDP Tahun 2026 (${totalJp} JP) telah diajukan dan tersinkronisasi real-time ke Portal Web & Pimpinan.`
      );
    } catch (err) {
      Alert.alert('Gagal', err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={fetchCloudData} />}
      >
        {/* Header Info */}
        <View style={styles.headerCard}>
          <View style={styles.headerTop}>
            <Text style={styles.headerTitle}>Rencana IDP TA 2026</Text>
            <View style={styles.badgeStatus}>
              <Text style={styles.badgeStatusText}>{idpStatus}</Text>
            </View>
          </View>
          <Text style={styles.headerSubtitle}>
            Dokumen Rencana Pengembangan Kompetensi Individu Pegawai Bappeda Lampung
          </Text>
          <View style={styles.summaryBar}>
            <Text style={styles.summaryItem}>📌 <Text style={{ fontWeight: '700' }}>{programs.length}</Text> Program Terdaftar</Text>
            <Text style={styles.summaryItem}>⏱️ <Text style={{ fontWeight: '700' }}>{totalJp}</Text> Total JP</Text>
          </View>
        </View>

        {/* Program Items */}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <Text style={styles.listSectionTitle}>Daftar Usulan Kegiatan Diklat</Text>
          <Text style={{ fontSize: 11, color: '#64748b' }}>{programs.length} Kegiatan</Text>
        </View>

        {programs.map((item, index) => (
          <View key={item.id} style={styles.programCard}>
            <View style={styles.cardHeader}>
              <View style={styles.numberCircle}>
                <Text style={styles.numberText}>{index + 1}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.programKompetensi}>{item.kompetensi}</Text>
                <Text style={styles.programMetode}>{item.metode}</Text>
              </View>
              <View style={styles.jpPill}>
                <Text style={styles.jpPillText}>{item.jp} JP</Text>
              </View>
            </View>

            <Text style={styles.programTopik}>{item.topik}</Text>

            <View style={styles.cardFooter}>
              <Text style={styles.programPenyelenggara}>🏛️ {item.penyelenggara}</Text>
              <Text style={styles.programPeriode}>📅 {item.periode}</Text>
            </View>

            <View style={styles.cardActions}>
              <TouchableOpacity
                style={styles.btnActionDelete}
                onPress={() => handleDeleteProgram(item.id)}
                activeOpacity={0.75}
              >
                <Text style={styles.btnActionDeleteText}>🗑️ Hapus</Text>
              </TouchableOpacity>
            </View>
          </View>
        ))}

        {/* Tindak Lanjut & Rencana Aksi (Evidence & Validation Loop) */}
        <View style={{ marginTop: 14, marginBottom: 8 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <Text style={[styles.listSectionTitle, { marginBottom: 0 }]}>Tindak Lanjut &amp; Rencana Aksi</Text>
            <TouchableOpacity style={styles.addPlanBtn} onPress={() => handleOpenPlanModal(null)}>
              <Text style={styles.addPlanBtnText}>+ Rencana Aksi</Text>
            </TouchableOpacity>
          </View>
          <Text style={{ fontSize: 11, color: '#64748b', marginBottom: 10 }}>
            Unggah bukti fisik hasil nyata &amp; pantau pengesahan Atasan Langsung (Kirkpatrick Level 4)
          </Text>

          <View style={styles.actionStatsRow}>
            <View style={[styles.statBox, { backgroundColor: '#f0fdf4', borderColor: '#bbf7d0' }]}>
              <Text style={{ fontSize: 9.5, fontWeight: '750', color: '#15803d' }}>DISAHKAN</Text>
              <Text style={{ fontSize: 13.5, fontWeight: '800', color: '#166534', marginVertical: 1 }}>{tuntasCount} Hasil</Text>
              <Text style={{ fontSize: 9, color: '#15803d' }}>Terverifikasi L4</Text>
            </View>
            <View style={[styles.statBox, { backgroundColor: '#fffbeb', borderColor: '#fde68a' }]}>
              <Text style={{ fontSize: 9.5, fontWeight: '750', color: '#b45309' }}>PROSES</Text>
              <Text style={{ fontSize: 13.5, fontWeight: '800', color: '#92400e', marginVertical: 1 }}>{berjalanCount} Aksi</Text>
              <Text style={{ fontSize: 9, color: '#b45309' }}>Menunggu bukti/sah</Text>
            </View>
            <View style={[styles.statBox, { backgroundColor: '#f8fafc', borderColor: '#e2e8f0' }]}>
              <Text style={{ fontSize: 9.5, fontWeight: '750', color: '#475569' }}>TOTAL AKSI</Text>
              <Text style={{ fontSize: 13.5, fontWeight: '800', color: '#1e293b', marginVertical: 1 }}>{actionPlans.length} Rencana</Text>
              <Text style={{ fontSize: 9, color: '#64748b' }}>Sinkron Cloud</Text>
            </View>
          </View>

          {actionPlans.map((ap, idx) => {
            const hasEvidence = Boolean(ap.buktiTindakLanjut || ap.buktiUrl || ap.namaFileBukti);
            const isApproved = ap.statusPengesahan === 'Disahkan Atasan';
            const needsRevision = ap.statusPengesahan === 'Perlu Perbaikan';

            return (
              <View key={ap.id} style={styles.actionPlanCard}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <View style={{ flex: 1, paddingRight: 6 }}>
                    <Text style={{ fontSize: 10.5, color: '#64748b', fontWeight: '600' }}>#{idx + 1} • {ap.program}</Text>
                    <Text style={{ fontSize: 12, fontWeight: '750', color: '#0f172a', marginTop: 2 }}>{ap.rencanaAksi}</Text>
                  </View>
                  <View style={[
                    styles.statusBadge,
                    isApproved ? styles.badgeSuccess : needsRevision ? styles.badgeDanger : styles.badgeWarning
                  ]}>
                    <Text style={[
                      styles.statusBadgeText,
                      isApproved ? styles.badgeSuccessText : needsRevision ? styles.badgeDangerText : styles.badgeWarningText
                    ]}>
                      {isApproved ? '✓ Disahkan' : needsRevision ? '⚠️ Revisi' : ap.status}
                    </Text>
                  </View>
                </View>

                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8, paddingTop: 6, borderTopWidth: 1, borderTopColor: '#f1f5f9' }}>
                  <View style={{ flex: 1, paddingRight: 8 }}>
                    <Text style={{ fontSize: 9.5, color: '#64748b' }}>Wujud Hasil / Produk:</Text>
                    <Text style={{ fontSize: 11, fontWeight: '700', color: '#1e3a8a' }}>{ap.outputKonkret}</Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={{ fontSize: 9.5, color: '#64748b' }}>Target:</Text>
                    <Text style={{ fontSize: 11, fontWeight: '600', color: '#334155' }}>{ap.targetWaktu}</Text>
                  </View>
                </View>

                {/* Evidence & Validation Loop Bar */}
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8, paddingTop: 6, borderTopWidth: 1, borderTopColor: '#f1f5f9', flexWrap: 'wrap', gap: 6 }}>
                  <View style={{ flexDirection: 'row', gap: 6 }}>
                    {hasEvidence && (
                      <TouchableOpacity
                        style={styles.evidenceViewBtn}
                        onPress={() => handleOpenViewModal(ap)}
                        activeOpacity={0.75}
                      >
                        <Text style={{ fontSize: 10.5, fontWeight: '750', color: '#0369a1' }}>📄 Lihat &amp; Validasi</Text>
                      </TouchableOpacity>
                    )}
                    <TouchableOpacity
                      style={styles.evidenceUploadBtn}
                      onPress={() => handleOpenUploadModal(ap)}
                      activeOpacity={0.75}
                    >
                      <Text style={{ fontSize: 10.5, fontWeight: '750', color: '#1d4ed8' }}>
                        {hasEvidence ? '🔄 Perbarui Bukti' : '📤 + Unggah Bukti'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                  <Text style={{ fontSize: 10, fontWeight: '800', color: isApproved ? '#16a34a' : needsRevision ? '#dc2626' : '#d97706' }}>
                    {ap.statusPengesahan || 'Belum Diunggah'}
                  </Text>
                </View>

                <View style={[styles.cardActions, { marginTop: 8 }]}>
                  <TouchableOpacity
                    style={styles.btnActionEdit}
                    onPress={() => handleOpenPlanModal(ap)}
                    activeOpacity={0.75}
                  >
                    <Text style={styles.btnActionEditText}>✏️ Edit</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.btnActionDelete}
                    onPress={() => handleDeleteActionPlan(ap.id)}
                    activeOpacity={0.75}
                  >
                    <Text style={styles.btnActionDeleteText}>🗑️ Hapus</Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          })}
        </View>

        {/* Paket Dokumen Output Akhir */}
        <View style={styles.docHubCard}>
          <Text style={{ fontSize: 13, fontWeight: '800', color: '#0b2545' }}>Paket Berkas Portofolio Resmi ASN</Text>
          <Text style={{ fontSize: 10.5, color: '#64748b', marginTop: 2, marginBottom: 10 }}>
            Dokumen resmi yang diterbitkan sistem untuk kenaikan pangkat SIASN BKN &amp; BPSDMD
          </Text>
          <View style={{ gap: 6 }}>
            {[
              'Surat Keterangan Pemenuhan 20 JP',
              'Lembar Komitmen Rencana Aksi (Action Plan)',
              'Formulir Rekap Usulan IDP Tahunan',
              'Paket Portofolio Kenaikan Pangkat SIASN'
            ].map((docName, i) => (
              <TouchableOpacity
                key={i}
                style={styles.docRowBtn}
                onPress={() => handleDownloadDoc(docName)}
                activeOpacity={0.7}
              >
                <Text style={{ fontSize: 11, fontWeight: '600', color: '#1e293b', flex: 1 }}>📑 {docName}</Text>
                <Text style={{ fontSize: 10.5, fontWeight: '700', color: '#1e3a8a' }}>Unduh ➔</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        <TouchableOpacity
          style={[styles.submitBtn, submitting && { opacity: 0.7 }]}
          onPress={handleSubmitIdp}
          disabled={submitting}
          activeOpacity={0.85}
        >
          {submitting ? (
            <ActivityIndicator color="#ffffff" />
          ) : (
            <>
              <Text style={styles.submitBtnText}>Ajukan IDP ke Verifikator SDM</Text>
              <Text style={styles.submitBtnSub}>Siarkan langsung secara Real-Time ke Portal Web &amp; Pimpinan</Text>
            </>
          )}
        </TouchableOpacity>
      </ScrollView>

      {/* MODAL 1: UNGGAH BUKTI FISIK HASIL KERJA */}
      <Modal visible={uploadModalVisible} transparent animationType="slide" onRequestClose={() => setUploadModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>📤 Unggah Bukti Hasil Kerja</Text>
            <Text style={styles.modalSubtitle}>{selectedPlan?.rencanaAksi}</Text>

            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
              <TouchableOpacity
                style={[styles.tabPill, evidenceType === 'link' && styles.tabPillActive]}
                onPress={() => setEvidenceType('link')}
              >
                <Text style={[styles.tabPillText, evidenceType === 'link' && styles.tabPillTextActive]}>🔗 Tautan URL / Drive</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.tabPill, evidenceType === 'file' && styles.tabPillActive]}
                onPress={() => setEvidenceType('file')}
              >
                <Text style={[styles.tabPillText, evidenceType === 'file' && styles.tabPillTextActive]}>📄 Nama / Nomor Arsip</Text>
              </TouchableOpacity>
            </View>

            {evidenceType === 'link' ? (
              <TextInput
                style={styles.modalInput}
                placeholder="https://drive.google.com/... atau tautan dashboard"
                placeholderTextColor="#94a3b8"
                autoCapitalize="none"
                value={evidenceUrl}
                onChangeText={setEvidenceUrl}
              />
            ) : (
              <TextInput
                style={styles.modalInput}
                placeholder="Contoh: SK_SOP_Perencanaan_2026.pdf"
                placeholderTextColor="#94a3b8"
                value={evidenceDocName}
                onChangeText={setEvidenceDocName}
              />
            )}

            <TextInput
              style={[styles.modalInput, { height: 76, textAlignVertical: 'top' }]}
              placeholder="Ringkasan capaian & dampak implementasi di unit kerja..."
              placeholderTextColor="#94a3b8"
              multiline
              value={evidenceDesc}
              onChangeText={setEvidenceDesc}
            />

            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.modalCancelBtn} onPress={() => setUploadModalVisible(false)}>
                <Text style={styles.modalCancelText}>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalSaveBtn} onPress={handleSaveEvidence} disabled={savingEvidence}>
                {savingEvidence ? <ActivityIndicator color="#fff" /> : <Text style={styles.modalSaveText}>Simpan &amp; Ajukan</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* MODAL 2: PRATINJAU BUKTI & LEMBAR PENGESAHAN ATASAN (L4) */}
      <Modal visible={viewModalVisible} transparent animationType="slide" onRequestClose={() => setViewModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}>
            <View style={styles.modalCard}>
              <Text style={styles.modalTitle}>📄 Bukti &amp; Pengesahan Atasan</Text>
              <Text style={styles.modalSubtitle}>{viewingPlan?.rencanaAksi}</Text>

              <View style={styles.infoBox}>
                <Text style={styles.infoLabel}>Wujud Produk Konkret:</Text>
                <Text style={styles.infoVal}>{viewingPlan?.outputKonkret || '-'}</Text>
                <Text style={[styles.infoLabel, { marginTop: 8 }]}>Bukti Dilampirkan:</Text>
                <Text style={styles.infoVal}>{viewingPlan?.namaFileBukti || viewingPlan?.buktiTindakLanjut || '-'}</Text>
                {Boolean(viewingPlan?.buktiUrl && viewingPlan.buktiUrl.startsWith('http')) && (
                  <TouchableOpacity
                    style={{ marginTop: 8, backgroundColor: '#0284c7', paddingVertical: 7, paddingHorizontal: 12, borderRadius: 7, alignSelf: 'flex-start' }}
                    onPress={() => Linking.openURL(viewingPlan.buktiUrl)}
                  >
                    <Text style={{ color: '#fff', fontSize: 11, fontWeight: '700' }}>Buka Berkas / Tautan Cloud ➔</Text>
                  </TouchableOpacity>
                )}
                <Text style={[styles.infoLabel, { marginTop: 8 }]}>Status Pengesahan:</Text>
                <Text style={[styles.infoVal, { color: viewingPlan?.statusPengesahan === 'Disahkan Atasan' ? '#16a34a' : '#d97706' }]}>
                  {viewingPlan?.statusPengesahan || 'Menunggu Pengesahan Atasan'}
                </Text>
                {Boolean(viewingPlan?.evaluasiAtasan) && (
                  <>
                    <Text style={[styles.infoLabel, { marginTop: 8 }]}>Catatan Atasan (Skor L4: {viewingPlan?.nilaiDampak || 5}/5):</Text>
                    <Text style={styles.infoVal}>"{viewingPlan.evaluasiAtasan}"</Text>
                  </>
                )}
              </View>

              {isSupervisor && (
                <View style={{ marginTop: 10 }}>
                  <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#0f172a', marginBottom: 6 }}>
                    Evaluasi Dampak Kirkpatrick Level 4 (1–5):
                  </Text>
                  <View style={{ flexDirection: 'row', gap: 6, marginBottom: 10 }}>
                    {[1, 2, 3, 4, 5].map(score => (
                      <TouchableOpacity
                        key={score}
                        style={[styles.scoreBtn, supRating === score && styles.scoreBtnActive]}
                        onPress={() => setSupRating(score)}
                      >
                        <Text style={[styles.scoreBtnText, supRating === score && styles.scoreBtnTextActive]}>{score} ★</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  <TextInput
                    style={[styles.modalInput, { height: 64, textAlignVertical: 'top' }]}
                    placeholder="Catatan evaluasi / arahan atasan langsung..."
                    placeholderTextColor="#94a3b8"
                    multiline
                    value={supNotes}
                    onChangeText={setSupNotes}
                  />
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <TouchableOpacity
                      style={[styles.modalSaveBtn, { backgroundColor: '#dc2626' }]}
                      onPress={() => handleSupervisorValidate('Perlu Perbaikan')}
                      disabled={validating}
                    >
                      <Text style={styles.modalSaveText}>⚠️ Revisi</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.modalSaveBtn, { backgroundColor: '#16a34a' }]}
                      onPress={() => handleSupervisorValidate('Disahkan Atasan')}
                      disabled={validating}
                    >
                      <Text style={styles.modalSaveText}>✓ Sahkan</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              )}

              <TouchableOpacity style={[styles.modalCancelBtn, { marginTop: 10 }]} onPress={() => setViewModalVisible(false)}>
                <Text style={styles.modalCancelText}>Tutup</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </Modal>

      {/* MODAL 3: TAMBAH / EDIT RENCANA AKSI */}
      <Modal visible={planModalVisible} transparent animationType="slide" onRequestClose={() => setPlanModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>{editingPlanId ? '✏️ Edit Rencana Aksi' : '➕ Tambah Rencana Aksi'}</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="Program pelatihan terkait..."
              placeholderTextColor="#94a3b8"
              value={formProgram}
              onChangeText={setFormProgram}
            />
            <TextInput
              style={[styles.modalInput, { height: 68, textAlignVertical: 'top' }]}
              placeholder="Uraian rencana aksi konkret..."
              placeholderTextColor="#94a3b8"
              multiline
              value={formAksi}
              onChangeText={setFormAksi}
            />
            <TextInput
              style={styles.modalInput}
              placeholder="Wujud output konkret (mis. SOP / Dashboard / Kajian)"
              placeholderTextColor="#94a3b8"
              value={formOutput}
              onChangeText={setFormOutput}
            />
            <TextInput
              style={styles.modalInput}
              placeholder="Target waktu (mis. Triwulan III 2026)"
              placeholderTextColor="#94a3b8"
              value={formTarget}
              onChangeText={setFormTarget}
            />
            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.modalCancelBtn} onPress={() => setPlanModalVisible(false)}>
                <Text style={styles.modalCancelText}>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalSaveBtn} onPress={handleSavePlan}>
                <Text style={styles.modalSaveText}>Simpan</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  content: { padding: 16, paddingBottom: 36 },
  headerCard: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0'
  },
  headerTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  headerTitle: { fontSize: 16, fontWeight: '800', color: '#0b2545' },
  badgeStatus: {
    backgroundColor: '#e0f2fe',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#7dd3fc'
  },
  badgeStatusText: { fontSize: 10.5, fontWeight: '750', color: '#0369a1' },
  headerSubtitle: { fontSize: 11, color: '#64748b', marginTop: 4, lineHeight: 16 },
  summaryBar: {
    flexDirection: 'row',
    gap: 16,
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9'
  },
  summaryItem: { fontSize: 11.5, color: '#334155' },
  listSectionTitle: { fontSize: 13.5, fontWeight: '750', color: '#0f172a', marginBottom: 10 },
  programCard: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    elevation: 2
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 },
  numberCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#0b2545',
    alignItems: 'center',
    justifyContent: 'center'
  },
  numberText: { color: '#ffffff', fontSize: 11, fontWeight: '700' },
  programKompetensi: { fontSize: 12.5, fontWeight: '750', color: '#0f172a' },
  programMetode: { fontSize: 10.5, color: '#64748b' },
  jpPill: {
    backgroundColor: '#ecfdf5',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#a7f3d0'
  },
  jpPillText: { fontSize: 11, fontWeight: '800', color: '#047857' },
  programTopik: { fontSize: 12, color: '#1e293b', fontWeight: '600', lineHeight: 18, marginBottom: 10 },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
    paddingTop: 8
  },
  programPenyelenggara: { fontSize: 10, color: '#64748b' },
  programPeriode: { fontSize: 10, color: '#64748b' },
  submitBtn: {
    backgroundColor: '#1e3a8a',
    borderRadius: 12,
    padding: 14,
    alignItems: 'center',
    marginTop: 10,
    elevation: 4
  },
  submitBtnText: { color: '#ffffff', fontSize: 13.5, fontWeight: '750' },
  submitBtnSub: { color: '#93c5fd', fontSize: 10.5, marginTop: 2 },
  cardActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9'
  },
  btnActionEdit: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1'
  },
  btnActionEditText: { fontSize: 11, fontWeight: '700', color: '#1e3a8a' },
  btnActionDelete: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fca5a5'
  },
  btnActionDeleteText: { fontSize: 11, fontWeight: '700', color: '#dc2626' },
  addPlanBtn: {
    backgroundColor: '#1e3a8a',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8
  },
  addPlanBtnText: { color: '#ffffff', fontSize: 10.5, fontWeight: '750' },
  actionStatsRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  statBox: { flex: 1, padding: 10, borderRadius: 10, borderWidth: 1, alignItems: 'center' },
  actionPlanCard: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0'
  },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, borderWidth: 1 },
  badgeSuccess: { backgroundColor: '#f0fdf4', borderColor: '#86efac' },
  badgeSuccessText: { fontSize: 10, fontWeight: '800', color: '#16a34a' },
  badgeWarning: { backgroundColor: '#fffbeb', borderColor: '#fde68a' },
  badgeWarningText: { fontSize: 10, fontWeight: '800', color: '#d97706' },
  badgeDanger: { backgroundColor: '#fef2f2', borderColor: '#fca5a5' },
  badgeDangerText: { fontSize: 10, fontWeight: '800', color: '#dc2626' },
  evidenceViewBtn: {
    paddingVertical: 5,
    paddingHorizontal: 9,
    backgroundColor: '#f0f9ff',
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#bae6fd'
  },
  evidenceUploadBtn: {
    paddingVertical: 5,
    paddingHorizontal: 9,
    backgroundColor: '#eff6ff',
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#bfdbfe'
  },
  docHubCard: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 14,
    marginTop: 10,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0'
  },
  docRowBtn: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0'
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'center',
    padding: 16
  },
  modalCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: '#e2e8f0'
  },
  modalTitle: { fontSize: 15.5, fontWeight: '800', color: '#0b2545', marginBottom: 4 },
  modalSubtitle: { fontSize: 11.5, color: '#64748b', marginBottom: 12 },
  tabPill: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    alignItems: 'center',
    backgroundColor: '#f8fafc'
  },
  tabPillActive: { backgroundColor: '#1e3a8a', borderColor: '#1e3a8a' },
  tabPillText: { fontSize: 11, fontWeight: '700', color: '#475569' },
  tabPillTextActive: { color: '#ffffff' },
  modalInput: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 9,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 12.5,
    color: '#0f172a',
    backgroundColor: '#f8fafc',
    marginBottom: 10
  },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 6 },
  modalCancelBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    alignItems: 'center',
    backgroundColor: '#f8fafc'
  },
  modalCancelText: { fontSize: 12.5, fontWeight: '700', color: '#475569' },
  modalSaveBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 9,
    alignItems: 'center',
    backgroundColor: '#1e3a8a'
  },
  modalSaveText: { fontSize: 12.5, fontWeight: '750', color: '#ffffff' },
  infoBox: {
    backgroundColor: '#f8fafc',
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0'
  },
  infoLabel: { fontSize: 10, fontWeight: '700', color: '#64748b', textTransform: 'uppercase' },
  infoVal: { fontSize: 12, fontWeight: '700', color: '#0f172a', marginTop: 2 },
  scoreBtn: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    alignItems: 'center',
    backgroundColor: '#f8fafc'
  },
  scoreBtnActive: { backgroundColor: '#fef3c7', borderColor: '#f59e0b' },
  scoreBtnText: { fontSize: 11.5, fontWeight: '700', color: '#475569' },
  scoreBtnTextActive: { color: '#b45309' }
});
