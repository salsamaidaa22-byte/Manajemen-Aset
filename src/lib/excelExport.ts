import * as XLSX from 'xlsx';
import type { Asset, Depot, MaintenanceLog, Transfer } from '../types';
import { extractPicFromNotes } from './format';
import {
  calculateBookValue,
  type ActivityLog,
  type AssetMetaExtra,
  type DamageReport,
  type DisposalRequest,
  type LoanRecord,
  type LossReport,
  type OpnameSession,
} from '../types/extended';

export interface FullExportBundle {
  depots: Depot[];
  assets: Asset[];
  transfers: Transfer[];
  maintenanceLogs: MaintenanceLog[];
  assetMeta: Record<string, AssetMetaExtra>;
  loans: LoanRecord[];
  opnames: OpnameSession[];
  damages: DamageReport[];
  losses: LossReport[];
  disposals: DisposalRequest[];
  activities: ActivityLog[];
  defaultUsefulLifeYears: number;
}

function depotCity(depots: Depot[], id: string): string {
  return depots.find((d) => d.id === id)?.name || id;
}

export function exportFullExcelWorkbook(bundle: FullExportBundle): void {
  const wb = XLSX.utils.book_new();
  const stamp = new Date().toISOString().slice(0, 10);

  const assetRows = bundle.assets.map((a) => {
    const meta = bundle.assetMeta[a.id];
    const dep = calculateBookValue(
      a.purchaseValue,
      a.purchaseDate,
      meta?.usefulLifeYears ?? bundle.defaultUsefulLifeYears,
      meta?.salvageValue ?? 0,
    );
    return {
      'Kode Aset': a.assetCode,
      'Nama Aset': a.name,
      Kategori: a.category,
      'Merek / Model': a.brandModel,
      'No. Seri / Plat': a.serialOrPlate,
      Depo: depotCity(bundle.depots, a.depotId),
      'Ruangan / Zona': a.roomOrZone,
      Jumlah: a.quantity,
      Satuan: a.unit,
      Kondisi: a.condition,
      Status: a.status,
      Tindakan: meta?.action || 'None',
      'Penanggung Jawab': meta?.picName || extractPicFromNotes(a.notes) || '—',
      'Tanggal Perolehan': a.purchaseDate,
      'Harga Perolehan (Rp)': a.purchaseValue,
      'Umur Ekonomis (Thn)': dep.usefulLifeYears,
      'Akumulasi Penyusutan (Rp)': dep.accumulatedDepreciation,
      'Nilai Buku (Rp)': dep.bookValue,
      'Garansi Sampai': meta?.warrantyUntil || '—',
      'Jadwal Servis': a.nextServiceDate || '—',
      Catatan: a.notes,
    };
  });

  const summaryRows = [
    { Metrik: 'Tanggal Ekspor', Nilai: stamp },
    { Metrik: 'Total Lokasi Depo', Nilai: bundle.depots.length },
    { Metrik: 'Total Entri Aset', Nilai: bundle.assets.length },
    { Metrik: 'Total Unit Fisik', Nilai: bundle.assets.reduce((s, a) => s + a.quantity, 0) },
    {
      Metrik: 'Total Harga Perolehan (Rp)',
      Nilai: bundle.assets.reduce((s, a) => s + a.purchaseValue, 0),
    },
    {
      Metrik: 'Total Nilai Buku (Rp)',
      Nilai: assetRows.reduce((s, r) => s + Number(r['Nilai Buku (Rp)']), 0),
    },
    { Metrik: 'Total Mutasi / Transfer', Nilai: bundle.transfers.length },
    { Metrik: 'Sedang Dipinjam', Nilai: bundle.loans.filter((l) => l.status === 'Dipinjam').length },
    { Metrik: 'Laporan Kerusakan Aktif', Nilai: bundle.damages.filter((d) => d.status !== 'Sudah diperbaiki').length },
    { Metrik: 'Laporan Kehilangan Aktif', Nilai: bundle.losses.filter((l) => l.status !== 'Ditemukan kembali' && l.status !== 'Dihapuskan').length },
    { Metrik: 'Usulan Penghapusan Menunggu', Nilai: bundle.disposals.filter((d) => d.status === 'Menunggu persetujuan').length },
  ];

  const depRows = assetRows.map((r) => ({
    'Kode Aset': r['Kode Aset'],
    'Nama Aset': r['Nama Aset'],
    Kategori: r.Kategori,
    Depo: r.Depo,
    'Tanggal Perolehan': r['Tanggal Perolehan'],
    'Harga Perolehan (Rp)': r['Harga Perolehan (Rp)'],
    'Umur Ekonomis (Thn)': r['Umur Ekonomis (Thn)'],
    'Akumulasi Penyusutan (Rp)': r['Akumulasi Penyusutan (Rp)'],
    'Nilai Buku (Rp)': r['Nilai Buku (Rp)'],
  }));

  const depotRows = bundle.depots.map((d) => ({
    Kode: d.code,
    'Nama Depo': d.name,
    Kota: d.city,
    Wilayah: d.region,
    'Penanggung Jawab': d.managerName,
    Alamat: d.address,
    'Target Kapasitas': d.capacityTarget,
    Status: d.isActive ? 'Aktif' : 'Nonaktif',
  }));

  const transferRows = bundle.transfers.map((t) => ({
    Kode: t.transferCode,
    Jenis: t.requestType,
    Aset: t.assetName,
    'Kode Aset': t.assetCode,
    Jumlah: `${t.quantity} ${t.unit}`,
    'Depo Asal': depotCity(bundle.depots, t.fromDepotId),
    'Depo Tujuan': depotCity(bundle.depots, t.toDepotId),
    Alasan: t.reason,
    Status: t.status,
    'Surat Jalan': t.shippingRef || '—',
    'Catatan Penerimaan': t.receivedNote || '—',
  }));

  const loanRows = bundle.loans.map((l) => ({
    'Kode Aset': l.assetCode,
    'Nama Aset': l.assetName,
    Depo: depotCity(bundle.depots, l.depotId),
    Peminjam: l.borrowerName,
    Kontak: l.contact,
    'Tgl Pinjam': l.borrowDate,
    'Jatuh Tempo': l.dueDate,
    'Tgl Kembali': l.returnDate || '—',
    'Kondisi Kembali': l.returnCondition || '—',
    Status: l.status,
  }));

  const maintRows = bundle.maintenanceLogs.map((m) => ({
    'Kode Aset': m.assetCode,
    'Nama Aset': m.assetName,
    Depo: depotCity(bundle.depots, m.depotId),
    Jenis: m.serviceType,
    Jadwal: m.scheduledDate,
    Vendor: m.vendor,
    'Biaya (Rp)': m.estimatedCost,
    Status: m.status,
    Catatan: m.notes,
  }));

  const opnameRows = bundle.opnames.map((o) => ({
    Tanggal: o.sessionDate,
    Petugas: o.auditorName,
    Depo: o.depotFilter === 'all' ? 'Semua Depo' : depotCity(bundle.depots, o.depotFilter),
    Dicek: o.totalChecked,
    Ditemukan: o.foundCount,
    'Tidak Ada': o.missingCount,
    'Rincian Kondisi': o.items
      .filter((i) => i.result === 'Ada' && i.condition)
      .map((i) => `${i.assetCode}: ${i.condition}`)
      .join('; ') || '—',
    Catatan: o.notes,
  }));

  const damageRows = bundle.damages.map((d) => ({
    Tanggal: d.reportDate,
    'Kode Aset': d.assetCode,
    'Nama Aset': d.assetName,
    Depo: depotCity(bundle.depots, d.depotId),
    Tingkat: d.severity,
    Pelapor: d.reporter,
    Deskripsi: d.description,
    Status: d.status,
    'Tindak Lanjut': d.resolutionNotes,
  }));

  const lossRows = bundle.losses.map((l) => ({
    Tanggal: l.reportDate,
    'Kode Aset': l.assetCode,
    'Nama Aset': l.assetName,
    Depo: depotCity(bundle.depots, l.depotId),
    Sumber: l.source,
    'Lokasi Terakhir': l.lastLocation,
    Status: l.status,
    'Catatan Investigasi': l.investigationNotes,
  }));

  const disposalRows = bundle.disposals.map((d) => ({
    Tanggal: d.requestDate,
    'Kode Aset': d.assetCode,
    'Nama Aset': d.assetName,
    Depo: depotCity(bundle.depots, d.depotId),
    'Nilai Buku (Rp)': d.bookValueAtRequest,
    Alasan: d.reason,
    Status: d.status,
    'Catatan Keputusan': d.decisionNote,
  }));

  const append = (name: string, rows: Record<string, unknown>[]) => {
    const ws = XLSX.utils.json_to_sheet(rows.length ? rows : [{ Info: 'Belum ada data' }]);
    XLSX.utils.book_append_sheet(wb, ws, name);
  };

  append('Ringkasan', summaryRows);
  append('DEPO', depotRows);
  append('Daftar Aset', assetRows);
  append('Nilai & Penyusutan', depRows);
  append('Mutasi DEPO', transferRows);
  append('Peminjaman', loanRows);
  append('Perawatan', maintRows);
  append('Opname', opnameRows);
  append('Kerusakan', damageRows);
  append('Kehilangan', lossRows);
  append('Penghapusan', disposalRows);

  XLSX.writeFile(wb, `Laporan-DepoAset-DEPO-${stamp}.xlsx`);
}

export function exportSingleSheetExcel(
  sheetName: string,
  fileName: string,
  rows: Record<string, unknown>[],
): void {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows.length ? rows : [{ Info: 'Belum ada data' }]);
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  XLSX.writeFile(wb, `${fileName}-${new Date().toISOString().slice(0, 10)}.xlsx`);
}
