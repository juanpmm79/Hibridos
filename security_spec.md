# Especificación de Seguridad Firestore (Phase 0 — Payload-First TDD)

## Invariantes de Datos

1. **Lectura pública exclusivamente sobre catálogo botánico sin PII**: Solo documentos con `isPublic == true` en `/hybrids`, `/custom_genera` y `/metadata/catalog` son legibles públicamente para renderizar el gráfico en vivo en Google Sites.
2. **Escritura estrictamente restringida a administradores verificados**: Toda operación `create`, `update` o `delete` exige usuario autenticado con `request.auth.token.email_verified == true` y privilegio de administrador verificado (correo administrador principal `juanpablomartinezm@gmail.com` o existencia en `/admins/{uid}`).
3. **Integridad de identidad, límites de tamaño y marcas de tiempo de servidor**: Todo documento creado debe llevar `createdBy == request.auth.uid` y `createdAt == request.time`, cumplir longitudes máximas explícitas y pasar `keys().hasAll(...)` + `keys().hasOnly(...)` para impedir campos fantasma.
4. **Aislamiento de roles (`/admins/{uid}`)**: Ningún usuario no administrador puede listarlo ni autoasignarse el rol `admin`.

## "Dirty Dozen" — 12 Payloads Adversariales (Todos deben retornar PERMISSION_DENIED)

1. **Escritura anónima en `/hybrids`**: `{ genus: "Cattleya", grexName: "Test", ... }` sin `request.auth`.
2. **Escritura por usuario autenticado no administrador en `/hybrids`**: cuenta Google válida sin rol admin.
3. **Spoofing de correo sin verificación**: `email: "juanpablomartinezm@gmail.com"`, `email_verified: false`.
4. **Campo fantasma (Shadow Field) en `/hybrids`**: payload válido con campo adicional `isVerified: true`.
5. **Suplantación de `createdBy` en `/hybrids`**: `createdBy: "otro-uid"` distinto a `request.auth.uid`.
6. **Timestamp manipulado por cliente**: `createdAt: "2020-01-01T00:00:00Z"` distinto a `request.time`.
7. **Desbordamiento de tamaño (Denial of Wallet)**: `grexName` con 500 caracteres (> 120) o `hybridId` de 200 caracteres (> 128).
8. **ID inválido (ID Poisoning)**: `hybridId: "bad/id with spaces!"` que incumple `^[a-zA-Z0-9_\-]+$`.
9. **Mutación de campo inmutable en `update`**: intento de alterar `createdAt` o `createdBy` en `/hybrids/{id}`.
10. **Array no acotado o tipo inválido en `/custom_genera`**: `subtribusParentales: ["A", "B", "C"]` (> 2) o `[123, 456]`.
11. **Autoasignación de administrador en `/admins/{uid}`**: usuario estándar intenta crear `/admins/$(uid)` con `{ role: "admin" }`.
12. **Lectura no acotada o listado de `/metadata`**: intento de `list` en `/metadata` o escribir en `/metadata/otroDoc`.
