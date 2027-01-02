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
  Timestamp,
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
  ArchivedAsset,
  Asset,
  AssetCategory,
  AssetCondition,
  AssetStatus,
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
      role: (isBootstrapped ? 'admin' : 'pending') as UserRole,
      assignedDepotId: 'depo-sby',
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

function normalizeDepotKey(s: string): string {
  return s.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function resolveCanonicalDepotId(rawName: string, rawCity = ''): string | undefined {
  const nameKey = normalizeDepotKey(rawName);
  const cityKey = normalizeDepotKey(rawCity);
  for (const d of SEED_DEPOTS) {
    const dNameKey = normalizeDepotKey(d.name);
    const dCityKey = normalizeDepotKey(d.city);
    const dCodeKey = normalizeDepotKey(d.code);
    if (nameKey && (nameKey === dNameKey || nameKey === dCityKey || nameKey === dCodeKey)) {
      return d.id;
    }
    if (cityKey && cityKey === dCityKey) {
      return d.id;
    }
  }
  const combined = `${nameKey} ${cityKey}`;
  if (combined.includes('MADIUN')) return 'depo-mdi';
  if (combined.includes('MADURA')) return 'depo-mdr';
  if (combined.includes('GRESIK')) return 'depo-grs';
  if (combined.includes('KEDIRI')) return 'depo-kdr';
  if (combined.includes('MOJOKERTO')) return 'depo-mjk';
  if (combined.includes('SIDOARJO')) return 'depo-sda';
  if (combined.includes('TUBAN')) return 'depo-tbn';
  if (combined.includes('JATIM1') || combined.includes('REGION')) return 'depo-rj1';
  if (combined.includes('SURABAYA')) return 'depo-sby';
  return undefined;
}

export function dedupeAndCanonicalizeDepots(rawDepots: Depot[]): {
  depots: Depot[];
  aliasMap: Map<string, string>;
  duplicateIds: string[];
} {
  const canonicalById = new Map(SEED_DEPOTS.map((d) => [d.id, d]));
  const kept = new Map<string, Depot>();
  const aliasMap = new Map<string, string>();
  const duplicateIds: string[] = [];

  for (const d of rawDepots) {
    const canonicalMatch = canonicalById.get(d.id);
    if (canonicalMatch) {
      kept.set(d.id, {
        ...d,
        code: canonicalMatch.code,
        name: canonicalMatch.name,
        region: canonicalMatch.region,
        city: canonicalMatch.city,
        address: d.address || canonicalMatch.address,
        capacityTarget: d.capacityTarget || canonicalMatch.capacityTarget,
        isActive: true,
      });
      continue;
    }

    const resolvedId = resolveCanonicalDepotId(d.name || '', d.city || '');
    const hasLowercase = (d.name || '') !== (d.name || '').toUpperCase();

    if (resolvedId) {
      duplicateIds.push(d.id);
      aliasMap.set(d.id, resolvedId);
      if (!kept.has(resolvedId)) {
        const seed = canonicalById.get(resolvedId);
        if (seed) {
          kept.set(resolvedId, {
            ...d,
            id: seed.id,
            code: seed.code,
            name: seed.name,
            region: seed.region,
            city: seed.city,
            address: seed.address,
            capacityTarget: seed.capacityTarget,
            isActive: true,
          });
        }
      }
      continue;
    }

    if (hasLowercase) {
      duplicateIds.push(d.id);
      continue;
    }

    // Keep any genuinely custom UPPERCASE depot outside the 9 canonical ones
    kept.set(d.id, d);
  }

  const depots = Array.from(kept.values()).sort((a, b) => a.code.localeCompare(b.code));
  return { depots, aliasMap, duplicateIds };
}

export async function deleteDepot(depotId: string): Promise<void> {
  const id = sanitizeId(depotId);
  try {
    await deleteDoc(doc(db, 'depots', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `depots/${id}`);
  }
}

export async function cleanupDuplicateDepots(
  ownerId: string,
): Promise<{ deletedDepots: number; migratedAssets: number; migratedUsers: number }> {
  try {
    const canonicalById = new Map(SEED_DEPOTS.map((d) => [d.id, d]));

    // 1. Ensure all 9 canonical UPPERCASE depots exist & are uppercase
    const depotsSnap = await getDocs(query(collection(db, 'depots'), limit(100)));
    const existingById = new Map(depotsSnap.docs.map((d) => [d.id, d.data()]));
    const ensureBatch = writeBatch(db);
    let ensureMutations = 0;

    for (const d of SEED_DEPOTS) {
      const existing = existingById.get(d.id);
      if (!existing) {
        ensureBatch.set(doc(db, 'depots', d.id), {
          code: d.code,
          name: d.name,
          region: d.region,
          city: d.city,
          managerName: d.managerName,
          address: d.address,
          capacityTarget: d.capacityTarget,
          isActive: true,
          ownerId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        ensureMutations += 1;
      } else if (
        existing.name !== d.name ||
        existing.code !== d.code ||
        existing.region !== d.region ||
        existing.city !== d.city ||
        existing.address !== d.address ||
        existing.capacityTarget !== d.capacityTarget ||
        existing.isActive !== true
      ) {
        ensureBatch.update(doc(db, 'depots', d.id), {
          code: d.code,
          name: d.name,
          region: d.region,
          city: d.city,
          address: d.address,
          capacityTarget: d.capacityTarget,
          isActive: true,
          updatedAt: serverTimestamp(),
        });
        ensureMutations += 1;
      }
    }
    if (ensureMutations > 0) {
      try {
        await ensureBatch.commit();
      } catch {
        for (const d of SEED_DEPOTS) {
          try {
            const existing = existingById.get(d.id);
            if (!existing) {
              await setDoc(doc(db, 'depots', d.id), {
                code: d.code,
                name: d.name,
                region: d.region,
                city: d.city,
                managerName: d.managerName,
                address: d.address,
                capacityTarget: d.capacityTarget,
                isActive: true,
                ownerId,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            } else if (
              existing.name !== d.name ||
              existing.code !== d.code ||
              existing.region !== d.region ||
              existing.city !== d.city ||
              existing.address !== d.address ||
              existing.capacityTarget !== d.capacityTarget ||
              existing.isActive !== true
            ) {
              await updateDoc(doc(db, 'depots', d.id), {
                code: d.code,
                name: d.name,
                region: d.region,
                city: d.city,
                address: d.address,
                capacityTarget: d.capacityTarget,
                isActive: true,
                updatedAt: serverTimestamp(),
              });
            }
          } catch {
            // Continue ensuring other canonical depots
          }
        }
      }
    }

    // 2. Find ALL non-canonical duplicate or non-uppercase depot docs
    const duplicatesToRemove: Array<{ id: string; targetId?: string }> = [];
    for (const d of depotsSnap.docs) {
      if (canonicalById.has(d.id)) continue;
      const data = d.data();
      const rawName = String(data.name || '');
      const rawCity = String(data.city || '');
      const hasLowercase = rawName !== rawName.toUpperCase();
      const resolvedTarget = resolveCanonicalDepotId(rawName, rawCity);
      if (resolvedTarget || hasLowercase) {
        duplicatesToRemove.push({ id: d.id, targetId: resolvedTarget });
      }
    }

    if (duplicatesToRemove.length === 0) {
      return { deletedDepots: 0, migratedAssets: 0, migratedUsers: 0 };
    }

    const dupToTarget = new Map<string, string>();
    for (const dup of duplicatesToRemove) {
      if (dup.targetId) dupToTarget.set(dup.id, dup.targetId);
    }

    // 3. Migrate any assets referencing duplicate depot IDs (fault-tolerant)
    let migratedAssets = 0;
    try {
      const assetsSnap = await getDocs(query(collection(db, 'assets'), limit(2500)));
      const assetsToMigrate = assetsSnap.docs.filter((docSnap) =>
        dupToTarget.has(String(docSnap.data().depotId || '')),
      );
      const CHUNK = 300;
      for (let i = 0; i < assetsToMigrate.length; i += CHUNK) {
        const chunk = assetsToMigrate.slice(i, i + CHUNK);
        try {
          const batch = writeBatch(db);
          for (const docSnap of chunk) {
            const targetId = dupToTarget.get(String(docSnap.data().depotId || ''));
            if (!targetId) continue;
            batch.update(doc(db, 'assets', docSnap.id), {
              depotId: targetId,
              updatedAt: serverTimestamp(),
            });
          }
          await batch.commit();
          migratedAssets += chunk.length;
        } catch {
          for (const docSnap of chunk) {
            const targetId = dupToTarget.get(String(docSnap.data().depotId || ''));
            if (!targetId) continue;
            try {
              await updateDoc(doc(db, 'assets', docSnap.id), {
                depotId: targetId,
                updatedAt: serverTimestamp(),
              });
              migratedAssets += 1;
            } catch {
              // Skip individual legacy doc that fails validation so depot deletion still proceeds
            }
          }
        }
      }
    } catch {
      // Continue deleting duplicate depots even if asset query failed
    }

    // 4. Migrate any users whose assignedDepotId pointed to a duplicate depot ID (fault-tolerant)
    let migratedUsers = 0;
    try {
      const usersSnap = await getDocs(query(collection(db, 'users'), limit(200)));
      const usersToMigrate = usersSnap.docs.filter((docSnap) =>
        dupToTarget.has(String(docSnap.data().assignedDepotId || '')),
      );
      if (usersToMigrate.length > 0) {
        try {
          const batch = writeBatch(db);
          for (const docSnap of usersToMigrate) {
            const targetId = dupToTarget.get(String(docSnap.data().assignedDepotId || ''));
            if (!targetId) continue;
            batch.update(doc(db, 'users', docSnap.id), {
              assignedDepotId: targetId,
              updatedAt: serverTimestamp(),
            });
          }
          await batch.commit();
          migratedUsers += usersToMigrate.length;
        } catch {
          for (const docSnap of usersToMigrate) {
            const targetId = dupToTarget.get(String(docSnap.data().assignedDepotId || ''));
            if (!targetId) continue;
            try {
              await updateDoc(doc(db, 'users', docSnap.id), {
                assignedDepotId: targetId,
                updatedAt: serverTimestamp(),
              });
              migratedUsers += 1;
            } catch {
              // Skip individual invalid user doc
            }
          }
        }
      }
    } catch {
      // Continue deleting duplicate depots even if user query failed
    }

    // 5. Delete duplicate/non-uppercase depot documents (batch with single-doc fallback)
    let deletedDepots = 0;
    try {
      const delBatch = writeBatch(db);
      for (const dup of duplicatesToRemove) {
        delBatch.delete(doc(db, 'depots', dup.id));
      }
      await delBatch.commit();
      deletedDepots = duplicatesToRemove.length;
    } catch {
      for (const dup of duplicatesToRemove) {
        try {
          await deleteDoc(doc(db, 'depots', dup.id));
          deletedDepots += 1;
        } catch {
          // Skip doc that cannot be deleted by rule
        }
      }
    }

    return {
      deletedDepots,
      migratedAssets,
      migratedUsers,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'depots');
  }
}

export async function syncMasterDepots(
  existingDepots: Depot[],
  ownerId: string,
): Promise<{ created: number; updated: number; deleted: number }> {
  try {
    const byId = new Map(existingDepots.map((d) => [d.id, d]));
    const missingCount = SEED_DEPOTS.filter((d) => !byId.has(d.id)).length;
    const outdatedCount = SEED_DEPOTS.filter((d) => {
      const existing = byId.get(d.id);
      return (
        existing &&
        (existing.name !== d.name ||
          existing.code !== d.code ||
          existing.region !== d.region ||
          existing.city !== d.city ||
          existing.address !== d.address ||
          existing.capacityTarget !== d.capacityTarget)
      );
    }).length;

    const cleanup = await cleanupDuplicateDepots(ownerId);
    return {
      created: missingCount,
      updated: outdatedCount,
      deleted: cleanup.deletedDepots,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'depots');
  }
}

export interface ImportAssetRow {
  assetCode: string;
  name: string;
  category: AssetCategory;
  brandModel: string;
  serialOrPlate: string;
  depotId: string;
  depotName: string;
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

export async function importAssetsBatch(
  rows: ImportAssetRow[],
  existingDepots: Depot[],
  ownerId: string,
): Promise<{ imported: number; createdDepots: number }> {
  try {
    const knownDepotIds = new Set(existingDepots.map((d) => d.id));
    const missingDepots = new Map<string, string>();
    for (const r of rows) {
      const cleanDepotId = sanitizeId(r.depotId);
      if (!knownDepotIds.has(cleanDepotId) && !missingDepots.has(cleanDepotId)) {
        missingDepots.set(cleanDepotId, r.depotName || cleanDepotId);
      }
    }

    if (missingDepots.size > 0) {
      const depotBatch = writeBatch(db);
      for (const [id, name] of missingDepots.entries()) {
        const seedMatch = SEED_DEPOTS.find((d) => d.id === id);
        const city = seedMatch?.city || name.replace(/^DEPO\s+/i, '').trim() || 'Jatim';
        const code =
          seedMatch?.code ||
          sanitizeCode(`DPO-${city.slice(0, 4).toUpperCase()}`).slice(0, 20) ||
          'DPO-BARU';
        depotBatch.set(doc(db, 'depots', id), {
          code,
          name: (seedMatch?.name || name).slice(0, 100),
          region: seedMatch?.region || 'Jawa Timur',
          city: city.slice(0, 80),
          managerName: seedMatch?.managerName || 'Belum ditentukan',
          address: seedMatch?.address || `${city}, Jawa Timur`,
          capacityTarget: seedMatch?.capacityTarget || 20,
          isActive: true,
          ownerId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await depotBatch.commit();
    }

    const CHUNK = 350;
    let imported = 0;
    for (let i = 0; i < rows.length; i += CHUNK) {
      const chunk = rows.slice(i, i + CHUNK);
      const batch = writeBatch(db);
      for (let j = 0; j < chunk.length; j += 1) {
        const r = chunk[j];
        const cleanCode = sanitizeCode(r.assetCode || generateCode('AST')).slice(0, 32) || generateCode('AST');
        const id = `ast-${sanitizeId(cleanCode.toLowerCase())}-${Date.now().toString(36)}-${i + j}`.slice(0, 100);
        batch.set(doc(db, 'assets', id), {
          assetCode: cleanCode.length >= 3 ? cleanCode : `AST-${cleanCode}`.slice(0, 32),
          name: (r.name.trim() || cleanCode).slice(0, 120),
          category: r.category,
          brandModel: (r.brandModel || '').trim().slice(0, 100),
          serialOrPlate: (r.serialOrPlate || '').trim().slice(0, 60),
          depotId: sanitizeId(r.depotId),
          roomOrZone: (r.roomOrZone || '').trim().slice(0, 80),
          quantity: Math.max(1, Math.min(100000, Math.round(Number(r.quantity) || 1))),
          unit: (r.unit.trim() || 'Unit').slice(0, 20),
          condition: r.condition,
          status: r.status,
          purchaseDate: (r.purchaseDate || '').slice(0, 10),
          purchaseValue: Math.max(0, Math.min(100000000000, Number(r.purchaseValue) || 0)),
          nextServiceDate: (r.nextServiceDate || '').slice(0, 10),
          notes: (r.notes || '').trim().slice(0, 500),
          ownerId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        imported += 1;
      }
      await batch.commit();
    }

    return { imported, createdDepots: missingDepots.size };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'assets');
  }
}

export interface SpreadsheetSeedRecord {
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
  picName?: string;
}

export async function syncSpreadsheetDatabase(
  ownerId: string,
  onProgress?: (done: number, total: number) => void,
): Promise<{
  imported: number;
  skipped: number;
  createdDepots: number;
  totalRows: number;
  picMap: Record<string, string>;
}> {
  try {
    // 1. Load static JSON generated from uploaded spreadsheet
    const resp = await fetch('/data/spreadsheet_assets.json', { cache: 'no-store' });
    if (!resp.ok) {
      throw new Error('Berkas database spreadsheet (/data/spreadsheet_assets.json) tidak ditemukan.');
    }
    const records = (await resp.json()) as SpreadsheetSeedRecord[];

    // 2. Ensure all 9 depots exist and have up-to-date names/capacities
    const existingDepotsSnap = await getDocs(query(collection(db, 'depots'), limit(100)));
    const depotById = new Map(existingDepotsSnap.docs.map((d) => [d.id, d.data()]));
    let createdDepots = 0;
    const depotBatch = writeBatch(db);
    let depotMutations = 0;

    for (const d of SEED_DEPOTS) {
      const existing = depotById.get(d.id);
      if (!existing) {
        depotBatch.set(doc(db, 'depots', d.id), {
          code: d.code,
          name: d.name,
          region: d.region,
          city: d.city,
          managerName: d.managerName,
          address: d.address,
          capacityTarget: d.capacityTarget,
          isActive: true,
          ownerId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        createdDepots += 1;
        depotMutations += 1;
      } else if (
        existing.name !== d.name ||
        existing.capacityTarget !== d.capacityTarget ||
        existing.region !== d.region ||
        existing.address !== d.address ||
        existing.city !== d.city
      ) {
        depotBatch.update(doc(db, 'depots', d.id), {
          code: d.code,
          name: d.name,
          region: d.region,
          city: d.city,
          address: d.address,
          capacityTarget: d.capacityTarget,
          isActive: true,
          updatedAt: serverTimestamp(),
        });
        depotMutations += 1;
      }
    }
    if (depotMutations > 0) {
      await depotBatch.commit();
    }

    // 3. Check existing assets to prevent duplicates (idempotent sync)
    const existingAssetsSnap = await getDocs(query(collection(db, 'assets'), limit(2500)));
    const existingIds = new Set<string>();
    const existingCodes = new Set<string>();
    for (const d of existingAssetsSnap.docs) {
      existingIds.add(d.id);
      const code = String(d.data().assetCode || '').trim().toUpperCase();
      if (code) existingCodes.add(code);
    }

    const picMap: Record<string, string> = {};
    const toInsert: SpreadsheetSeedRecord[] = [];
    for (const rec of records) {
      if (rec.picName) {
        picMap[rec.id] = rec.picName;
      }
      if (existingIds.has(rec.id) || existingCodes.has(rec.assetCode.toUpperCase())) {
        continue;
      }
      toInsert.push(rec);
    }

    const total = toInsert.length;
    onProgress?.(0, total);

    // 4. Write missing assets in chunks of 300 (Firestore batch limit is 500)
    const CHUNK = 300;
    let imported = 0;
    for (let i = 0; i < toInsert.length; i += CHUNK) {
      const chunk = toInsert.slice(i, i + CHUNK);
      const batch = writeBatch(db);
      for (const r of chunk) {
        batch.set(doc(db, 'assets', r.id), {
          assetCode: r.assetCode,
          name: r.name,
          category: r.category,
          brandModel: r.brandModel,
          serialOrPlate: r.serialOrPlate,
          depotId: r.depotId,
          roomOrZone: r.roomOrZone,
          quantity: r.quantity,
          unit: r.unit,
          condition: r.condition,
          status: r.status,
          purchaseDate: r.purchaseDate,
          purchaseValue: r.purchaseValue,
          nextServiceDate: r.nextServiceDate,
          notes: r.notes,
          ownerId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      imported += chunk.length;
      onProgress?.(imported, total);
    }

    return {
      imported,
      skipped: records.length - imported,
      createdDepots,
      totalRows: records.length,
      picMap,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'assets');
  }
}

// ---------- Assets ----------
export async function fetchAssets(profile: UserProfile): Promise<Asset[]> {
  try {
    if (profile.role === 'admin') {
      const snap = await getDocs(query(collection(db, 'assets'), limit(2500)));
      return snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<Asset, 'id'>) }))
        .sort((a, b) => a.assetCode.localeCompare(b.assetCode));
    }
    // Non-admin queries strictly align with Firestore security rules
    const activeSnap = await getDocs(
      query(collection(db, 'assets'), where('status', '==', 'Aktif'), limit(2000)),
    );
    const map = new Map<string, Asset>();
    activeSnap.docs.forEach((d) => {
      map.set(d.id, { id: d.id, ...(d.data() as Omit<Asset, 'id'>) });
    });
    if (profile.role === 'depot_manager' && profile.assignedDepotId) {
      const ownSnap = await getDocs(
        query(collection(db, 'assets'), where('depotId', '==', profile.assignedDepotId), limit(600)),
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

// ---------- Archived Assets (30-day retention) ----------
export const ARCHIVE_RETENTION_DAYS = 30;
const ARCHIVE_RETENTION_MS = ARCHIVE_RETENTION_DAYS * 24 * 60 * 60 * 1000;

export async function fetchArchivedAssets(profile: UserProfile): Promise<{
  items: ArchivedAsset[];
  purgedIds: string[];
}> {
  if (profile.role !== 'admin' && profile.role !== 'depot_manager') {
    return { items: [], purgedIds: [] };
  }
  try {
    const q =
      profile.role === 'admin'
        ? query(collection(db, 'archivedAssets'), limit(250))
        : query(
            collection(db, 'archivedAssets'),
            where('depotId', '==', profile.assignedDepotId),
            limit(150),
          );
    const snap = await getDocs(q);
    const nowMs = Date.now();
    const active: ArchivedAsset[] = [];
    const expiredIds: string[] = [];

    for (const d of snap.docs) {
      const item = { id: d.id, ...(d.data() as Omit<ArchivedAsset, 'id'>) };
      const expMs = item.expiresAt?.toMillis?.() ?? nowMs + ARCHIVE_RETENTION_MS;
      if (expMs <= nowMs) {
        expiredIds.push(d.id);
      } else {
        active.push(item);
      }
    }

    // Automatically purge expired archived assets (older than 30 days)
    if (expiredIds.length > 0) {
      const batch = writeBatch(db);
      for (const expId of expiredIds) {
        batch.delete(doc(db, 'archivedAssets', expId));
      }
      await batch.commit().catch(() => {
        // Ignore transient purge errors; expired items remain hidden from UI
      });
    }

    active.sort((a, b) => (b.deletedAt?.toMillis?.() || 0) - (a.deletedAt?.toMillis?.() || 0));
    return { items: active, purgedIds: expiredIds };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'archivedAssets');
  }
}

export async function archiveAsset(
  asset: Asset,
  actorUid: string,
  actorName: string,
): Promise<string> {
  const archiveId = `arc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const assetId = sanitizeId(asset.id);
  const expiresAt = Timestamp.fromMillis(Date.now() + ARCHIVE_RETENTION_MS);

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'archivedAssets', archiveId), {
      originalAssetId: assetId,
      assetCode: sanitizeCode(asset.assetCode).slice(0, 32) || generateCode('AST'),
      name: asset.name.trim().slice(0, 120),
      category: asset.category,
      brandModel: (asset.brandModel || '').trim().slice(0, 100),
      serialOrPlate: (asset.serialOrPlate || '').trim().slice(0, 60),
      depotId: sanitizeId(asset.depotId),
      roomOrZone: (asset.roomOrZone || '').trim().slice(0, 80),
      quantity: Math.max(1, Math.min(100000, Math.round(Number(asset.quantity) || 1))),
      unit: (asset.unit?.trim() || 'Unit').slice(0, 20),
      condition: asset.condition,
      status: asset.status,
      purchaseDate: (asset.purchaseDate || '').slice(0, 10),
      purchaseValue: Math.max(0, Math.min(100000000000, Number(asset.purchaseValue) || 0)),
      nextServiceDate: (asset.nextServiceDate || '').slice(0, 10),
      notes: (asset.notes || '').trim().slice(0, 500),
      ownerId: sanitizeId(asset.ownerId || actorUid),
      deletedBy: actorUid,
      deletedByName: (actorName || 'Pengguna').slice(0, 100),
      deletedAt: serverTimestamp(),
      expiresAt,
    });
    batch.delete(doc(db, 'assets', assetId));
    await batch.commit();
    return archiveId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `archivedAssets/${archiveId}`);
  }
}

export async function restoreArchivedAsset(
  archived: ArchivedAsset,
  actorUid: string,
): Promise<string> {
  const targetId = sanitizeId(archived.originalAssetId || `ast-${Date.now().toString(36)}`);
  const archiveId = sanitizeId(archived.id);

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'assets', targetId), {
      assetCode: sanitizeCode(archived.assetCode).slice(0, 32) || generateCode('AST'),
      name: archived.name.trim().slice(0, 120),
      category: archived.category,
      brandModel: (archived.brandModel || '').trim().slice(0, 100),
      serialOrPlate: (archived.serialOrPlate || '').trim().slice(0, 60),
      depotId: sanitizeId(archived.depotId),
      roomOrZone: (archived.roomOrZone || '').trim().slice(0, 80),
      quantity: Math.max(1, Math.min(100000, Math.round(Number(archived.quantity) || 1))),
      unit: (archived.unit?.trim() || 'Unit').slice(0, 20),
      condition: archived.condition,
      status: archived.status,
      purchaseDate: (archived.purchaseDate || '').slice(0, 10),
      purchaseValue: Math.max(0, Math.min(100000000000, Number(archived.purchaseValue) || 0)),
      nextServiceDate: (archived.nextServiceDate || '').slice(0, 10),
      notes: (archived.notes || '').trim().slice(0, 500),
      ownerId: actorUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.delete(doc(db, 'archivedAssets', archiveId));
    await batch.commit();
    return targetId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `assets/${targetId}`);
  }
}

export async function permanentlyDeleteArchivedAsset(archiveId: string): Promise<void> {
  const id = sanitizeId(archiveId);
  try {
    await deleteDoc(doc(db, 'archivedAssets', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `archivedAssets/${id}`);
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
    const users = await Promise.all(
      snap.docs.map(async (d) => {
        const base = { id: d.id, ...(d.data() as Omit<UserProfile, 'id'>) };
        try {
          const contactSnap = await getDoc(doc(db, 'users', d.id, 'private', 'contact'));
          if (contactSnap.exists()) {
            const cData = contactSnap.data() as { email?: string };
            return { ...base, email: cData.email };
          }
        } catch {
          // Ignore if contact subdoc is missing
        }
        return base;
      }),
    );
    return users;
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

export async function deleteUserProfile(targetUserId: string): Promise<void> {
  const cleanId = sanitizeId(targetUserId);
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'users', cleanId, 'private', 'contact'));
    batch.delete(doc(db, 'admins', cleanId));
    batch.delete(doc(db, 'users', cleanId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${cleanId}`);
  }
}
