import type { Timestamp } from 'firebase/firestore';

export type UserRole = 'admin' | 'depot_manager' | 'viewer' | 'pending' | 'rejected';

export type AssetCategory =
  | 'AUC'
  | 'LVA'
  | 'LVA Eoy'
  | 'Kendaraan Leasing'
  | 'Kendaraan Non Leasing > 2R'
  | 'Kendaraan Non Leasing R2'
  | 'Peralatan IT'
  | 'Peralatan Kantor'
  | 'Prasarana dan Instalasi'
  | 'Tanah';

export type AssetCondition =
  | 'Baik-Digunakan'
  | 'Baik - Jarang digunakan'
  | 'Rusak-Perbaiki'
  | 'Tidak Layak';

export type AssetAction = 'None' | 'Perbaiki' | 'Jual' | 'Scraping' | 'Mutasi';

export type AssetStatus = 'Aktif' | 'Dalam Transfer' | 'Perbaikan' | 'Nonaktif';

export type TransferRequestType = 'Permintaan Stok' | 'Transfer Langsung';

export type TransferStatus =
  | 'Menunggu Persetujuan'
  | 'Disetujui'
  | 'Dalam Pengiriman'
  | 'Diterima'
  | 'Ditolak';

export type ServiceType =
  | 'Servis Rutin'
  | 'Perbaikan'
  | 'Cuci AC'
  | 'Pajak & STNK'
  | 'Inspeksi';

export type MaintenanceStatus = 'Terjadwal' | 'Proses' | 'Selesai';

export interface UserProfile {
  id: string;
  displayName: string;
  role: UserRole;
  assignedDepotId: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
  email?: string;
}

export interface Depot {
  id: string;
  code: string;
  name: string;
  region: string;
  city: string;
  managerName: string;
  address: string;
  capacityTarget: number;
  isActive: boolean;
  ownerId: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface Asset {
  id: string;
  assetCode: string;
  name: string;
  category: AssetCategory;
  brandModel: string;
  serialOrPlate: string;
  depotId: string;
  roomOrZone: string;
  quantity: number;
  unit: string;
  condition: AssetCondition;
  status: AssetStatus;
  purchaseDate: string;
  purchaseValue: number;
  nextServiceDate: string;
  notes: string;
  ownerId: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface ArchivedAsset {
  id: string;
  originalAssetId: string;
  assetCode: string;
  name: string;
  category: AssetCategory;
  brandModel: string;
  serialOrPlate: string;
  depotId: string;
  roomOrZone: string;
  quantity: number;
  unit: string;
  condition: AssetCondition;
  status: AssetStatus;
  purchaseDate: string;
  purchaseValue: number;
  nextServiceDate: string;
  notes: string;
  ownerId: string;
  deletedBy: string;
  deletedByName: string;
  deletedAt?: Timestamp | null;
  expiresAt?: Timestamp | null;
}

export interface Transfer {
  id: string;
  transferCode: string;
  requestType: TransferRequestType;
  assetId: string;
  assetCode: string;
  assetName: string;
  assetCategory: AssetCategory;
  quantity: number;
  unit: string;
  fromDepotId: string;
  toDepotId: string;
  reason: string;
  status: TransferStatus;
  requesterId: string;
  requesterName: string;
  approverNote: string;
  shippingRef: string;
  receivedNote: string;
  isOpen: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface MaintenanceLog {
  id: string;
  assetId: string;
  assetCode: string;
  assetName: string;
  depotId: string;
  serviceType: ServiceType;
  scheduledDate: string;
  vendor: string;
  estimatedCost: number;
  status: MaintenanceStatus;
  notes: string;
  ownerId: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export const ASSET_CATEGORIES: AssetCategory[] = [
  'AUC',
  'LVA',
  'LVA Eoy',
  'Kendaraan Leasing',
  'Kendaraan Non Leasing > 2R',
  'Kendaraan Non Leasing R2',
  'Peralatan IT',
  'Peralatan Kantor',
  'Prasarana dan Instalasi',
  'Tanah',
];

export const ASSET_CONDITIONS: AssetCondition[] = [
  'Baik-Digunakan',
  'Baik - Jarang digunakan',
  'Rusak-Perbaiki',
  'Tidak Layak',
];

export const ASSET_ACTIONS: AssetAction[] = [
  'None',
  'Perbaiki',
  'Jual',
  'Scraping',
  'Mutasi',
];

export const ASSET_STATUSES: AssetStatus[] = [
  'Aktif',
  'Dalam Transfer',
  'Perbaikan',
  'Nonaktif',
];

export const TRANSFER_STATUSES: TransferStatus[] = [
  'Menunggu Persetujuan',
  'Disetujui',
  'Dalam Pengiriman',
  'Diterima',
  'Ditolak',
];

export const SERVICE_TYPES: ServiceType[] = [
  'Cuci AC',
  'Servis Rutin',
  'Perbaikan',
  'Pajak & STNK',
  'Inspeksi',
];

export const MAINTENANCE_STATUSES: MaintenanceStatus[] = [
  'Terjadwal',
  'Proses',
  'Selesai',
];

export const HERO_DEPOT_IMAGE = '/src/assets/images/login_depot_hero_1798601209914.jpg';

export const CATEGORY_IMAGES: Partial<Record<string, string>> = {
  'Peralatan IT': '/src/assets/images/asset_cat_electronics_1798601208565.jpg',
  'Peralatan Kantor': '/src/assets/images/asset_cat_ac_1798601207918.jpg',
  'Kendaraan Leasing': '/src/assets/images/asset_cat_vehicle_1798601209932.jpg',
  'Kendaraan Non Leasing > 2R': '/src/assets/images/asset_cat_vehicle_1798601209932.jpg',
  'Kendaraan Non Leasing R2': '/src/assets/images/asset_cat_vehicle_1798601209932.jpg',
  'Prasarana dan Instalasi': '/src/assets/images/asset_cat_equipment_1798601209199.jpg',
  AC: '/src/assets/images/asset_cat_ac_1798601207918.jpg',
  Kendaraan: '/src/assets/images/asset_cat_vehicle_1798601209932.jpg',
  Elektronik: '/src/assets/images/asset_cat_electronics_1798601208565.jpg',
  'Alat Gudang': '/src/assets/images/asset_cat_equipment_1798601209199.jpg',
};

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Admin Pusat',
  depot_manager: 'Manajer Depo',
  viewer: 'Peninjau',
  pending: 'Menunggu ACC',
  rejected: 'Ditolak',
};

export const VALIDATION_LIMITS = {
  codeRegex: /^[A-Z0-9-]+$/,
  idRegex: /^[a-zA-Z0-9_-]+$/,
  dateRegex: /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/,
  depotCodeMax: 20,
  depotNameMax: 100,
  assetCodeMax: 32,
  assetNameMax: 120,
  brandModelMax: 100,
  serialMax: 60,
  roomMax: 80,
  unitMax: 20,
  notesMax: 500,
  reasonMax: 300,
  shippingRefMax: 100,
  vendorMax: 100,
  logNotesMax: 400,
  maxQuantity: 100000,
  maxPurchaseValue: 100000000000,
};
