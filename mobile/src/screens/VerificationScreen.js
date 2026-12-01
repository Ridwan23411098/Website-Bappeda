import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  Alert,
  Modal,
  TextInput,
  Linking
} from 'react-native';
import { supabase } from '../services/supabase';
import { realtimeService } from '../services/realtime';

const FALLBACK_SUBMISSIONS = [
  {
    id: 1,
    nip: '197407072002121008',
    nama: 'ANDI ARAFAT S.T., M.E.',
    jabatan: 'Sekretaris Bappeda Provinsi Lampung',
    unit: 'Sekretariat',
    jp: 24,
    status: 'Diajukan ke Atasan'
  },
  {
    id: 2,
    nip: '197305141998031007',
    nama: 'MEYDIANDRA EKA PUTRA S.P,MIP',
    jabatan: 'Kepala Bidang PMPE (Rendalev)',
    unit: 'Bidang PMPE (Rendalev)',
    jp: 22,
    status: 'Disetujui'
  }
];

export default function VerificationScreen({ user }) {
  const [activeTab, setActiveTab] = useState('idp'); // 'idp' | 'evidence'
  const [submissions, setSubmissions] = useState(FALLBACK_SUBMISSIONS);
  const [actionPlans, setActionPlans] = useState([]);
  const [refreshing, setRefreshing] = useState(false);

  // Modal State untuk Pengesahan Bukti Fisik Rencana Aksi (Kirkpatrick L4)
  const [valModalVisible, setValModalVisible] = useState(false);
  const [selectedEvidencePlan, setSelectedEvidencePlan] = useState(null);
  const [ratingL4, setRatingL4] = useState(5);
  const [supervisorNote, setSupervisorNote] = useState('');

  const fetchAllData = useCallback(async () => {
    setRefreshing(true);
    try {
      // 1. Ambil daftar pegawai (kolom aman tanpa password) untuk lookup nama & jabatan riil
      const { data: empRows } = await supabase
        .from('pegawai')
        .select('nip, nama, jabatan, unit_kerja');
      const empMap = new Map((empRows || []).map(e => [String(e.nip).replace(/\s+/g, ''), e]));

      // 2. Ambil daftar program untuk hitung total JP riil
      const { data: progRows } = await supabase
        .from('idp_programs')
        .select('nip, jp');
      const jpMap = {};
      (progRows || []).forEach(p => {
        const k = String(p.nip || '').replace(/\s+/g, '');
        jpMap[k] = (jpMap[k] || 0) + (parseInt(p.jp) || 0);
      });

      // 3. Ambil pengajuan IDP
      const { data: subData } = await supabase
        .from('idp_submissions')
        .select('*')
        .order('updated_at', { ascending: false });

      if (subData && subData.length > 0) {
        setSubmissions(subData.map((d, idx) => {
          const kNip = String(d.nip || '').replace(/\s+/g, '');
          const emp = empMap.get(kNip);
          return {
            id: idx + 1,
            nip: kNip,
            nama: emp?.nama || `Pegawai ASN ${kNip.slice(-4)}`,
            jabatan: emp?.jabatan || 'Aparatur Perencana Bappeda',
            unit: emp?.unit_kerja || 'Bappeda Prov. Lampung',
            jp: jpMap[kNip] || 20,
            status: d.status || 'Diajukan ke Atasan',
            tahun: d.tahun || '2026'
          };
        }));
      }

      // 4. Ambil daftar Bukti Rencana Aksi dari tabel action_plans
      const { data: apRows, error: apErr } = await supabase
        .from('action_plans')
        .select('*')
        .order('updated_at', { ascending: false });

      if (!apErr && Array.isArray(apRows)) {
        setActionPlans(apRows);
      }
    } catch (e) {
      console.warn('Fetch verification data error:', e.message);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchAllData();

    const unsubscribe = realtimeService.subscribe((event) => {
      if (
        event.type === 'IDP_SUBMITTED' ||
        event.type === 'IDP_SUBMISSION_CHANGED' ||
        event.type === 'ACTION_PLAN_CHANGED' ||
        event.type === 'ACTION_PLAN_EVIDENCE_UPLOADED'
      ) {
        if (event.type === 'IDP_SUBMITTED') {
          Alert.alert('📝 Pengajuan IDP Masuk', `${event.payload?.pegawai} baru saja mengajukan IDP.`);
        } else if (event.type === 'ACTION_PLAN_EVIDENCE_UPLOADED') {
          Alert.alert('📤 Bukti Hasil Kerja Masuk', `${event.payload?.pegawai} mengunggah bukti fisik "${event.payload?.rencanaAksi}".`);
        }
        fetchAllData();
      }
    });

    return () => unsubscribe();
  }, [fetchAllData]);

  const handleApproveIdp = async (sub) => {
    try {
      await supabase
        .from('idp_submissions')
        .upsert({
          nip: sub.nip,
          tahun: String(sub.tahun || '2026'),
          status: 'Final',
          verified_at: new Date().toISOString(),
          verified_by: user?.name || 'Kasubbag Umum & Kepegawaian',
          updated_at: new Date().toISOString()
        });

      await supabase.from('notifikasi').insert([{
        penerima: sub.nip,
        pengirim: user?.name || 'Admin SDM',
        judul: '✅ Pengajuan IDP Disahkan (Mobile)',
        pesan: `Rencana IDP Anda tahun ${sub.tahun || 2026} resmi disahkan oleh ${user?.name || 'Admin SDM'}.`,
        tipe: 'success',
        dibaca: false,
        created_at: new Date().toISOString()
      }]);

      await realtimeService.broadcast('IDP_VERIFIED', {
        nip: sub.nip,
        status: 'Final',
        notes: 'Disahkan resmi oleh Pengelola SDM / Pimpinan via aplikasi mobile.'
      }, user);

      setSubmissions(prev => prev.map(s => s.nip === sub.nip ? { ...s, status: 'Final' } : s));
      Alert.alert('✅ Berhasil Disahkan', `Rencana IDP ${sub.nama} telah disahkan dan langsung tersinkronisasi ke portal web & pegawai.`);
    } catch (e) {
      Alert.alert('Gagal', e.message);
    }
  };

  const handleRequestRevisionIdp = async (sub) => {
    try {
      await supabase
        .from('idp_submissions')
        .upsert({
          nip: sub.nip,
          tahun: String(sub.tahun || '2026'),
          status: 'Perlu Revisi',
          verification_note: 'Mohon sesuaikan proporsi JP dan target kompetensi.',
          updated_at: new Date().toISOString()
        });

      await realtimeService.broadcast('IDP_VERIFIED', {
        nip: sub.nip,
        status: 'Perlu Revisi',
        notes: 'Mohon sesuaikan proporsi JP dengan target Renstra Bappeda.'
      }, user);

      setSubmissions(prev => prev.map(s => s.nip === sub.nip ? { ...s, status: 'Perlu Revisi' } : s));
      Alert.alert('⚠️ Catatan Dikirim', `Permintaan revisi untuk ${sub.nama} telah dikirim ke perangkat pegawai.`);
    } catch (e) {
      Alert.alert('Gagal', e.message);
    }
  };

  const openEvidenceValidationModal = (ap) => {
    setSelectedEvidencePlan(ap);
    setRatingL4(ap.nilai_dampak || 5);
    setSupervisorNote(ap.evaluasi_atasan || '');
    setValModalVisible(true);
  };

  const submitEvidenceValidation = async (newStatus) => {
    if (!selectedEvidencePlan) return;
    try {
      const now = new Date();
      const dateStr = now.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
      const evalText = supervisorNote.trim() || (newStatus === 'Disahkan Atasan'
        ? 'Disahkan. Bukti hasil kerja nyata terbukti berdampak positif bagi kinerja unit kerja.'
        : 'Perlu penyempurnaan bukti fisik hasil kerja.');

      await supabase
        .from('action_plans')
        .update({
          status_pengesahan: newStatus,
          nilai_dampak: ratingL4,
          evaluasi_atasan: evalText,
          nama_verifikator: user?.name || 'Atasan Langsung',
          jabatan_verifikator: user?.jabatan || 'Pimpinan / Admin SDM',
          tanggal_pengesahan: dateStr,
          updated_at: now.toISOString()
        })
        .eq('id', Number(selectedEvidencePlan.id));

      if (selectedEvidencePlan.nip) {
        await supabase.from('notifikasi').insert([{
          penerima: String(selectedEvidencePlan.nip).replace(/\s+/g, ''),
          pengirim: user?.name || 'Atasan Langsung',
          judul: newStatus === 'Disahkan Atasan' ? '✅ Hasil Kerja Disahkan Atasan' : '⚠️ Bukti Rencana Aksi Perlu Revisi',
          pesan: `"${selectedEvidencePlan.rencana_aksi}" dievaluasi (L4: ${ratingL4}/5): ${evalText}`,
          tipe: newStatus === 'Disahkan Atasan' ? 'success' : 'warning',
          dibaca: false,
          created_at: now.toISOString()
        }]);
      }

      await realtimeService.broadcast('ACTION_PLAN_VALIDATED', {
        planId: selectedEvidencePlan.id,
        statusPengesahan: newStatus,
        nilaiDampak: ratingL4
      }, user);

      setActionPlans(prev => prev.map(p => p.id === selectedEvidencePlan.id
        ? { ...p, status_pengesahan: newStatus, nilai_dampak: ratingL4, evaluasi_atasan: evalText }
        : p));
      setValModalVisible(false);
      Alert.alert('✅ Pengesahan Tersimpan', `Rencana aksi ${selectedEvidencePlan.pegawai || 'ASN'} berstatus: ${newStatus} (L4: ${ratingL4}/5).`);
    } catch (e) {
      Alert.alert('Gagal Menyimpan', e.message);
    }
  };

  const pendingEvidenceCount = actionPlans.filter(ap =>
    ap.status_pengesahan === 'Menunggu Pengesahan Atasan' || (ap.bukti_tindak_lanjut && ap.status_pengesahan !== 'Disahkan Atasan')
  ).length;

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={fetchAllData} />}
      >
        <View style={styles.header}>
          <Text style={styles.title}>Pusat Verifikasi &amp; Pengesahan</Text>
          <Text style={styles.subtitle}>
            Validasi usulan IDP pegawai dan pengesahan bukti fisik rencana aksi secara real-time.
          </Text>
        </View>

        {/* Tab Switcher */}
        <View style={styles.tabRow}>
          <TouchableOpacity
            style={[styles.tabBtn, activeTab === 'idp' && styles.tabBtnActive]}
            onPress={() => setActiveTab('idp')}
          >
            <Text style={[styles.tabBtnText, activeTab === 'idp' && styles.tabBtnTextActive]}>
              📋 Usulan IDP ({submissions.length})
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tabBtn, activeTab === 'evidence' && styles.tabBtnActive]}
            onPress={() => setActiveTab('evidence')}
          >
            <Text style={[styles.tabBtnText, activeTab === 'evidence' && styles.tabBtnTextActive]}>
              🏆 Bukti Aksi L4 ({actionPlans.length}{pendingEvidenceCount > 0 ? ` • ${pendingEvidenceCount} Baru` : ''})
            </Text>
          </TouchableOpacity>
        </View>

        {activeTab === 'idp' ? (
          submissions.map((item) => {
            const isApproved = item.status === 'Disetujui' || item.status === 'Final';
            const isRevision = item.status === 'Perlu Revisi';

            return (
              <View key={item.nip} style={styles.subCard}>
                <View style={styles.subCardTop}>
                  <View style={{ flex: 1, paddingRight: 8 }}>
                    <Text style={styles.subNama}>{item.nama}</Text>
                    <Text style={styles.subJabatan}>{item.jabatan}</Text>
                    <Text style={styles.subNip}>NIP. {item.nip}</Text>
                  </View>
                  <View style={[
                    styles.statusBadge,
                    isApproved ? styles.badgeGreen : isRevision ? styles.badgeYellow : styles.badgeBlue
                  ]}>
                    <Text style={[
                      styles.statusText,
                      isApproved ? styles.textGreen : isRevision ? styles.textYellow : styles.textBlue
                    ]}>
                      {item.status}
                    </Text>
                  </View>
                </View>

                <View style={styles.infoRow}>
                  <Text style={styles.infoText}>🏛️ {item.unit}</Text>
                  <Text style={styles.jpBadge}>{item.jp} JP</Text>
                </View>

                <View style={styles.actionRow}>
                  <TouchableOpacity
                    style={[styles.btnAction, styles.btnApprove]}
                    onPress={() => handleApproveIdp(item)}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.btnApproveText}>✓ Sahkan / Final</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.btnAction, styles.btnRevise]}
                    onPress={() => handleRequestRevisionIdp(item)}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.btnReviseText}>Catatan Revisi</Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          })
        ) : actionPlans.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={{ fontSize: 13, fontWeight: '700', color: '#334155', marginBottom: 4 }}>
              Belum Ada Bukti Rencana Aksi di Server Cloud
            </Text>
            <Text style={{ fontSize: 11.5, color: '#64748b', textAlign: 'center', lineHeight: 17 }}>
              Tarik ke bawah untuk menyegarkan data setelah pegawai mengunggah bukti fisik dari Web atau Aplikasi Mobile.
            </Text>
          </View>
        ) : (
          actionPlans.map((ap) => {
            const isApproved = ap.status_pengesahan === 'Disahkan Atasan';
            const isRevision = ap.status_pengesahan === 'Perlu Perbaikan';

            return (
              <View key={ap.id} style={styles.subCard}>
                <View style={styles.subCardTop}>
                  <View style={{ flex: 1, paddingRight: 8 }}>
                    <Text style={styles.subNama}>{ap.pegawai || 'Pegawai ASN'}</Text>
                    <Text style={styles.subNip}>NIP. {ap.nip} • {ap.unit_kerja || 'Bappeda'}</Text>
                  </View>
                  <View style={[
                    styles.statusBadge,
                    isApproved ? styles.badgeGreen : isRevision ? styles.badgeYellow : styles.badgeBlue
                  ]}>
                    <Text style={[
                      styles.statusText,
                      isApproved ? styles.textGreen : isRevision ? styles.textYellow : styles.textBlue
                    ]}>
                      {ap.status_pengesahan || 'Menunggu'}
                    </Text>
                  </View>
                </View>

                <Text style={{ fontSize: 12, fontWeight: '700', color: '#0f172a', marginBottom: 4 }}>
                  {ap.rencana_aksi}
                </Text>
                <Text style={{ fontSize: 11, color: '#0284c7', fontWeight: '600', marginBottom: 6 }}>
                  Output: {ap.output_konkret}
                </Text>

                {Boolean(ap.bukti_tindak_lanjut) && (
                  <View style={{ backgroundColor: '#f8fafc', borderRadius: 8, padding: 8, marginBottom: 10, borderWidth: 1, borderColor: '#e2e8f0' }}>
                    <Text style={{ fontSize: 10.5, color: '#334155', fontWeight: '600' }}>
                      📎 Bukti: {ap.nama_file_bukti || ap.bukti_tindak_lanjut}
                    </Text>
                    {Boolean(ap.bukti_url && ap.bukti_url.startsWith('http')) && (
                      <TouchableOpacity onPress={() => Linking.openURL(ap.bukti_url)} style={{ marginTop: 4 }}>
                        <Text style={{ fontSize: 10.5, color: '#0284c7', fontWeight: '700' }}>🔗 Buka Berkas / Link Cloud ➔</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                )}

                <TouchableOpacity
                  style={[styles.btnAction, { backgroundColor: '#1e3a8a' }]}
                  onPress={() => openEvidenceValidationModal(ap)}
                >
                  <Text style={styles.btnApproveText}>⚖️ Review &amp; Sahkan (Kirkpatrick L4)</Text>
                </TouchableOpacity>
              </View>
            );
          })
        )}
      </ScrollView>

      {/* Modal Pengesahan Bukti Rencana Aksi (Kirkpatrick Level 4) */}
      <Modal visible={valModalVisible} transparent animationType="slide" onRequestClose={() => setValModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.title}>⚖️ Pengesahan Hasil Kerja (L4)</Text>
            <Text style={{ fontSize: 11.5, color: '#64748b', marginTop: 4, marginBottom: 12 }}>
              {selectedEvidencePlan?.pegawai} — {selectedEvidencePlan?.rencana_aksi}
            </Text>

            <Text style={{ fontSize: 11, fontWeight: '700', color: '#0f172a', marginBottom: 6 }}>
              Penilaian Dampak Nyata (Kirkpatrick Level 4):
            </Text>
            <View style={{ flexDirection: 'row', gap: 6, marginBottom: 12 }}>
              {[1, 2, 3, 4, 5].map(score => (
                <TouchableOpacity
                  key={score}
                  style={[styles.scoreBtn, ratingL4 === score && styles.scoreBtnActive]}
                  onPress={() => setRatingL4(score)}
                >
                  <Text style={[styles.scoreBtnText, ratingL4 === score && styles.scoreBtnTextActive]}>{score} ★</Text>
                </TouchableOpacity>
              ))}
            </View>

            <TextInput
              style={styles.modalInput}
              placeholder="Catatan evaluasi atasan / arahan perbaikan..."
              placeholderTextColor="#94a3b8"
              multiline
              value={supervisorNote}
              onChangeText={setSupervisorNote}
            />

            <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
              <TouchableOpacity
                style={[styles.btnAction, { backgroundColor: '#dc2626' }]}
                onPress={() => submitEvidenceValidation('Perlu Perbaikan')}
              >
                <Text style={styles.btnApproveText}>⚠️ Revisi</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.btnAction, { backgroundColor: '#16a34a' }]}
                onPress={() => submitEvidenceValidation('Disahkan Atasan')}
              >
                <Text style={styles.btnApproveText}>✓ Sahkan</Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity style={[styles.btnAction, styles.btnRevise, { marginTop: 8 }]} onPress={() => setValModalVisible(false)}>
              <Text style={styles.btnReviseText}>Tutup</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  content: { padding: 16, paddingBottom: 36 },
  header: { marginBottom: 12 },
  title: { fontSize: 16, fontWeight: '800', color: '#0b2545' },
  subtitle: { fontSize: 11, color: '#64748b', marginTop: 2, lineHeight: 16 },
  tabRow: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  tabBtn: {
    flex: 1,
    paddingVertical: 9,
    paddingHorizontal: 8,
    borderRadius: 10,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    alignItems: 'center'
  },
  tabBtnActive: { backgroundColor: '#1e3a8a', borderColor: '#1e3a8a' },
  tabBtnText: { fontSize: 11, fontWeight: '700', color: '#475569' },
  tabBtnTextActive: { color: '#ffffff' },
  subCard: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    elevation: 2
  },
  subCardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 },
  subNama: { fontSize: 13, fontWeight: '750', color: '#0f172a' },
  subJabatan: { fontSize: 11, color: '#334155', marginTop: 1 },
  subNip: { fontSize: 10, color: '#64748b', marginTop: 1 },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  badgeGreen: { backgroundColor: '#dcfce7' },
  badgeYellow: { backgroundColor: '#fef3c7' },
  badgeBlue: { backgroundColor: '#e0f2fe' },
  statusText: { fontSize: 10, fontWeight: '750' },
  textGreen: { color: '#15803d' },
  textYellow: { color: '#b45309' },
  textBlue: { color: '#0369a1' },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#f1f5f9',
    marginBottom: 10
  },
  infoText: { fontSize: 11, color: '#475569', flex: 1 },
  jpBadge: { fontSize: 11, fontWeight: '700', color: '#1e3a8a' },
  actionRow: { flexDirection: 'row', gap: 8 },
  btnAction: { flex: 1, paddingVertical: 9, borderRadius: 8, alignItems: 'center' },
  btnApprove: { backgroundColor: '#16a34a' },
  btnApproveText: { color: '#ffffff', fontSize: 11.5, fontWeight: '700' },
  btnRevise: { backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#cbd5e1' },
  btnReviseText: { color: '#475569', fontSize: 11.5, fontWeight: '600' },
  emptyBox: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0'
  },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.65)', justifyContent: 'center', padding: 16 },
  modalCard: { backgroundColor: '#ffffff', borderRadius: 16, padding: 18, borderWidth: 1, borderColor: '#e2e8f0' },
  modalInput: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 9,
    paddingHorizontal: 12,
    paddingVertical: 9,
    height: 76,
    textAlignVertical: 'top',
    fontSize: 12.5,
    color: '#0f172a',
    backgroundColor: '#f8fafc',
    marginBottom: 10
  },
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
