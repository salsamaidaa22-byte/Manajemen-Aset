import type { AssetCategory, AssetCondition, AssetStatus, ServiceType, TransferRequestType, TransferStatus, MaintenanceStatus } from '../types';

export interface SeedDepot {
  id: string;
  code: string;
  name: string;
  region: string;
  city: string;
  managerName: string;
  address: string;
  capacityTarget: number;
}

export interface SeedAsset {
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
}

export interface SeedTransfer {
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
  approverNote: string;
  shippingRef: string;
  receivedNote: string;
  isOpen: boolean;
}

export interface SeedMaintenance {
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
}

export const SEED_DEPOTS: SeedDepot[] = [
  {
    id: 'depo-grs',
    code: 'DPO-GRS',
    name: 'DEPO GRESIK',
    region: 'REGION JATIM 1',
    city: 'Gresik',
    managerName: 'Belum ditentukan',
    address: 'Plant 7421 · Gresik, Jawa Timur',
    capacityTarget: 109,
  },
  {
    id: 'depo-kdr',
    code: 'DPO-KDR',
    name: 'DEPO KEDIRI',
    region: 'REGION JATIM 1',
    city: 'Kediri',
    managerName: 'Belum ditentukan',
    address: 'Plant 7286 · Kediri, Jawa Timur',
    capacityTarget: 133,
  },
  {
    id: 'depo-mdi',
    code: 'DPO-MDI',
    name: 'DEPO MADIUN',
    region: 'REGION JATIM 1',
    city: 'Madiun',
    managerName: 'Belum ditentukan',
    address: 'Plant 7288 · Madiun, Jawa Timur',
    capacityTarget: 86,
  },
  {
    id: 'depo-mdr',
    code: 'DPO-MDR',
    name: 'DEPO MADURA',
    region: 'REGION JATIM 1',
    city: 'Madura',
    managerName: 'Belum ditentukan',
    address: 'Plant 7289 · Madura, Jawa Timur',
    capacityTarget: 96,
  },
  {
    id: 'depo-mjk',
    code: 'DPO-MJK',
    name: 'DEPO MOJOKERTO',
    region: 'REGION JATIM 1',
    city: 'Mojokerto',
    managerName: 'Belum ditentukan',
    address: 'Plant 7290 · Mojokerto, Jawa Timur',
    capacityTarget: 121,
  },
  {
    id: 'depo-rj1',
    code: 'REG-JTM1',
    name: 'REGION JATIM 1',
    region: 'REGION JATIM 1',
    city: 'Surabaya (Regional)',
    managerName: 'Belum ditentukan',
    address: 'Plant 7113 · Region Jatim 1, Jawa Timur',
    capacityTarget: 335,
  },
  {
    id: 'depo-sda',
    code: 'DPO-SDA',
    name: 'DEPO SIDOARJO',
    region: 'REGION JATIM 1',
    city: 'Sidoarjo',
    managerName: 'Belum ditentukan',
    address: 'Plant 7292 · Sidoarjo, Jawa Timur',
    capacityTarget: 151,
  },
  {
    id: 'depo-sby',
    code: 'DPO-SBY',
    name: 'DEPO SURABAYA',
    region: 'REGION JATIM 1',
    city: 'Surabaya',
    managerName: 'Belum ditentukan',
    address: 'Plant 7579 · Surabaya, Jawa Timur',
    capacityTarget: 143,
  },
  {
    id: 'depo-tbn',
    code: 'DPO-TBN',
    name: 'DEPO TUBAN',
    region: 'REGION JATIM 1',
    city: 'Tuban',
    managerName: 'Belum ditentukan',
    address: 'Plant 7293 · Tuban, Jawa Timur',
    capacityTarget: 88,
  },
];

export const SEED_ASSETS: SeedAsset[] = [];

export const SEED_TRANSFERS: SeedTransfer[] = [];

export const SEED_MAINTENANCE: SeedMaintenance[] = [];
