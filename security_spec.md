# Security Specification — DepoAset (8-Depot Asset & Inventory Management)

## 1. Data Invariants
1. **Master Admin Authority**: Only verified `salsamaidaa22@gmail.com` (`email_verified == true`) or UIDs present in `/admins/{uid}` hold `admin` privileges.
2. **No Self-Assigned Roles**: On `/users/{uid}` creation, non-admins can only register with `role: 'viewer'`. Role or `assignedDepotId` elevation requires an `admin`.
3. **PII Isolation**: User email addresses live strictly under `/users/{uid}/private/contact`, accessible only to the owner or an `admin`.
4. **Asset Integrity**: Every asset must belong to an existing `/depots/{depotId}`, carry `quantity >= 1`, `purchaseValue >= 0`, immutable `ownerId` and `createdAt`, and server-enforced `request.time` timestamps.
5. **Inter-Depot Transfer Integrity**: A transfer's `fromDepotId` must differ from `toDepotId`, both must exist in `/depots/{depotId}`, and `quantity >= 1`. Once a transfer reaches terminal state (`Diterima` or `Ditolak`), non-admins cannot modify it.
6. **Strict Schema Keys**: Every `create` verifies both `hasAll` and `hasOnly`. Every `update` verifies `affectedKeys().hasOnly(...)` inside an action branch and passes `isValid[Entity](incoming())`.
7. **ID Poisoning Guard**: Single-document operations validate path IDs with `isValidId()` (`^[a-zA-Z0-9_\-]+$`, max 128 chars).

## 2. Dirty Dozen Adversarial Payloads
1. **Shadow Field Injection on Asset Create**: Adding `isVerified: true` to `/assets/{id}` → Denied by `hasOnly(...)`.
2. **Privilege Escalation on User Profile Create**: Setting `role: 'admin'` as a non-admin user → Denied.
3. **Unverified Admin Email Spoof**: Token email `salsamaidaa22@gmail.com` with `email_verified: false` → Denied.
4. **PII Leak Attempt**: Reading `/users/{otherUid}/private/contact` as non-owner non-admin → Denied.
5. **ID Poisoning**: Creating `/assets/` with a 500-char or special-char document ID → Denied by `isValidId()`.
6. **Negative Stock / Value Poisoning**: Setting `quantity: -5` or `purchaseValue: -1000` → Denied by `isValidAsset()`.
7. **Self-Transfer Loop**: Creating a transfer where `fromDepotId == toDepotId` → Denied.
8. **Orphan Depot Reference**: Creating an asset referencing a non-existent `depotId` → Denied by `exists()`.
9. **Immutable Timestamp Forgery**: Setting `createdAt` to a client-chosen past timestamp → Denied (`== request.time`).
10. **Terminal State Reopen**: Updating a transfer from `status: 'Diterima'` back to `'Disetujui'` as a non-admin → Denied.
11. **Value Poisoning on Update**: Updating `asset.name` to a 2,000-character string → Denied by `isValidAsset()`.
12. **Blanket List Scraping**: Listing `/users` as a non-admin viewer → Denied (`allow list: if isAdmin()`).
