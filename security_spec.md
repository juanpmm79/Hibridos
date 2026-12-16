# Security Specification — Ecuagenera Orchid Hybrids Atlas (v2: Manual Edits & Taxonomy Overrides)

## Data Invariants
1. Public botanical records (`/hybrids`, `/custom_genera`, `/hybrid_overrides`, `/taxonomy_overrides`, `/metadata/catalog`) contain zero PII and require `isPublic == true` for all reads and list queries.
2. Only verified admins (`email_verified == true` and either bootstrapped email `juanpablomartinezm@gmail.com` or an existing doc in `/admins/{uid}`) may create, update, or delete any catalog document.
3. All document IDs on single-document operations must match `^[a-zA-Z0-9_\-]+$` (1..128 chars).
4. `hybrid_overrides/{overrideId}` must preserve immutable `baseId` (int `1..10000`) on updates, enforce strict key allowlists (`hasAll`/`hasOnly` on create, `affectedKeys().hasOnly(...)` on update), verify `updatedBy == request.auth.uid`, and verify `updatedAt == request.time`.
5. `taxonomy_overrides/{overrideId}` must preserve immutable `sourceGenero` on updates, restrict `subfamilia` to `['Epidendroideae', 'Cypripedioideae']`, guard `subtribusParentales` to exact length 2 strings (`2..40`) only when `convergencia == true`, and verify `updatedBy == request.auth.uid` and `updatedAt == request.time`.

## Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. Unauthenticated write to `/hybrid_overrides/base_1` -> denied by `isVerifiedUser()`.
2. Non-admin authenticated user writing `/taxonomy_overrides/tax_Cattleya` -> denied by `isAdmin()`.
3. Unverified email spoofing admin email -> denied by `request.auth.token.email_verified == true`.
4. Shadow field injection (`isVerified: true`) into `/hybrid_overrides/base_1` -> denied by `hasOnly(...)`.
5. Forged `updatedAt` timestamp in `/taxonomy_overrides/tax_Oncidium` -> denied by `updatedAt == request.time`.
6. Identity spoofing (`updatedBy: "other_uid"`) in `/hybrid_overrides/base_1` -> denied by `updatedBy == request.auth.uid`.
7. Mutating immutable `baseId` during `/hybrid_overrides/base_1` update -> denied by `incoming().baseId == existing().baseId` & `affectedKeys()`.
8. Mutating immutable `sourceGenero` during `/taxonomy_overrides/tax_Cattleya` update -> denied by `incoming().sourceGenero == existing().sourceGenero` & `affectedKeys()`.
9. Invalid `subtribusParentales` (3 elements or present when `convergencia == false`) in `/taxonomy_overrides/tax_Brassia` -> denied by `isValidParentalSubtribes`.
10. Resource poisoning (2KB string in `observations` or `overrideId`) -> denied by `isValidId` and `.size()` checks.
11. Public read on `/hybrid_overrides` or `/taxonomy_overrides` without `isPublic == true` -> denied by `existing().isPublic == true`.
12. Setting `isPublic: false` on `/hybrid_overrides/base_1` -> denied by `data.isPublic == true`.
