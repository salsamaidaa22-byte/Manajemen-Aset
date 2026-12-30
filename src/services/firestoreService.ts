import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import type {
  Asset,
  Depot,
  MaintenanceLog,
  Transfer,
  UserProfile,
  UserRole,
} from '../types';
import {
  SEED_ASSETS,
  SEED_DEPOTS,
  SEED_MAINTENANCE,
  SEED_TRANSFERS,
} from '../lib/seedData';
import { generateCode, sanitizeCode, sanitizeId } from '../lib/format';

export async function ensureUserProfile(
  uid: string,
  displayName: string,
  email: string | null,
  emailVerified: boolean,
): Promise<UserProfile> {
  const userRef = doc(db, 'users', uid);
  const isBootstrapped =
    emailVerified && email === BOOTSTRAPPED_ADMIN_EMAIL;

  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      const data = snap.data() as Omit<UserProfile, 'id'>;
      return { id: snap.id, ...data, email: email || undefined };
    }

    const newProfile = {
      displayName: (displayName || email?.split('@')[0] || 'Pengguna').slice(0, 100),
      role: (isBootstrapped ? 'admin' : 'viewer') as UserRole,
      assignedDepotId: 'depo-jkt',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    const batch = writeBatch(db);
    batch.set(userRef, newProfile);
    if (email) {
      batch.set(doc(db, 'users', uid, 'private', 'contact'), {
        email: email.slice(0, 160),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();

    return {
      id: uid,
      displayName: newProfile.displayName,
      role: newProfile.role,
      assignedDepotId: newProfile.assignedDepotId,
      email: email || undefined,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }
}

export async function checkIsSeeded(): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'meta', 'seed'));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function seedSampleNetwork(adminUid: string): Promise<void> {
  try {
    const seedRef = doc(db, 'meta', 'seed');
    const existingSeed = await getDoc(seedRef);
    if (existingSeed.exists()) {
      return;
    }

    // Batch 1: Depots (only create missing IDs so retries stay valid against createdAt rule)
    const existingDepotsSnap = await getDocs(collection(db, 'depots'));
    const existingDepotIds = new Set(existingDepotsSnap.docs.map((d) => d.id));
    const missingDepots = SEED_DEPOTS.filter((d) => !existingDepotIds.has(d.id));
    if (missingDepots.length > 0) {
      const depotBatch = writeBatch(db);
      for (const d of missingDepots) {
        depotBatch.set(doc(db, 'depots', d.id), {
          code: d.code,
          name: d.name,
          region: d.region,
          city: d.city,
          managerName: d.managerName,
          address: d.address,
          capacityTarget: d.capacityTarget,
          isActive: true,
          ownerId: adminUid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await depotBatch.commit();
    }

    // Batch 2: Assets
    const existingAssetsSnap = await getDocs(collection(db, 'assets'));
    const existingAssetIds = new Set(existingAssetsSnap.docs.map((d) => d.id));
    const missingAssets = SEED_ASSETS.filter((a) => !existingAssetIds.has(a.id));
    if (missingAssets.length > 0) {
      const assetBatch = writeBatch(db);
      for (const a of missingAssets) {
        assetBatch.set(doc(db, 'assets', a.id), {
          assetCode: a.assetCode,
          name: a.name,
          category: a.category,
          brandModel: a.brandModel,
          serialOrPlate: a.serialOrPlate,
          depotId: a.depotId,
          roomOrZone: a.roomOrZone,
          quantity: a.quantity,
          unit: a.unit,
          condition: a.condition,
          status: a.status,
          purchaseDate: a.purchaseDate,
          purchaseValue: a.purchaseValue,
          nextServiceDate: a.nextServiceDate,
          notes: a.notes,
          ownerId: adminUid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await assetBatch.commit();
    }

    // Batch 3: Transfers, Maintenance Logs, and seed sentinel
    const [existingTrfSnap, existingMntSnap] = await Promise.all([
      getDocs(collection(db, 'transfers')),
      getDocs(collection(db, 'maintenanceLogs')),
    ]);
    const existingTrfIds = new Set(existingTrfSnap.docs.map((d) => d.id));
    const existingMntIds = new Set(existingMntSnap.docs.map((d) => d.id));

    const opsBatch = writeBatch(db);
    for (const t of SEED_TRANSFERS) {
      if (existingTrfIds.has(t.id)) continue;
      opsBatch.set(doc(db, 'transfers', t.id), {
        transferCode: t.transferCode,
        requestType: t.requestType,
        assetId: t.assetId,
        assetCode: t.assetCode,
        assetName: t.assetName,
        assetCategory: t.assetCategory,
        quantity: t.quantity,
        unit: t.unit,
        fromDepotId: t.fromDepotId,
        toDepotId: t.toDepotId,
        reason: t.reason,
        status: t.status,
        requesterId: adminUid,
        requesterName: 'Admin Pusat',
        approverNote: t.approverNote,
        shippingRef: t.shippingRef,
        receivedNote: t.receivedNote,
        isOpen: t.isOpen,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const m of SEED_MAINTENANCE) {
      if (existingMntIds.has(m.id)) continue;
      opsBatch.set(doc(db, 'maintenanceLogs', m.id), {
        assetId: m.assetId,
        assetCode: m.assetCode,
        assetName: m.assetName,
        depotId: m.depotId,
        serviceType: m.serviceType,
        scheduledDate: m.scheduledDate,
        vendor: m.vendor,
        estimatedCost: m.estimatedCost,
        status: m.status,
        notes: m.notes,
        ownerId: adminUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    opsBatch.set(seedRef, {
      seededBy: adminUid,
      seededAt: serverTimestamp(),
    });

    await opsBatch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'meta/seed');
  }
}

// ---------- Depots ----------
export async function fetchDepots(isAdmin: boolean): Promise<Depot[]> {
  try {
    const q = isAdmin
      ? query(collection(db, 'depots'), limit(50))
      : query(collection(db, 'depots'), where('isActive', '==', true), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Depot, 'id'>) }))
      .sort((a, b) => a.code.localeCompare(b.code));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'depots');
  }
}

export async function saveDepot(
  depotId: string | null,
  input: {
    code: string;
    name: string;
    region: string;
    city: string;
    managerName: string;
    address: string;
    capacityTarget: number;
    isActive: boolean;
  },
  ownerId: string,
): Promise<string> {
  const id = depotId ? sanitizeId(depotId) : `depo-${Date.now().toString(36)}`;
  const path = `depots/${id}`;
  const cleanCode = sanitizeCode(input.code).slice(0, 20) || 'DPO-BARU';
  try {
    if (depotId) {
      await updateDoc(doc(db, 'depots', id), {
        code: cleanCode,
        name: input.name.trim().slice(0, 100),
        region: input.region.trim().slice(0, 80),
        city: input.city.trim().slice(0, 80),
        managerName: input.managerName.trim().slice(0, 100),
        address: input.address.trim().slice(0, 240),
        capacityTarget: Math.max(1, Math.min(100000, Math.round(Number(input.capacityTarget) || 1))),
        isActive: Boolean(input.isActive),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'depots', id), {
        code: cleanCode,
        name: input.name.trim().slice(0, 100),
        region: input.region.trim().slice(0, 80),
        city: input.city.trim().slice(0, 80),
        managerName: input.managerName.trim().slice(0, 100),
        address: input.address.trim().slice(0, 240),
        capacityTarget: Math.max(1, Math.min(100000, Math.round(Number(input.capacityTarget) || 1))),
        isActive: Boolean(input.isActive),
        ownerId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, depotId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

// ---------- Assets ----------
export async function fetchAssets(profile: UserProfile): Promise<Asset[]> {
  try {
    if (profile.role === 'admin') {
      const snap = await getDocs(query(collection(db, 'assets'), limit(250)));
      return snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<Asset, 'id'>) }))
        .sort((a, b) => a.assetCode.localeCompare(b.assetCode));
    }
    // Non-admin queries strictly align with Firestore security rules
    const activeSnap = await getDocs(
      query(collection(db, 'assets'), where('status', '==', 'Aktif'), limit(200)),
    );
    const map = new Map<string, Asset>();
    activeSnap.docs.forEach((d) => {
      map.set(d.id, { id: d.id, ...(d.data() as Omit<Asset, 'id'>) });
    });
    if (profile.role === 'depot_manager' && profile.assignedDepotId) {
      const ownSnap = await getDocs(
        query(collection(db, 'assets'), where('depotId', '==', profile.assignedDepotId), limit(150)),
      );
      ownSnap.docs.forEach((d) => {
        map.set(d.id, { id: d.id, ...(d.data() as Omit<Asset, 'id'>) });
      });
    }
    return Array.from(map.values()).sort((a, b) => a.assetCode.localeCompare(b.assetCode));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'assets');
  }
}

export async function createAsset(
  input: Omit<Asset, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
  ownerId: string,
): Promise<string> {
  const id = `ast-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const cleanCode = sanitizeCode(input.assetCode || generateCode('AST')) || generateCode('AST');
  try {
    await setDoc(doc(db, 'assets', id), {
      assetCode: cleanCode.slice(0, 32),
      name: input.name.trim().slice(0, 120),
      category: input.category,
      brandModel: input.brandModel.trim().slice(0, 100),
      serialOrPlate: input.serialOrPlate.trim().slice(0, 60),
      depotId: sanitizeId(input.depotId),
      roomOrZone: input.roomOrZone.trim().slice(0, 80),
      quantity: Math.max(1, Math.min(100000, Math.round(Number(input.quantity) || 1))),
      unit: (input.unit.trim() || 'Unit').slice(0, 20),
      condition: input.condition,
      status: input.status,
      purchaseDate: input.purchaseDate.slice(0, 10),
      purchaseValue: Math.max(0, Math.min(100000000000, Number(input.purchaseValue) || 0)),
      nextServiceDate: input.nextServiceDate.slice(0, 10),
      notes: input.notes.trim().slice(0, 500),
      ownerId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `assets/${id}`);
  }
}

export async function updateAsset(
  assetId: string,
  input: Omit<Asset, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
  isAdmin: boolean,
): Promise<void> {
  const id = sanitizeId(assetId);
  try {
    const basePayload = {
      name: input.name.trim().slice(0, 120),
      brandModel: input.brandModel.trim().slice(0, 100),
      serialOrPlate: input.serialOrPlate.trim().slice(0, 60),
      roomOrZone: input.roomOrZone.trim().slice(0, 80),
      quantity: Math.max(1, Math.min(100000, Math.round(Number(input.quantity) || 1))),
      unit: (input.unit.trim() || 'Unit').slice(0, 20),
      condition: input.condition,
      status: input.status,
      nextServiceDate: input.nextServiceDate.slice(0, 10),
      notes: input.notes.trim().slice(0, 500),
      updatedAt: serverTimestamp(),
    };
    const payload = isAdmin
      ? {
          ...basePayload,
          assetCode: sanitizeCode(input.assetCode).slice(0, 32),
          category: input.category,
          depotId: sanitizeId(input.depotId),
          purchaseDate: input.purchaseDate.slice(0, 10),
          purchaseValue: Math.max(0, Math.min(100000000000, Number(input.purchaseValue) || 0)),
        }
      : basePayload;
    await updateDoc(doc(db, 'assets', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `assets/${id}`);
  }
}

export async function removeAsset(assetId: string): Promise<void> {
  const id = sanitizeId(assetId);
  try {
    await deleteDoc(doc(db, 'assets', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `assets/${id}`);
  }
}

// ---------- Transfers ----------
export async function fetchTransfers(profile: UserProfile): Promise<Transfer[]> {
  try {
    if (profile.role === 'admin') {
      const snap = await getDocs(query(collection(db, 'transfers'), limit(200)));
      return snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<Transfer, 'id'>) }))
        .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
    }
    const map = new Map<string, Transfer>();
    const ownReq = await getDocs(
      query(collection(db, 'transfers'), where('requesterId', '==', profile.id), limit(100)),
    );
    ownReq.docs.forEach((d) => map.set(d.id, { id: d.id, ...(d.data() as Omit<Transfer, 'id'>) }));

    if (profile.role === 'depot_manager' && profile.assignedDepotId) {
      const [outSnap, inSnap] = await Promise.all([
        getDocs(query(collection(db, 'transfers'), where('fromDepotId', '==', profile.assignedDepotId), limit(100))),
        getDocs(query(collection(db, 'transfers'), where('toDepotId', '==', profile.assignedDepotId), limit(100))),
      ]);
      outSnap.docs.forEach((d) => map.set(d.id, { id: d.id, ...(d.data() as Omit<Transfer, 'id'>) }));
      inSnap.docs.forEach((d) => map.set(d.id, { id: d.id, ...(d.data() as Omit<Transfer, 'id'>) }));
    }

    return Array.from(map.values()).sort(
      (a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'transfers');
  }
}

export async function createTransferRequest(input: {
  requestType: Transfer['requestType'];
  asset: Asset;
  quantity: number;
  toDepotId: string;
  reason: string;
  requesterId: string;
  requesterName: string;
}): Promise<string> {
  const id = `trf-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const qty = Math.max(1, Math.min(input.asset.quantity, Math.round(Number(input.quantity) || 1)));
  try {
    await setDoc(doc(db, 'transfers', id), {
      transferCode: generateCode('TRF'),
      requestType: input.requestType,
      assetId: input.asset.id,
      assetCode: input.asset.assetCode,
      assetName: input.asset.name.slice(0, 120),
      assetCategory: input.asset.category,
      quantity: qty,
      unit: input.asset.unit,
      fromDepotId: input.asset.depotId,
      toDepotId: sanitizeId(input.toDepotId),
      reason: input.reason.trim().slice(0, 300),
      status: 'Menunggu Persetujuan',
      requesterId: input.requesterId,
      requesterName: (input.requesterName || 'Pengguna').slice(0, 100),
      approverNote: '',
      shippingRef: '',
      receivedNote: '',
      isOpen: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `transfers/${id}`);
  }
}

export async function approveOrRejectTransfer(
  transfer: Transfer,
  decision: 'Disetujui' | 'Ditolak',
  note: string,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'transfers', transfer.id), {
      status: decision,
      approverNote: note.trim().slice(0, 300),
      ...(decision === 'Ditolak' ? { isOpen: false } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `transfers/${transfer.id}`);
  }
}

export async function shipTransfer(
  transfer: Transfer,
  shippingRef: string,
  asset?: Asset,
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'transfers', transfer.id), {
      status: 'Dalam Pengiriman',
      shippingRef: shippingRef.trim().slice(0, 100),
      updatedAt: serverTimestamp(),
    });
    if (asset && asset.quantity === transfer.quantity) {
      batch.update(doc(db, 'assets', asset.id), {
        status: 'Dalam Transfer',
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `transfers/${transfer.id}`);
  }
}

/**
 * Atomic receipt of a transfer:
 * - Marks transfer as Diterima (terminal state)
 * - If full quantity moves, transfers the existing asset doc to destination depot
 * - If partial stock moves (Admin), decrements source quantity and creates a split record at destination depot
 */
export async function receiveTransferAtomic(
  transfer: Transfer,
  receivedNote: string,
  sourceAsset: Asset | undefined,
  actorUid: string,
  isAdmin: boolean,
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'transfers', transfer.id), {
      status: 'Diterima',
      receivedNote: receivedNote.trim().slice(0, 300),
      isOpen: false,
      updatedAt: serverTimestamp(),
    });

    if (sourceAsset) {
      if (transfer.quantity >= sourceAsset.quantity) {
        // Move entire asset to destination depot
        batch.update(doc(db, 'assets', sourceAsset.id), {
          depotId: transfer.toDepotId,
          status: 'Aktif',
          roomOrZone: 'Area Penerimaan Depo',
          updatedAt: serverTimestamp(),
        });
      } else if (isAdmin) {
        // Split partial stock cleanly into destination depot
        const remainingQty = sourceAsset.quantity - transfer.quantity;
        const unitValue = sourceAsset.quantity > 0 ? sourceAsset.purchaseValue / sourceAsset.quantity : 0;
        batch.update(doc(db, 'assets', sourceAsset.id), {
          quantity: remainingQty,
          status: 'Aktif',
          updatedAt: serverTimestamp(),
        });

        const newAssetId = `ast-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
        batch.set(doc(db, 'assets', newAssetId), {
          assetCode: sanitizeCode(`${sourceAsset.assetCode}-T${Math.floor(10 + Math.random() * 89)}`).slice(0, 32),
          name: sourceAsset.name,
          category: sourceAsset.category,
          brandModel: sourceAsset.brandModel,
          serialOrPlate: sourceAsset.serialOrPlate,
          depotId: transfer.toDepotId,
          roomOrZone: 'Area Penerimaan Depo',
          quantity: transfer.quantity,
          unit: sourceAsset.unit,
          condition: sourceAsset.condition,
          status: 'Aktif',
          purchaseDate: sourceAsset.purchaseDate,
          purchaseValue: Math.round(unitValue * transfer.quantity),
          nextServiceDate: sourceAsset.nextServiceDate,
          notes: `Hasil mutasi dari ${transfer.transferCode} (${sourceAsset.assetCode}).`,
          ownerId: actorUid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `transfers/${transfer.id}`);
  }
}

export async function removeTransfer(transferId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'transfers', sanitizeId(transferId)));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `transfers/${transferId}`);
  }
}

// ---------- Maintenance Logs ----------
export async function fetchMaintenanceLogs(profile: UserProfile): Promise<MaintenanceLog[]> {
  try {
    if (profile.role === 'admin') {
      const snap = await getDocs(query(collection(db, 'maintenanceLogs'), limit(150)));
      return snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<MaintenanceLog, 'id'>) }))
        .sort((a, b) => (a.scheduledDate || '9999').localeCompare(b.scheduledDate || '9999'));
    }
    const map = new Map<string, MaintenanceLog>();
    const ownSnap = await getDocs(
      query(collection(db, 'maintenanceLogs'), where('ownerId', '==', profile.id), limit(100)),
    );
    ownSnap.docs.forEach((d) => map.set(d.id, { id: d.id, ...(d.data() as Omit<MaintenanceLog, 'id'>) }));

    if (profile.role === 'depot_manager' && profile.assignedDepotId) {
      const depotSnap = await getDocs(
        query(collection(db, 'maintenanceLogs'), where('depotId', '==', profile.assignedDepotId), limit(100)),
      );
      depotSnap.docs.forEach((d) => map.set(d.id, { id: d.id, ...(d.data() as Omit<MaintenanceLog, 'id'>) }));
    }
    return Array.from(map.values()).sort((a, b) =>
      (a.scheduledDate || '9999').localeCompare(b.scheduledDate || '9999'),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'maintenanceLogs');
  }
}

export async function createMaintenanceLog(
  input: {
    asset: Asset;
    serviceType: MaintenanceLog['serviceType'];
    scheduledDate: string;
    vendor: string;
    estimatedCost: number;
    status: MaintenanceLog['status'];
    notes: string;
  },
  ownerId: string,
): Promise<string> {
  const id = `mnt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
  try {
    await setDoc(doc(db, 'maintenanceLogs', id), {
      assetId: input.asset.id,
      assetCode: input.asset.assetCode,
      assetName: input.asset.name.slice(0, 120),
      depotId: input.asset.depotId,
      serviceType: input.serviceType,
      scheduledDate: input.scheduledDate.slice(0, 10),
      vendor: input.vendor.trim().slice(0, 100),
      estimatedCost: Math.max(0, Math.min(1000000000, Number(input.estimatedCost) || 0)),
      status: input.status,
      notes: input.notes.trim().slice(0, 400),
      ownerId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `maintenanceLogs/${id}`);
  }
}

export async function updateMaintenanceStatus(
  logId: string,
  status: MaintenanceLog['status'],
): Promise<void> {
  try {
    await updateDoc(doc(db, 'maintenanceLogs', sanitizeId(logId)), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `maintenanceLogs/${logId}`);
  }
}

export async function removeMaintenanceLog(logId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'maintenanceLogs', sanitizeId(logId)));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `maintenanceLogs/${logId}`);
  }
}

// ---------- Team & Roles (Admin only) ----------
export async function fetchAllUsers(): Promise<UserProfile[]> {
  try {
    const snap = await getDocs(query(collection(db, 'users'), limit(100)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<UserProfile, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export async function updateUserAccess(
  targetUserId: string,
  role: UserRole,
  assignedDepotId: string,
  displayName: string,
  actorUid: string,
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', sanitizeId(targetUserId)), {
      role,
      assignedDepotId: sanitizeId(assignedDepotId),
      displayName: displayName.trim().slice(0, 100),
      updatedAt: serverTimestamp(),
    });
    const adminRef = doc(db, 'admins', sanitizeId(targetUserId));
    if (role === 'admin') {
      batch.set(adminRef, {
        grantedAt: serverTimestamp(),
        grantedBy: actorUid,
      });
    } else {
      batch.delete(adminRef);
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${targetUserId}`);
  }
}
