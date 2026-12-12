var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// ../shared/permissions.ts
var ROLE_PERMISSIONS = {
  principal: [
    "dashboard.view_executive",
    "school.manage_settings",
    "school.manage_years_archive",
    "academics.manage_structure",
    "students.view_all",
    "students.manage",
    "parents.manage",
    "staff.view",
    "staff.manage",
    "leaves.manage",
    "attendance.mark",
    "attendance.edit_any",
    "attendance.view_reports",
    "grades.enter",
    "grades.approve",
    "homework.manage",
    "homework.view",
    "schedules.manage",
    "schedules.view",
    "behavior.manage",
    "finance.manage",
    "finance.view_reports",
    "communications.post_announcement",
    "communications.send_admin_message",
    "documents.issue_official",
    "excel.import_export",
    "search.global",
    "users.manage_accounts",
    "password_reset.handle",
    "audit.view",
    "backup.manage"
  ],
  vice_admin: [
    "dashboard.view_executive",
    "academics.manage_structure",
    "students.view_all",
    "students.manage",
    "parents.manage",
    "staff.view",
    "staff.manage",
    "leaves.manage",
    "attendance.mark",
    "attendance.edit_any",
    "attendance.view_reports",
    "grades.enter",
    "homework.manage",
    "homework.view",
    "schedules.manage",
    "schedules.view",
    "behavior.manage",
    "communications.post_announcement",
    "communications.send_admin_message",
    "documents.issue_official",
    "excel.import_export",
    "search.global",
    "users.manage_accounts",
    "password_reset.handle"
  ],
  accountant: [
    "students.view_all",
    "staff.view",
    "finance.manage",
    "finance.view_reports",
    "documents.issue_official",
    "excel.import_export",
    "search.global",
    "communications.send_admin_message",
    "users.manage_accounts",
    "password_reset.handle"
  ],
  teacher: [
    "attendance.mark",
    "attendance.view_reports",
    "grades.enter",
    "homework.manage",
    "homework.view",
    "schedules.view",
    "behavior.manage",
    "search.global"
  ],
  student: [
    "grades.view_own_or_children",
    "homework.view",
    "schedules.view",
    "behavior.view_own_or_children"
  ],
  parent: [
    "grades.view_own_or_children",
    "homework.view",
    "schedules.view",
    "behavior.view_own_or_children",
    "finance.view_own_or_children"
  ]
};
function hasPermission(role, permission) {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}
__name(hasPermission, "hasPermission");
function hasAnyPermission(role, permissions) {
  return permissions.some((p) => hasPermission(role, p));
}
__name(hasAnyPermission, "hasAnyPermission");

// src/types.ts
function jsonResponse(data, status = 200, extraHeaders) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...extraHeaders
    }
  });
}
__name(jsonResponse, "jsonResponse");
function errorResponse(messageAr, messageEn, status = 400) {
  return jsonResponse({ error: messageAr, errorEn: messageEn }, status);
}
__name(errorResponse, "errorResponse");
function methodNotAllowedResponse(allowedMethods) {
  return jsonResponse(
    {
      error: `\u0637\u0631\u064A\u0642\u0629 \u0627\u0644\u0637\u0644\u0628 \u063A\u064A\u0631 \u0645\u062F\u0639\u0648\u0645\u0629 \u0644\u0647\u0630\u0627 \u0627\u0644\u0645\u0633\u0627\u0631. \u0627\u0644\u0637\u0631\u0642 \u0627\u0644\u0645\u0633\u0645\u0648\u062D\u0629: ${allowedMethods.join(", ")}`,
      errorEn: `Method not allowed. Allowed: ${allowedMethods.join(", ")}`
    },
    405,
    { Allow: allowedMethods.join(", ") }
  );
}
__name(methodNotAllowedResponse, "methodNotAllowedResponse");

// src/lib/crypto.ts
var textEncoder = new TextEncoder();
var textDecoder = new TextDecoder();
function toHex(bytes) {
  return Array.from(bytes).map((b) => b.toString(16).padStart(2, "0")).join("");
}
__name(toHex, "toHex");
function fromHex(hex) {
  const arr = new Uint8Array(hex.length / 2);
  for (let i = 0; i < hex.length; i += 2) {
    arr[i / 2] = parseInt(hex.slice(i, i + 2), 16);
  }
  return arr;
}
__name(fromHex, "fromHex");
function toBase64(bytes) {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}
__name(toBase64, "toBase64");
function fromBase64(b64) {
  const bin = atob(b64);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return arr;
}
__name(fromBase64, "fromBase64");
function constantTimeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}
__name(constantTimeEqual, "constantTimeEqual");
async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    textEncoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const derived = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations: 1e5, hash: "SHA-256" },
    keyMaterial,
    256
  );
  return `pbkdf2$100000$${toHex(salt)}$${toHex(new Uint8Array(derived))}`;
}
__name(hashPassword, "hashPassword");
async function verifyPassword(password, storedHash) {
  const parts = storedHash.split("$");
  if (parts.length !== 4 || parts[0] !== "pbkdf2") return false;
  const iterations = parseInt(parts[1], 10);
  const salt = fromHex(parts[2]);
  const expected = fromHex(parts[3]);
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    textEncoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const derived = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations, hash: "SHA-256" },
    keyMaterial,
    256
  );
  return constantTimeEqual(new Uint8Array(derived), expected);
}
__name(verifyPassword, "verifyPassword");
async function sha256Hex(input) {
  const data = typeof input === "string" ? textEncoder.encode(input) : input;
  const digest = await crypto.subtle.digest("SHA-256", data);
  return toHex(new Uint8Array(digest));
}
__name(sha256Hex, "sha256Hex");
async function hmacSha256Hex(input, secret) {
  const key = await crypto.subtle.importKey(
    "raw",
    textEncoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, textEncoder.encode(input));
  return toHex(new Uint8Array(sig));
}
__name(hmacSha256Hex, "hmacSha256Hex");
async function hashSessionToken(rawToken, sessionSecret) {
  const secret = sessionSecret?.trim();
  if (secret) {
    return hmacSha256Hex(rawToken, secret);
  }
  return sha256Hex(rawToken);
}
__name(hashSessionToken, "hashSessionToken");
async function deriveAesKey(secret) {
  const digest = await crypto.subtle.digest("SHA-256", textEncoder.encode(secret));
  return crypto.subtle.importKey("raw", digest, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}
__name(deriveAesKey, "deriveAesKey");
async function encryptBackupText(plaintext, encryptionKey) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(encryptionKey);
  const cipherBuf = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    textEncoder.encode(plaintext)
  );
  return {
    encrypted: true,
    alg: "AES-256-GCM",
    iv: toBase64(iv),
    ciphertext: toBase64(new Uint8Array(cipherBuf))
  };
}
__name(encryptBackupText, "encryptBackupText");
async function decryptBackupText(payload, encryptionKey) {
  const key = await deriveAesKey(encryptionKey);
  const iv = fromBase64(payload.iv);
  const ciphertext = fromBase64(payload.ciphertext);
  const plainBuf = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv },
    key,
    ciphertext
  );
  return textDecoder.decode(plainBuf);
}
__name(decryptBackupText, "decryptBackupText");
function generateRandomToken(byteLength = 32) {
  return toHex(crypto.getRandomValues(new Uint8Array(byteLength)));
}
__name(generateRandomToken, "generateRandomToken");
function generateOneTimePin() {
  const num = crypto.getRandomValues(new Uint32Array(1))[0] % 9e5 + 1e5;
  return String(num);
}
__name(generateOneTimePin, "generateOneTimePin");

// src/lib/auth.ts
async function authenticateRequest(request, env) {
  const authHeader = request.headers.get("Authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) return null;
  const rawToken = authHeader.slice(7).trim();
  if (!rawToken) return null;
  const tokenHash = await hashSessionToken(rawToken, env.SESSION_SECRET);
  const row = await env.DB.prepare(
    `SELECT u.id, u.phone, u.full_name as fullName, u.role, u.is_active as isActive,
            u.must_change_password as mustChangePassword, u.avatar_url as avatarUrl,
            u.created_at as createdAt, s.expires_at as expiresAt
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ?`
  ).bind(tokenHash).first();
  if (!row || !row.isActive) return null;
  if (new Date(row.expiresAt).getTime() < Date.now()) {
    await env.DB.prepare(`DELETE FROM sessions WHERE token_hash = ?`).bind(tokenHash).run();
    return null;
  }
  return {
    id: row.id,
    phone: row.phone,
    fullName: row.fullName,
    role: row.role,
    isActive: row.isActive,
    mustChangePassword: row.mustChangePassword,
    avatarUrl: row.avatarUrl,
    createdAt: row.createdAt
  };
}
__name(authenticateRequest, "authenticateRequest");
function requireAuth(user) {
  if (!user) {
    return errorResponse("\u064A\u062C\u0628 \u062A\u0633\u062C\u064A\u0644 \u0627\u0644\u062F\u062E\u0648\u0644 \u0623\u0648\u0644\u0627\u064B", "Authentication required", 401);
  }
  return null;
}
__name(requireAuth, "requireAuth");
function requirePermission(user, permission) {
  const authErr = requireAuth(user);
  if (authErr) return authErr;
  if (user.mustChangePassword) {
    return errorResponse(
      "\u064A\u062C\u0628 \u062A\u0639\u064A\u064A\u0646 \u0643\u0644\u0645\u0629 \u0645\u0631\u0648\u0631 \u062C\u062F\u064A\u062F\u0629 \u0642\u0628\u0644 \u0645\u062A\u0627\u0628\u0639\u0629 \u0627\u0633\u062A\u062E\u062F\u0627\u0645 \u0627\u0644\u0646\u0638\u0627\u0645",
      "Password change required before accessing resources",
      403
    );
  }
  if (!hasPermission(user.role, permission)) {
    return errorResponse("\u0644\u064A\u0633 \u0644\u062F\u064A\u0643 \u0635\u0644\u0627\u062D\u064A\u0629 \u062A\u0646\u0641\u064A\u0630 \u0647\u0630\u0627 \u0627\u0644\u0625\u062C\u0631\u0627\u0621", "Forbidden: insufficient permissions", 403);
  }
  return null;
}
__name(requirePermission, "requirePermission");
function requireAnyPermission(user, permissions) {
  const authErr = requireAuth(user);
  if (authErr) return authErr;
  if (user.mustChangePassword) {
    return errorResponse(
      "\u064A\u062C\u0628 \u062A\u0639\u064A\u064A\u0646 \u0643\u0644\u0645\u0629 \u0645\u0631\u0648\u0631 \u062C\u062F\u064A\u062F\u0629 \u0642\u0628\u0644 \u0645\u062A\u0627\u0628\u0639\u0629 \u0627\u0633\u062A\u062E\u062F\u0627\u0645 \u0627\u0644\u0646\u0638\u0627\u0645",
      "Password change required before accessing resources",
      403
    );
  }
  if (!hasAnyPermission(user.role, permissions)) {
    return errorResponse("\u0644\u064A\u0633 \u0644\u062F\u064A\u0643 \u0635\u0644\u0627\u062D\u064A\u0629 \u0627\u0644\u0648\u0635\u0648\u0644 \u0625\u0644\u0649 \u0647\u0630\u0647 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A", "Forbidden", 403);
  }
  return null;
}
__name(requireAnyPermission, "requireAnyPermission");
async function getAuthorizedStudentIdsForUser(env, user) {
  if (user.role === "principal" || user.role === "vice_admin" || user.role === "accountant" || user.role === "teacher") {
    return "all";
  }
  if (user.role === "student") {
    const row = await env.DB.prepare(`SELECT id FROM students WHERE user_id = ?`).bind(user.id).first();
    return row ? [row.id] : [];
  }
  if (user.role === "parent") {
    const rows = await env.DB.prepare(`SELECT student_id FROM parent_students WHERE parent_user_id = ?`).bind(user.id).all();
    return rows.results.map((r) => r.student_id);
  }
  return [];
}
__name(getAuthorizedStudentIdsForUser, "getAuthorizedStudentIdsForUser");

// src/lib/audit.ts
async function writeAuditLog(db, entry) {
  await db.prepare(
    `INSERT INTO audit_logs (user_id, user_name, user_role, action, entity_type, entity_id, previous_value, new_value)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(
    entry.userId ?? null,
    entry.userName,
    entry.userRole,
    entry.action,
    entry.entityType,
    entry.entityId != null ? String(entry.entityId) : null,
    entry.previousValue !== void 0 ? JSON.stringify(entry.previousValue) : null,
    entry.newValue !== void 0 ? JSON.stringify(entry.newValue) : null
  ).run();
}
__name(writeAuditLog, "writeAuditLog");

// ../shared/grading.ts
function evaluateSubjectScore(components, subjectMaxScore, subjectPassingScore) {
  if (components.length === 0) {
    return { weightedScore: 0, percentage: 0, passed: false };
  }
  const totalWeight = components.reduce((acc, c) => acc + Math.max(0, c.weightPercent), 0);
  let normalizedScore = 0;
  if (totalWeight > 0) {
    for (const comp of components) {
      const ratio = comp.maxScore > 0 ? comp.score / comp.maxScore : 0;
      normalizedScore += ratio * (comp.weightPercent / totalWeight) * subjectMaxScore;
    }
  } else {
    const sumScores = components.reduce((acc, c) => acc + c.score, 0);
    const sumMax = components.reduce((acc, c) => acc + c.maxScore, 0);
    normalizedScore = sumMax > 0 ? sumScores / sumMax * subjectMaxScore : 0;
  }
  const rounded = Math.round(normalizedScore * 100) / 100;
  const pct = subjectMaxScore > 0 ? Math.round(rounded / subjectMaxScore * 1e4) / 100 : 0;
  return {
    weightedScore: rounded,
    percentage: pct,
    passed: rounded >= subjectPassingScore
  };
}
__name(evaluateSubjectScore, "evaluateSubjectScore");
function evaluateStudentSummary(subjectResults, subjectMaxScores, conditionalThresholdCount = 2) {
  if (subjectResults.length === 0) {
    return {
      totalScore: 0,
      maxPossibleTotal: 0,
      average: 0,
      passedSubjectsCount: 0,
      failedSubjectsCount: 0,
      overallStatus: "failed"
    };
  }
  const totalScore = Math.round(subjectResults.reduce((s, r) => s + r.weightedScore, 0) * 100) / 100;
  const maxPossibleTotal = subjectMaxScores.reduce((s, m) => s + m, 0);
  const average = maxPossibleTotal > 0 ? Math.round(totalScore / maxPossibleTotal * 1e4) / 100 : 0;
  const passedSubjectsCount = subjectResults.filter((r) => r.passed).length;
  const failedSubjectsCount = subjectResults.length - passedSubjectsCount;
  let overallStatus = "passed";
  if (failedSubjectsCount === 0) {
    overallStatus = "passed";
  } else if (failedSubjectsCount <= conditionalThresholdCount) {
    overallStatus = "conditional";
  } else {
    overallStatus = "failed";
  }
  return {
    totalScore,
    maxPossibleTotal,
    average,
    passedSubjectsCount,
    failedSubjectsCount,
    overallStatus
  };
}
__name(evaluateStudentSummary, "evaluateStudentSummary");

// src/lib/notifications.ts
async function createNotification(db, params) {
  await db.prepare(
    `INSERT INTO notifications (user_id, category, title, body, related_type, related_id)
       VALUES (?, ?, ?, ?, ?, ?)`
  ).bind(
    params.userId,
    params.category,
    params.title,
    params.body,
    params.relatedType ?? null,
    params.relatedId ?? null
  ).run();
}
__name(createNotification, "createNotification");
async function notifyStudentAndParents(db, studentId, category, title, body, relatedType, relatedId) {
  const student = await db.prepare(`SELECT user_id FROM students WHERE id = ?`).bind(studentId).first();
  if (student?.user_id) {
    await createNotification(db, {
      userId: student.user_id,
      category,
      title,
      body,
      relatedType,
      relatedId
    });
  }
  const parents = await db.prepare(`SELECT parent_user_id FROM parent_students WHERE student_id = ?`).bind(studentId).all();
  for (const p of parents.results) {
    await createNotification(db, {
      userId: p.parent_user_id,
      category,
      title,
      body,
      relatedType,
      relatedId
    });
  }
}
__name(notifyStudentAndParents, "notifyStudentAndParents");

// src/routes/academics.ts
async function handleAcademicRoutes(request, url, ctx) {
  const { env, user } = ctx;
  const path = url.pathname;
  const method = request.method;
  if (path === "/api/attendance" && method === "GET") {
    const err = requireAuth(user);
    if (err) return err;
    const sectionId = url.searchParams.get("sectionId");
    const date = url.searchParams.get("date");
    const month = url.searchParams.get("month");
    const studentIdParam = url.searchParams.get("studentId");
    const yearId = Number(url.searchParams.get("academicYearId") || 1);
    const authorizedIds = await getAuthorizedStudentIdsForUser(env, user);
    if (Array.isArray(authorizedIds) && authorizedIds.length === 0) {
      return jsonResponse({ records: [] });
    }
    let sql = `
      SELECT ar.id, ar.student_id as studentId, s.full_name as studentName, s.school_code as schoolCode,
             ar.academic_year_id as academicYearId, ar.section_id as sectionId,
             ar.subject_id as subjectId, ar.period_number as periodNumber,
             ar.attendance_date as attendanceDate, ar.status, ar.notes,
             ar.recorded_by as recordedBy, u.full_name as recordedByName, ar.updated_at as updatedAt
      FROM attendance_records ar
      JOIN students s ON s.id = ar.student_id
      JOIN users u ON u.id = ar.recorded_by
      WHERE ar.academic_year_id = ?
    `;
    const bindings = [yearId];
    if (Array.isArray(authorizedIds)) {
      sql += ` AND ar.student_id IN (${authorizedIds.map(() => "?").join(",")})`;
      bindings.push(...authorizedIds);
    }
    if (sectionId) {
      sql += ` AND ar.section_id = ?`;
      bindings.push(Number(sectionId));
    }
    if (studentIdParam) {
      sql += ` AND ar.student_id = ?`;
      bindings.push(Number(studentIdParam));
    }
    if (date) {
      sql += ` AND ar.attendance_date = ?`;
      bindings.push(date);
    } else if (month) {
      sql += ` AND ar.attendance_date LIKE ?`;
      bindings.push(`${month}%`);
    }
    sql += ` ORDER BY ar.attendance_date DESC, s.full_name ASC`;
    const rows = await env.DB.prepare(sql).bind(...bindings).all();
    return jsonResponse({ records: rows.results });
  }
  if (path === "/api/attendance/bulk" && method === "POST") {
    const err = requirePermission(user, "attendance.mark");
    if (err) return err;
    const body = await request.json().catch(() => null);
    if (!body?.academicYearId || !body?.sectionId || !body?.attendanceDate || !Array.isArray(body.entries)) {
      return errorResponse("\u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u062D\u0636\u0648\u0631 \u063A\u064A\u0631 \u0645\u0643\u062A\u0645\u0644\u0629", "Attendance payload incomplete", 400);
    }
    const period = body.periodNumber ?? 0;
    for (const item of body.entries) {
      const existing = await env.DB.prepare(
        `SELECT id, status, recorded_by FROM attendance_records
         WHERE student_id = ? AND attendance_date = ? AND section_id = ? AND period_number = ?`
      ).bind(item.studentId, body.attendanceDate, body.sectionId, period).first();
      if (existing) {
        if (existing.recorded_by !== user.id && user.role === "teacher") {
          return errorResponse(
            "\u0644\u0627 \u064A\u0645\u0643\u0646 \u0644\u0644\u0645\u062F\u0631\u0633 \u062A\u0639\u062F\u064A\u0644 \u0633\u062C\u0644 \u062D\u0636\u0648\u0631 \u0645\u0633\u062C\u0644 \u0645\u0646 \u0645\u0648\u0638\u0641 \u0622\u062E\u0631 \u062F\u0648\u0646 \u0635\u0644\u0627\u062D\u064A\u0629 \u0625\u062F\u0627\u0631\u064A\u0629",
            "Teachers cannot edit attendance recorded by another staff member",
            403
          );
        }
        if (existing.status !== item.status) {
          await env.DB.prepare(
            `UPDATE attendance_records SET status = ?, notes = ?, subject_id = ?, recorded_by = ?, updated_at = datetime('now')
             WHERE id = ?`
          ).bind(item.status, item.notes ?? "", body.subjectId ?? null, user.id, existing.id).run();
          await env.DB.prepare(
            `INSERT INTO attendance_logs (attendance_id, previous_status, new_status, changed_by, reason)
             VALUES (?, ?, ?, ?, ?)`
          ).bind(existing.id, existing.status, item.status, user.id, item.notes ?? "\u062A\u0639\u062F\u064A\u0644 \u0627\u0644\u062D\u0636\u0648\u0631").run();
        }
      } else {
        const ins = await env.DB.prepare(
          `INSERT INTO attendance_records (student_id, academic_year_id, section_id, subject_id, period_number, attendance_date, status, notes, recorded_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).bind(
          item.studentId,
          body.academicYearId,
          body.sectionId,
          body.subjectId ?? null,
          period,
          body.attendanceDate,
          item.status,
          item.notes ?? "",
          user.id
        ).run();
        await env.DB.prepare(
          `INSERT INTO attendance_logs (attendance_id, previous_status, new_status, changed_by, reason)
           VALUES (?, NULL, ?, ?, '\u062A\u0633\u062C\u064A\u0644 \u0623\u0648\u0644\u064A')`
        ).bind(ins.meta.last_row_id, item.status, user.id).run();
      }
      if (item.status === "absent" || item.status === "late") {
        const studentRow = await env.DB.prepare(`SELECT full_name FROM students WHERE id = ?`).bind(item.studentId).first();
        const label = item.status === "absent" ? "\u063A\u064A\u0627\u0628" : "\u062A\u0623\u062E\u064A\u0631";
        await notifyStudentAndParents(
          env.DB,
          item.studentId,
          "attendance",
          `\u0625\u0634\u0639\u0627\u0631 ${label}: ${studentRow?.full_name ?? ""}`,
          `\u062A\u0645 \u062A\u0633\u062C\u064A\u0644 \u062D\u0627\u0644\u0629 (${label}) \u0644\u0644\u0637\u0627\u0644\u0628 \u0628\u062A\u0627\u0631\u064A\u062E ${body.attendanceDate}.`,
          "attendance",
          item.studentId
        );
      }
    }
    await writeAuditLog(env.DB, {
      userId: user.id,
      userName: user.fullName,
      userRole: user.role,
      action: "RECORD_ATTENDANCE_BULK",
      entityType: "attendance_records",
      entityId: `${body.sectionId}:${body.attendanceDate}`,
      newValue: { count: body.entries.length, date: body.attendanceDate }
    });
    return jsonResponse({ ok: true });
  }
  if (path === "/api/attendance/logs" && method === "GET") {
    const err = requirePermission(user, "attendance.view_reports");
    if (err) return err;
    const rows = await env.DB.prepare(
      `SELECT al.id, al.attendance_id as attendanceId, s.full_name as studentName,
              ar.attendance_date as attendanceDate, al.previous_status as previousStatus,
              al.new_status as newStatus, u.full_name as changedByName, al.reason, al.changed_at as changedAt
       FROM attendance_logs al
       JOIN attendance_records ar ON ar.id = al.attendance_id
       JOIN students s ON s.id = ar.student_id
       JOIN users u ON u.id = al.changed_by
       ORDER BY al.id DESC LIMIT 200`
    ).all();
    return jsonResponse({ logs: rows.results });
  }
  if (path === "/api/exam-types" && method === "GET") {
    const err = requireAuth(user);
    if (err) return err;
    const yearId = Number(url.searchParams.get("academicYearId") || 1);
    const rows = await env.DB.prepare(
      `SELECT id, academic_year_id as academicYearId, stage_id as stageId,
              name_ar as nameAr, name_en as nameEn, category,
              weight_percent as weightPercent, max_score as maxScore, is_published as isPublished
       FROM exam_types WHERE academic_year_id = ? ORDER BY id ASC`
    ).bind(yearId).all();
    return jsonResponse({ examTypes: rows.results });
  }
  if (path === "/api/exam-types" && method === "POST") {
    const err = requirePermission(user, "academics.manage_structure");
    if (err) return err;
    const body = await request.json().catch(() => null);
    if (!body?.academicYearId || !body?.nameAr?.trim() || !body?.category) {
      return errorResponse("\u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u0627\u0645\u062A\u062D\u0627\u0646 \u063A\u064A\u0631 \u0645\u0643\u062A\u0645\u0644\u0629", "Exam type fields required", 400);
    }
    const res = await env.DB.prepare(
      `INSERT INTO exam_types (academic_year_id, stage_id, name_ar, name_en, category, weight_percent, max_score)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      body.academicYearId,
      body.stageId ?? null,
      body.nameAr.trim(),
      body.nameEn?.trim() || body.nameAr.trim(),
      body.category,
      body.weightPercent ?? 25,
      body.maxScore ?? 100
    ).run();
    return jsonResponse({ id: res.meta.last_row_id }, 201);
  }
  const examTypeUpdateMatch = path.match(/^\/api\/exam-types\/(\d+)$/);
  if (examTypeUpdateMatch && method === "PUT") {
    const err = requirePermission(user, "academics.manage_structure");
    if (err) return err;
    const id = Number(examTypeUpdateMatch[1]);
    const body = await request.json().catch(() => null);
    await env.DB.prepare(
      `UPDATE exam_types SET
        weight_percent = COALESCE(?, weight_percent),
        max_score = COALESCE(?, max_score),
        name_ar = COALESCE(?, name_ar)
       WHERE id = ?`
    ).bind(body?.weightPercent ?? null, body?.maxScore ?? null, body?.nameAr ?? null, id).run();
    return jsonResponse({ ok: true });
  }
  if (path === "/api/grades-sheet" && method === "GET") {
    const err = requireAuth(user);
    if (err) return err;
    const yearId = Number(url.searchParams.get("academicYearId") || 1);
    const sectionId = url.searchParams.get("sectionId");
    const subjectId = url.searchParams.get("subjectId");
    const examTypeId = url.searchParams.get("examTypeId");
    const studentId = url.searchParams.get("studentId");
    const authorizedIds = await getAuthorizedStudentIdsForUser(env, user);
    if (Array.isArray(authorizedIds) && authorizedIds.length === 0) {
      return jsonResponse({ grades: [] });
    }
    let sql = `
      SELECT sg.id, sg.student_id as studentId, s.full_name as studentName, s.school_code as schoolCode,
             sg.academic_year_id as academicYearId, sg.subject_id as subjectId, sub.name_ar as subjectNameAr,
             sg.exam_type_id as examTypeId, et.name_ar as examNameAr,
             sg.score, sg.max_score as maxScore, sg.passing_score as passingScore,
             sg.is_approved as isApproved, sg.approved_by as approvedBy,
             sg.recorded_by as recordedBy, sg.notes, sg.updated_at as updatedAt
      FROM student_grades sg
      JOIN students s ON s.id = sg.student_id
      JOIN student_academic_records sar ON sar.student_id = s.id AND sar.academic_year_id = sg.academic_year_id
      JOIN subjects sub ON sub.id = sg.subject_id
      JOIN exam_types et ON et.id = sg.exam_type_id
      WHERE sg.academic_year_id = ?
    `;
    const bindings = [yearId];
    if (user.role === "student" || user.role === "parent") {
      sql += ` AND sg.is_approved = 1`;
    }
    if (Array.isArray(authorizedIds)) {
      sql += ` AND sg.student_id IN (${authorizedIds.map(() => "?").join(",")})`;
      bindings.push(...authorizedIds);
    }
    if (sectionId) {
      sql += ` AND sar.section_id = ?`;
      bindings.push(Number(sectionId));
    }
    if (subjectId) {
      sql += ` AND sg.subject_id = ?`;
      bindings.push(Number(subjectId));
    }
    if (examTypeId) {
      sql += ` AND sg.exam_type_id = ?`;
      bindings.push(Number(examTypeId));
    }
    if (studentId) {
      sql += ` AND sg.student_id = ?`;
      bindings.push(Number(studentId));
    }
    sql += ` ORDER BY s.full_name ASC, sg.subject_id ASC, sg.exam_type_id ASC`;
    const rows = await env.DB.prepare(sql).bind(...bindings).all();
    return jsonResponse({ grades: rows.results });
  }
  if (path === "/api/grades-sheet/bulk" && method === "POST") {
    const err = requirePermission(user, "grades.enter");
    if (err) return err;
    const body = await request.json().catch(() => null);
    if (!body?.academicYearId || !body?.subjectId || !body?.examTypeId || !Array.isArray(body.entries)) {
      return errorResponse("\u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u062F\u0631\u062C\u0627\u062A \u063A\u064A\u0631 \u0645\u0643\u062A\u0645\u0644\u0629", "Grades payload incomplete", 400);
    }
    const subject = await env.DB.prepare(`SELECT max_score, passing_score FROM subjects WHERE id = ?`).bind(body.subjectId).first();
    const examType = await env.DB.prepare(`SELECT max_score FROM exam_types WHERE id = ?`).bind(body.examTypeId).first();
    const maxScore = examType?.max_score ?? subject?.max_score ?? 100;
    const passingScore = Math.round((subject?.passing_score ?? 50) / (subject?.max_score ?? 100) * maxScore * 100) / 100;
    for (const item of body.entries) {
      const score = Number(item.score);
      if (Number.isNaN(score) || score < 0 || score > maxScore) {
        return errorResponse(
          `\u0627\u0644\u062F\u0631\u062C\u0629 \u064A\u062C\u0628 \u0623\u0646 \u062A\u0643\u0648\u0646 \u0628\u064A\u0646 0 \u0648 ${maxScore}`,
          `Score must be between 0 and ${maxScore}`,
          400
        );
      }
      const existing = await env.DB.prepare(
        `SELECT id, is_approved FROM student_grades
         WHERE student_id = ? AND academic_year_id = ? AND subject_id = ? AND exam_type_id = ?`
      ).bind(item.studentId, body.academicYearId, body.subjectId, body.examTypeId).first();
      if (existing) {
        if (existing.is_approved && user.role === "teacher") {
          return errorResponse(
            "\u0644\u0627 \u064A\u0645\u0643\u0646 \u0644\u0644\u0645\u062F\u0631\u0633 \u062A\u0639\u062F\u064A\u0644 \u062F\u0631\u062C\u0629 \u0645\u0639\u062A\u0645\u062F\u0629 \u0645\u0646 \u0627\u0644\u0625\u062F\u0627\u0631\u0629",
            "Teachers cannot modify approved grades",
            403
          );
        }
        await env.DB.prepare(
          `UPDATE student_grades SET score = ?, max_score = ?, passing_score = ?, notes = ?, recorded_by = ?, updated_at = datetime('now')
           WHERE id = ?`
        ).bind(score, maxScore, passingScore, item.notes ?? "", user.id, existing.id).run();
      } else {
        await env.DB.prepare(
          `INSERT INTO student_grades (student_id, academic_year_id, subject_id, exam_type_id, score, max_score, passing_score, is_approved, recorded_by, notes)
           VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`
        ).bind(
          item.studentId,
          body.academicYearId,
          body.subjectId,
          body.examTypeId,
          score,
          maxScore,
          passingScore,
          user.id,
          item.notes ?? ""
        ).run();
      }
    }
    await writeAuditLog(env.DB, {
      userId: user.id,
      userName: user.fullName,
      userRole: user.role,
      action: "SAVE_GRADES_BULK",
      entityType: "student_grades",
      entityId: `${body.subjectId}:${body.examTypeId}`,
      newValue: { count: body.entries.length }
    });
    return jsonResponse({ ok: true });
  }
  if (path === "/api/grades-sheet/approve" && method === "POST") {
    const err = requirePermission(user, "grades.approve");
    if (err) return err;
    const body = await request.json().catch(() => null);
    if (!body?.academicYearId) {
      return errorResponse("\u0627\u0644\u0633\u0646\u0629 \u0627\u0644\u062F\u0631\u0627\u0633\u064A\u0629 \u0645\u0637\u0644\u0648\u0628\u0629", "Academic year required", 400);
    }
    const approveFlag = body.approve !== false ? 1 : 0;
    let sql = `UPDATE student_grades SET is_approved = ?, approved_by = ?, updated_at = datetime('now')
               WHERE academic_year_id = ?`;
    const bindings = [approveFlag, approveFlag ? user.id : null, body.academicYearId];
    if (body.examTypeId) {
      sql += ` AND exam_type_id = ?`;
      bindings.push(body.examTypeId);
    }
    if (body.sectionId) {
      sql += ` AND student_id IN (SELECT student_id FROM student_academic_records WHERE academic_year_id = ? AND section_id = ?)`;
      bindings.push(body.academicYearId, body.sectionId);
    }
    await env.DB.prepare(sql).bind(...bindings).run();
    if (approveFlag === 1) {
      let stuSql = `SELECT DISTINCT student_id FROM student_academic_records WHERE academic_year_id = ?`;
      const stuBind = [body.academicYearId];
      if (body.sectionId) {
        stuSql += ` AND section_id = ?`;
        stuBind.push(body.sectionId);
      }
      const students = await env.DB.prepare(stuSql).bind(...stuBind).all();
      for (const s of students.results) {
        await notifyStudentAndParents(
          env.DB,
          s.student_id,
          "grades",
          "\u0625\u0639\u0644\u0627\u0646 \u0648\u0627\u0639\u062A\u0645\u0627\u062F \u0627\u0644\u0646\u062A\u0627\u0626\u062C \u0627\u0644\u062F\u0631\u0627\u0633\u064A\u0629",
          "\u062A\u0645 \u0627\u0639\u062A\u0645\u0627\u062F \u062F\u0631\u062C\u0627\u062A \u0627\u0644\u0627\u0645\u062A\u062D\u0627\u0646\u0627\u062A \u0645\u0646 \u0642\u0628\u0644 \u0625\u062F\u0627\u0631\u0629 \u0627\u0644\u0645\u062F\u0631\u0633\u0629 \u0648\u064A\u0645\u0643\u0646\u0643\u0645 \u0627\u0644\u0627\u0637\u0644\u0627\u0639 \u0639\u0644\u064A\u0647\u0627 \u0627\u0644\u0622\u0646.",
          "grades",
          s.student_id
        );
      }
    }
    await writeAuditLog(env.DB, {
      userId: user.id,
      userName: user.fullName,
      userRole: user.role,
      action: approveFlag ? "APPROVE_GRADES" : "UNAPPROVE_GRADES",
      entityType: "student_grades",
      entityId: String(body.sectionId ?? "all"),
      newValue: body
    });
    return jsonResponse({ ok: true });
  }
  const transcriptMatch = path.match(/^\/api\/student-transcript\/(\d+)$/);
  if (transcriptMatch && method === "GET") {
    const err = requireAuth(user);
    if (err) return err;
    const studentId = Number(transcriptMatch[1]);
    const yearId = Number(url.searchParams.get("academicYearId") || 1);
    const authorizedIds = await getAuthorizedStudentIdsForUser(env, user);
    if (Array.isArray(authorizedIds) && !authorizedIds.includes(studentId)) {
      return errorResponse("\u063A\u064A\u0631 \u0645\u0635\u0631\u062D \u0628\u0639\u0631\u0636 \u0643\u0634\u0641 \u062F\u0631\u062C\u0627\u062A \u0647\u0630\u0627 \u0627\u0644\u0637\u0627\u0644\u0628", "Forbidden", 403);
    }
    const record = await env.DB.prepare(
      `SELECT s.id, s.school_code as schoolCode, s.full_name as fullName,
              ay.name as academicYearName, st.name_ar as stageNameAr,
              g.id as gradeId, g.name_ar as gradeNameAr, sec.name as sectionName
       FROM students s
       JOIN student_academic_records sar ON sar.student_id = s.id AND sar.academic_year_id = ?
       JOIN academic_years ay ON ay.id = sar.academic_year_id
       JOIN stages st ON st.id = sar.stage_id
       JOIN grades g ON g.id = sar.grade_id
       JOIN sections sec ON sec.id = sar.section_id
       WHERE s.id = ?`
    ).bind(yearId, studentId).first();
    if (!record) return errorResponse("\u0627\u0644\u0633\u062C\u0644 \u0627\u0644\u062F\u0631\u0627\u0633\u064A \u0644\u0644\u0637\u0627\u0644\u0628 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F", "Student record not found", 404);
    const subjects = await env.DB.prepare(
      `SELECT id, name_ar as nameAr, name_en as nameEn, max_score as maxScore, passing_score as passingScore
       FROM subjects WHERE grade_id = ? AND is_active = 1 ORDER BY id ASC`
    ).bind(record.gradeId).all();
    const onlyApproved = user.role === "student" || user.role === "parent";
    const rawGrades = await env.DB.prepare(
      `SELECT sg.subject_id as subjectId, sg.exam_type_id as examTypeId, et.name_ar as examNameAr,
              et.weight_percent as weightPercent, sg.score, sg.max_score as maxScore, sg.is_approved as isApproved
       FROM student_grades sg
       JOIN exam_types et ON et.id = sg.exam_type_id
       WHERE sg.student_id = ? AND sg.academic_year_id = ? ${onlyApproved ? "AND sg.is_approved = 1" : ""}`
    ).bind(studentId, yearId).all();
    const subjectRows = subjects.results.map((sub) => {
      const comps = rawGrades.results.filter((g) => g.subjectId === sub.id);
      const evalResult = evaluateSubjectScore(
        comps.map((c) => ({ score: c.score, maxScore: c.maxScore, weightPercent: c.weightPercent })),
        sub.maxScore,
        sub.passingScore
      );
      return {
        subjectId: sub.id,
        subjectNameAr: sub.nameAr,
        subjectNameEn: sub.nameEn,
        maxScore: sub.maxScore,
        passingScore: sub.passingScore,
        exams: comps,
        ...evalResult
      };
    });
    const summary = evaluateStudentSummary(
      subjectRows.map((r) => ({ weightedScore: r.weightedScore, percentage: r.percentage, passed: r.passed })),
      subjectRows.map((r) => r.maxScore)
    );
    return jsonResponse({ student: record, subjects: subjectRows, summary });
  }
  if (path === "/api/homeworks" && method === "GET") {
    const err = requireAuth(user);
    if (err) return err;
    const yearId = Number(url.searchParams.get("academicYearId") || 1);
    const sectionId = url.searchParams.get("sectionId");
    let sql = `
      SELECT h.id, h.academic_year_id as academicYearId, h.section_id as sectionId,
             h.subject_id as subjectId, h.teacher_id as teacherId, h.title, h.details,
             h.due_date as dueDate, h.attachment_url as attachmentUrl, h.attachment_name as attachmentName,
             sec.name as sectionName, g.name_ar as gradeNameAr, sub.name_ar as subjectNameAr,
             u.full_name as teacherName, h.created_at as createdAt
      FROM homeworks h
      JOIN sections sec ON sec.id = h.section_id
      JOIN grades g ON g.id = sec.grade_id
      JOIN subjects sub ON sub.id = h.subject_id
      JOIN users u ON u.id = h.teacher_id
      WHERE h.academic_year_id = ?
    `;
    const bindings = [yearId];
    if (user.role === "student" || user.role === "parent") {
      const authorizedIds = await getAuthorizedStudentIdsForUser(env, user);
      if (!Array.isArray(authorizedIds) || authorizedIds.length === 0) {
        return jsonResponse({ homeworks: [] });
      }
      sql += ` AND h.section_id IN (
        SELECT section_id FROM student_academic_records
        WHERE academic_year_id = ? AND student_id IN (${authorizedIds.map(() => "?").join(",")})
      )`;
      bindings.push(yearId, ...authorizedIds);
    } else if (sectionId) {
      sql += ` AND h.section_id = ?`;
      bindings.push(Number(sectionId));
    }
    sql += ` ORDER BY h.id DESC`;
    const rows = await env.DB.prepare(sql).bind(...bindings).all();
    return jsonResponse({ homeworks: rows.results });
  }
  if (path === "/api/homeworks" && method === "POST") {
    const err = requirePermission(user, "homework.manage");
    if (err) return err;
    const body = await request.json().catch(() => null);
    if (!body?.academicYearId || !body?.sectionId || !body?.subjectId || !body?.title?.trim() || !body?.dueDate) {
      return errorResponse("\u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u0648\u0627\u062C\u0628 \u063A\u064A\u0631 \u0645\u0643\u062A\u0645\u0644\u0629", "Homework fields required", 400);
    }
    const res = await env.DB.prepare(
      `INSERT INTO homeworks (academic_year_id, section_id, subject_id, teacher_id, title, details, due_date, attachment_url, attachment_name)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      body.academicYearId,
      body.sectionId,
      body.subjectId,
      user.id,
      body.title.trim(),
      body.details?.trim() ?? "",
      body.dueDate,
      body.attachmentUrl ?? null,
      body.attachmentName ?? null
    ).run();
    const stuRows = await env.DB.prepare(
      `SELECT student_id FROM student_academic_records WHERE academic_year_id = ? AND section_id = ?`
    ).bind(body.academicYearId, body.sectionId).all();
    for (const s of stuRows.results) {
      await notifyStudentAndParents(
        env.DB,
        s.student_id,
        "homework",
        `\u0648\u0627\u062C\u0628 \u0645\u062F\u0631\u0633\u064A \u062C\u062F\u064A\u062F: ${body.title.trim()}`,
        `\u0645\u0648\u0639\u062F \u0627\u0644\u062A\u0633\u0644\u064A\u0645: ${body.dueDate}`,
        "homework",
        res.meta.last_row_id
      );
    }
    return jsonResponse({ id: res.meta.last_row_id }, 201);
  }
  if (path === "/api/timetables" && method === "GET") {
    const err = requireAuth(user);
    if (err) return err;
    const yearId = Number(url.searchParams.get("academicYearId") || 1);
    const sectionId = url.searchParams.get("sectionId");
    let sql = `
      SELECT tt.id, tt.academic_year_id as academicYearId, tt.section_id as sectionId,
             tt.subject_id as subjectId, tt.teacher_user_id as teacherUserId,
             tt.day_of_week as dayOfWeek, tt.period_number as periodNumber,
             tt.start_time as startTime, tt.end_time as endTime, tt.room_name as roomName,
             sec.name as sectionName, g.name_ar as gradeNameAr,
             sub.name_ar as subjectNameAr, u.full_name as teacherName
      FROM timetable_slots tt
      JOIN sections sec ON sec.id = tt.section_id
      JOIN grades g ON g.id = sec.grade_id
      JOIN subjects sub ON sub.id = tt.subject_id
      JOIN users u ON u.id = tt.teacher_user_id
      WHERE tt.academic_year_id = ?
    `;
    const bindings = [yearId];
    if (user.role === "teacher") {
      sql += ` AND tt.teacher_user_id = ?`;
      bindings.push(user.id);
    } else if (user.role === "student" || user.role === "parent") {
      const authorizedIds = await getAuthorizedStudentIdsForUser(env, user);
      if (!Array.isArray(authorizedIds) || authorizedIds.length === 0) {
        return jsonResponse({ slots: [] });
      }
      sql += ` AND tt.section_id IN (
        SELECT section_id FROM student_academic_records
        WHERE academic_year_id = ? AND student_id IN (${authorizedIds.map(() => "?").join(",")})
      )`;
      bindings.push(yearId, ...authorizedIds);
    } else if (sectionId) {
      sql += ` AND tt.section_id = ?`;
      bindings.push(Number(sectionId));
    }
    sql += ` ORDER BY tt.day_of_week ASC, tt.period_number ASC`;
    const rows = await env.DB.prepare(sql).bind(...bindings).all();
    return jsonResponse({ slots: rows.results });
  }
  if (path === "/api/timetables" && method === "POST") {
    const err = requirePermission(user, "schedules.manage");
    if (err) return err;
    const body = await request.json().catch(() => null);
    if (!body?.academicYearId || !body?.sectionId || !body?.subjectId || !body?.teacherUserId || body.dayOfWeek === void 0 || !body.periodNumber || !body.startTime || !body.endTime) {
      return errorResponse("\u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u062D\u0635\u0629 \u063A\u064A\u0631 \u0645\u0643\u062A\u0645\u0644\u0629", "Timetable slot fields required", 400);
    }
    const secConflict = await env.DB.prepare(
      `SELECT id FROM timetable_slots WHERE academic_year_id = ? AND section_id = ? AND day_of_week = ? AND period_number = ?`
    ).bind(body.academicYearId, body.sectionId, body.dayOfWeek, body.periodNumber).first();
    if (secConflict) {
      return errorResponse(
        "\u062A\u0639\u0627\u0631\u0636 \u0641\u064A \u0627\u0644\u062C\u062F\u0648\u0644: \u0647\u0630\u0647 \u0627\u0644\u0634\u0639\u0628\u0629 \u0644\u062F\u064A\u0647\u0627 \u062D\u0635\u0629 \u0645\u0633\u062C\u0644\u0629 \u0628\u0627\u0644\u0641\u0639\u0644 \u0641\u064A \u0647\u0630\u0627 \u0627\u0644\u064A\u0648\u0645 \u0648\u0647\u0630\u0647 \u0627\u0644\u062D\u0635\u0629",
        "Section already has a class in this day/period",
        409
      );
    }
    const teacherConflict = await env.DB.prepare(
      `SELECT sec.name as sectionName, g.name_ar as gradeNameAr
       FROM timetable_slots tt
       JOIN sections sec ON sec.id = tt.section_id
       JOIN grades g ON g.id = sec.grade_id
       WHERE tt.academic_year_id = ? AND tt.teacher_user_id = ? AND tt.day_of_week = ? AND tt.period_number = ?`
    ).bind(body.academicYearId, body.teacherUserId, body.dayOfWeek, body.periodNumber).first();
    if (teacherConflict) {
      return errorResponse(
        `\u062A\u0639\u0627\u0631\u0636 \u0644\u0644\u0645\u062F\u0631\u0633: \u0627\u0644\u0645\u062F\u0631\u0633 \u0645\u0643\u0644\u0641 \u0628\u062D\u0635\u0629 \u0623\u062E\u0631\u0649 \u0641\u064A (${teacherConflict.gradeNameAr} - ${teacherConflict.sectionName}) \u0628\u0646\u0641\u0633 \u0627\u0644\u062A\u0648\u0642\u064A\u062A`,
        "Teacher double-booking conflict",
        409
      );
    }
    if (body.roomName?.trim()) {
      const roomConflict = await env.DB.prepare(
        `SELECT id FROM timetable_slots WHERE academic_year_id = ? AND room_name = ? AND day_of_week = ? AND period_number = ?`
      ).bind(body.academicYearId, body.roomName.trim(), body.dayOfWeek, body.periodNumber).first();
      if (roomConflict) {
        return errorResponse(
          `\u062A\u0639\u0627\u0631\u0636 \u0641\u064A \u0627\u0644\u0642\u0627\u0639\u0629: \u0627\u0644\u0642\u0627\u0639\u0629 (${body.roomName.trim()}) \u0645\u062D\u062C\u0648\u0632\u0629 \u0644\u062D\u0635\u0629 \u0623\u062E\u0631\u0649 \u0641\u064A \u0646\u0641\u0633 \u0627\u0644\u062A\u0648\u0642\u064A\u062A`,
          "Room double-booking conflict",
          409
        );
      }
    }
    const res = await env.DB.prepare(
      `INSERT INTO timetable_slots (academic_year_id, section_id, subject_id, teacher_user_id, day_of_week, period_number, start_time, end_time, room_name)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      body.academicYearId,
      body.sectionId,
      body.subjectId,
      body.teacherUserId,
      body.dayOfWeek,
      body.periodNumber,
      body.startTime,
      body.endTime,
      body.roomName?.trim() ?? ""
    ).run();
    return jsonResponse({ id: res.meta.last_row_id }, 201);
  }
  const ttDelMatch = path.match(/^\/api\/timetables\/(\d+)$/);
  if (ttDelMatch && method === "DELETE") {
    const err = requirePermission(user, "schedules.manage");
    if (err) return err;
    await env.DB.prepare(`DELETE FROM timetable_slots WHERE id = ?`).bind(Number(ttDelMatch[1])).run();
    return jsonResponse({ ok: true });
  }
  if (path === "/api/exam-schedules" && method === "GET") {
    const err = requireAuth(user);
    if (err) return err;
    const yearId = Number(url.searchParams.get("academicYearId") || 1);
    const onlyPublished = user.role === "student" || user.role === "parent";
    const rows = await env.DB.prepare(
      `SELECT es.id, es.academic_year_id as academicYearId, es.stage_id as stageId,
              es.grade_id as gradeId, es.section_id as sectionId, es.subject_id as subjectId,
              es.exam_type_id as examTypeId, es.exam_date as examDate,
              es.start_time as startTime, es.end_time as endTime, es.is_published as isPublished,
              g.name_ar as gradeNameAr, sec.name as sectionName,
              sub.name_ar as subjectNameAr, et.name_ar as examNameAr
       FROM exam_schedules es
       JOIN grades g ON g.id = es.grade_id
       LEFT JOIN sections sec ON sec.id = es.section_id
       JOIN subjects sub ON sub.id = es.subject_id
       JOIN exam_types et ON et.id = es.exam_type_id
       WHERE es.academic_year_id = ? ${onlyPublished ? "AND es.is_published = 1" : ""}
       ORDER BY es.exam_date ASC, es.start_time ASC`
    ).bind(yearId).all();
    return jsonResponse({ schedules: rows.results });
  }
  if (path === "/api/exam-schedules" && method === "POST") {
    const err = requirePermission(user, "schedules.manage");
    if (err) return err;
    const body = await request.json().catch(() => null);
    if (!body?.academicYearId || !body?.stageId || !body?.gradeId || !body?.subjectId || !body?.examTypeId || !body?.examDate) {
      return errorResponse("\u0628\u064A\u0627\u0646\u0627\u062A \u062C\u062F\u0648\u0644 \u0627\u0644\u0627\u0645\u062A\u062D\u0627\u0646 \u063A\u064A\u0631 \u0645\u0643\u062A\u0645\u0644\u0629", "Exam schedule fields required", 400);
    }
    const res = await env.DB.prepare(
      `INSERT INTO exam_schedules (academic_year_id, stage_id, grade_id, section_id, subject_id, exam_type_id, exam_date, start_time, end_time, is_published)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`
    ).bind(
      body.academicYearId,
      body.stageId,
      body.gradeId,
      body.sectionId ?? null,
      body.subjectId,
      body.examTypeId,
      body.examDate,
      body.startTime ?? "08:30",
      body.endTime ?? "10:30"
    ).run();
    return jsonResponse({ id: res.meta.last_row_id }, 201);
  }
  if (path === "/api/exam-schedules/publish" && method === "POST") {
    const err = requirePermission(user, "schedules.manage");
    if (err) return err;
    const body = await request.json().catch(() => null);
    if (!body?.academicYearId) return errorResponse("\u0627\u0644\u0633\u0646\u0629 \u0627\u0644\u062F\u0631\u0627\u0633\u064A\u0629 \u0645\u0637\u0644\u0648\u0628\u0629", "Academic year required", 400);
    let sql = `UPDATE exam_schedules SET is_published = 1 WHERE academic_year_id = ?`;
    const bind = [body.academicYearId];
    if (body.gradeId) {
      sql += ` AND grade_id = ?`;
      bind.push(body.gradeId);
    }
    await env.DB.prepare(sql).bind(...bind).run();
    let stuSql = `SELECT DISTINCT student_id FROM student_academic_records WHERE academic_year_id = ?`;
    const stuBind = [body.academicYearId];
    if (body.gradeId) {
      stuSql += ` AND grade_id = ?`;
      stuBind.push(body.gradeId);
    }
    const students = await env.DB.prepare(stuSql).bind(...stuBind).all();
    for (const s of students.results) {
      await notifyStudentAndParents(
        env.DB,
        s.student_id,
        "exams",
        "\u0646\u0634\u0631 \u062C\u062F\u0648\u0644 \u0627\u0644\u0627\u0645\u062A\u062D\u0627\u0646\u0627\u062A \u0627\u0644\u0631\u0633\u0645\u064A",
        "\u062A\u0645 \u0627\u0639\u062A\u0645\u0627\u062F \u0648\u0646\u0634\u0631 \u062C\u062F\u0648\u0644 \u0627\u0644\u0627\u0645\u062A\u062D\u0627\u0646\u0627\u062A\u060C \u064A\u0631\u062C\u0649 \u0645\u0631\u0627\u062C\u0639\u0629 \u0627\u0644\u0645\u0648\u0627\u0639\u064A\u062F \u0641\u064A \u0627\u0644\u062A\u0637\u0628\u064A\u0642.",
        "exam_schedules"
      );
    }
    return jsonResponse({ ok: true });
  }
  if (path === "/api/behavior" && method === "GET") {
    const err = requireAuth(user);
    if (err) return err;
    const yearId = Number(url.searchParams.get("academicYearId") || 1);
    const authorizedIds = await getAuthorizedStudentIdsForUser(env, user);
    if (Array.isArray(authorizedIds) && authorizedIds.length === 0) {
      return jsonResponse({ records: [] });
    }
    let sql = `
      SELECT b.id, b.student_id as studentId, s.full_name as studentName, s.school_code as schoolCode,
             b.academic_year_id as academicYearId, b.record_type as recordType,
             b.title, b.description, b.action_taken as actionTaken,
             b.incident_date as incidentDate, b.notify_parent as notifyParent,
             b.recorded_by as recordedBy, u.full_name as recordedByName, b.created_at as createdAt
      FROM behavior_records b
      JOIN students s ON s.id = b.student_id
      JOIN users u ON u.id = b.recorded_by
      WHERE b.academic_year_id = ?
    `;
    const bindings = [yearId];
    if (Array.isArray(authorizedIds)) {
      sql += ` AND b.student_id IN (${authorizedIds.map(() => "?").join(",")})`;
      bindings.push(...authorizedIds);
      if (user.role === "parent") {
        sql += ` AND b.notify_parent = 1`;
      }
    }
    sql += ` ORDER BY b.id DESC`;
    const rows = await env.DB.prepare(sql).bind(...bindings).all();
    return jsonResponse({ records: rows.results });
  }
  if (path === "/api/behavior" && method === "POST") {
    const err = requirePermission(user, "behavior.manage");
    if (err) return err;
    const body = await request.json().catch(() => null);
    if (!body?.studentId || !body?.academicYearId || !body?.title?.trim()) {
      return errorResponse("\u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u0633\u0644\u0648\u0643 \u063A\u064A\u0631 \u0645\u0643\u062A\u0645\u0644\u0629", "Behavior record fields required", 400);
    }
    const notify = body.notifyParent ? 1 : 0;
    const res = await env.DB.prepare(
      `INSERT INTO behavior_records (student_id, academic_year_id, record_type, title, description, action_taken, incident_date, notify_parent, recorded_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      body.studentId,
      body.academicYearId,
      body.recordType ?? "admin_note",
      body.title.trim(),
      body.description?.trim() ?? "",
      body.actionTaken?.trim() ?? "",
      body.incidentDate || (/* @__PURE__ */ new Date()).toISOString().slice(0, 10),
      notify,
      user.id
    ).run();
    if (notify) {
      const parents = await env.DB.prepare(`SELECT parent_user_id FROM parent_students WHERE student_id = ?`).bind(body.studentId).all();
      for (const p of parents.results) {
        await createNotification(env.DB, {
          userId: p.parent_user_id,
          category: "behavior",
          title: `\u0645\u0644\u0627\u062D\u0638\u0629 \u0633\u0644\u0648\u0643\u064A\u0629 / \u0625\u062F\u0627\u0631\u064A\u0629: ${body.title.trim()}`,
          body: body.actionTaken?.trim() || body.description?.trim() || "",
          relatedType: "behavior",
          relatedId: res.meta.last_row_id
        });
      }
    }
    await writeAuditLog(env.DB, {
      userId: user.id,
      userName: user.fullName,
      userRole: user.role,
      action: "RECORD_BEHAVIOR",
      entityType: "behavior_records",
      entityId: res.meta.last_row_id,
      newValue: body
    });
    return jsonResponse({ id: res.meta.last_row_id }, 201);
  }
  return null;
}
__name(handleAcademicRoutes, "handleAcademicRoutes");

// src/lib/kv.ts
var RATE_LIMIT_WINDOW_SECONDS = 15 * 60;
var SCHOOL_CONFIG_CACHE_KEY = "cache:school_config:v1";
var SCHOOL_CONFIG_TTL_SECONDS = 300;
async function checkAuthRateLimit(env, scope, identifier, maxAttempts = 10) {
  if (!env.KV || !identifier) {
    return { blocked: false, retryAfterSeconds: 0 };
  }
  const key = `rl:${scope}:${identifier}`;
  try {
    const state = await env.KV.get(key, "json");
    if (!state || state.count < maxAttempts) {
      return { blocked: false, retryAfterSeconds: 0 };
    }
    const elapsedSec = Math.floor((Date.now() - state.firstAttemptAt) / 1e3);
    const remaining = Math.max(60, RATE_LIMIT_WINDOW_SECONDS - elapsedSec);
    return { blocked: true, retryAfterSeconds: remaining };
  } catch {
    return { blocked: false, retryAfterSeconds: 0 };
  }
}
__name(checkAuthRateLimit, "checkAuthRateLimit");
async function recordAuthFailure(env, scope, identifier) {
  if (!env.KV || !identifier) return;
  const key = `rl:${scope}:${identifier}`;
  try {
    const existing = await env.KV.get(key, "json");
    const next = existing ? { count: existing.count + 1, firstAttemptAt: existing.firstAttemptAt } : { count: 1, firstAttemptAt: Date.now() };
    await env.KV.put(key, JSON.stringify(next), { expirationTtl: RATE_LIMIT_WINDOW_SECONDS });
  } catch {
  }
}
__name(recordAuthFailure, "recordAuthFailure");
async function clearAuthFailure(env, scope, identifier) {
  if (!env.KV || !identifier) return;
  try {
    await env.KV.delete(`rl:${scope}:${identifier}`);
  } catch {
  }
}
__name(clearAuthFailure, "clearAuthFailure");
async function getCachedSchoolConfig(env) {
  if (!env.KV) return null;
  try {
    return await env.KV.get(SCHOOL_CONFIG_CACHE_KEY, "json");
  } catch {
    return null;
  }
}
__name(getCachedSchoolConfig, "getCachedSchoolConfig");
async function setCachedSchoolConfig(env, school) {
  if (!env.KV || !school) return;
  try {
    await env.KV.put(SCHOOL_CONFIG_CACHE_KEY, JSON.stringify(school), {
      expirationTtl: SCHOOL_CONFIG_TTL_SECONDS
    });
  } catch {
  }
}
__name(setCachedSchoolConfig, "setCachedSchoolConfig");
async function invalidateSchoolConfigCache(env) {
  if (!env.KV) return;
  try {
    await env.KV.delete(SCHOOL_CONFIG_CACHE_KEY);
  } catch {
  }
}
__name(invalidateSchoolConfigCache, "invalidateSchoolConfigCache");

// src/routes/auth.ts
function formatWhatsAppE164(phone) {
  let digits = phone.replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("00")) {
    digits = digits.slice(2);
  }
  if (digits.startsWith("07") && digits.length >= 10) {
    digits = `964${digits.slice(1)}`;
  } else if (digits.startsWith("7") && digits.length === 10) {
    digits = `964${digits}`;
  } else if (digits.startsWith("0")) {
    digits = `964${digits.slice(1)}`;
  }
  return digits;
}
__name(formatWhatsAppE164, "formatWhatsAppE164");
async function handleAuthRoutes(request, url, ctx) {
  const { env, user } = ctx;
  const path = url.pathname;
  const method = request.method;
  if (path === "/api/auth/bootstrap-status" && method === "GET") {
    const countRow = await env.DB.prepare(`SELECT COUNT(*) as cnt FROM users`).first();
    let school = await getCachedSchoolConfig(env);
    if (!school) {
      school = await env.DB.prepare(
        `SELECT id, school_name_ar as schoolNameAr, school_name_en as schoolNameEn,
                instance_code as instanceCode, principal_name as principalName,
                phone, email, address, city, logo_url as logoUrl, stamp_url as stampUrl,
                signature_text as signatureText, currency,
                passing_score_default as passingScoreDefault, max_score_default as maxScoreDefault,
                updated_at as updatedAt
         FROM school_config WHERE id = 1`
      ).first();
      if (school) {
        await setCachedSchoolConfig(env, school);
      }
    }
    return jsonResponse({ needsSetup: (countRow?.cnt ?? 0) === 0, school });
  }
  if (path === "/api/auth/bootstrap-admin" && method === "POST") {
    const countRow = await env.DB.prepare(`SELECT COUNT(*) as cnt FROM users`).first();
    if ((countRow?.cnt ?? 0) > 0) {
      return errorResponse("\u062A\u0645 \u062A\u0623\u0633\u064A\u0633 \u062D\u0633\u0627\u0628 \u0627\u0644\u0645\u062F\u064A\u0631 \u0645\u0633\u0628\u0642\u0627\u064B", "Principal account already initialized", 409);
    }
    const body = await request.json().catch(() => null);
    const fullName = body?.fullName?.trim() ?? "";
    const phone = body?.phone?.trim() ?? "";
    const password = body?.password ?? "";
    if (fullName.length < 3 || phone.length < 8 || password.length < 6) {
      return errorResponse(
        "\u064A\u0631\u062C\u0649 \u0625\u062F\u062E\u0627\u0644 \u0627\u0644\u0627\u0633\u0645 \u0627\u0644\u0643\u0627\u0645\u0644 \u0648\u0631\u0642\u0645 \u0627\u0644\u0647\u0627\u062A\u0641 \u0648\u0643\u0644\u0645\u0629 \u0645\u0631\u0648\u0631 \u0644\u0627 \u062A\u0642\u0644 \u0639\u0646 6 \u0623\u062D\u0631\u0641",
        "Full name, valid phone, and password (min 6 chars) are required",
        400
      );
    }
    const passwordHash = await hashPassword(password);
    const res = await env.DB.prepare(
      `INSERT INTO users (phone, full_name, role, password_hash, is_active, must_change_password)
       VALUES (?, ?, 'principal', ?, 1, 0)`
    ).bind(phone, fullName, passwordHash).run();
    await env.DB.prepare(`UPDATE school_config SET principal_name = ? WHERE id = 1`).bind(fullName).run();
    await invalidateSchoolConfigCache(env);
    const userId = res.meta.last_row_id;
    const rawToken = generateRandomToken(32);
    const tokenHash = await hashSessionToken(rawToken, env.SESSION_SECRET);
    const sessionId = generateRandomToken(16);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1e3).toISOString();
    await env.DB.prepare(
      `INSERT INTO sessions (id, user_id, token_hash, expires_at) VALUES (?, ?, ?, ?)`
    ).bind(sessionId, userId, tokenHash, expiresAt).run();
    await writeAuditLog(env.DB, {
      userId,
      userName: fullName,
      userRole: "principal",
      action: "BOOTSTRAP_PRINCIPAL",
      entityType: "users",
      entityId: userId,
      newValue: { phone, fullName, role: "principal" }
    });
    const createdUser = await env.DB.prepare(
      `SELECT id, phone, full_name as fullName, role, is_active as isActive,
              must_change_password as mustChangePassword, avatar_url as avatarUrl, created_at as createdAt
       FROM users WHERE id = ?`
    ).bind(userId).first();
    return jsonResponse({ token: rawToken, user: createdUser }, 201);
  }
  if (path === "/api/auth/login" && method === "POST") {
    const body = await request.json().catch(() => null);
    const phone = body?.phone?.trim() ?? "";
    const password = body?.password ?? "";
    if (!phone || !password) {
      return errorResponse("\u064A\u0631\u062C\u0649 \u0625\u062F\u062E\u0627\u0644 \u0631\u0642\u0645 \u0627\u0644\u0647\u0627\u062A\u0641 \u0648\u0643\u0644\u0645\u0629 \u0627\u0644\u0645\u0631\u0648\u0631", "Phone and password required", 400);
    }
    const loginRl = await checkAuthRateLimit(env, "login", phone, 10);
    if (loginRl.blocked) {
      return errorResponse(
        "\u062A\u0645 \u062A\u062C\u0627\u0648\u0632 \u0627\u0644\u062D\u062F \u0627\u0644\u0645\u0633\u0645\u0648\u062D \u0644\u0645\u062D\u0627\u0648\u0644\u0627\u062A \u0627\u0644\u062F\u062E\u0648\u0644. \u064A\u0631\u062C\u0649 \u0627\u0644\u0645\u062D\u0627\u0648\u0644\u0629 \u0628\u0639\u062F 15 \u062F\u0642\u064A\u0642\u0629.",
        "Too many failed login attempts. Try again later.",
        429
      );
    }
    const dbUser = await env.DB.prepare(
      `SELECT id, phone, full_name as fullName, role, password_hash as passwordHash,
              is_active as isActive, must_change_password as mustChangePassword,
              avatar_url as avatarUrl, created_at as createdAt
       FROM users WHERE phone = ?`
    ).bind(phone).first();
    if (!dbUser || !dbUser.isActive) {
      await recordAuthFailure(env, "login", phone);
      return errorResponse("\u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u062F\u062E\u0648\u0644 \u063A\u064A\u0631 \u0635\u062D\u064A\u062D\u0629 \u0623\u0648 \u0627\u0644\u062D\u0633\u0627\u0628 \u0645\u0639\u0637\u0644", "Invalid credentials or inactive account", 401);
    }
    let valid = await verifyPassword(password, dbUser.passwordHash);
    let forceChange = dbUser.mustChangePassword === 1;
    if (!valid) {
      const resetRow = await env.DB.prepare(
        `SELECT id, otp_hash as otpHash, otp_expires_at as otpExpiresAt
         FROM password_reset_requests
         WHERE user_id = ? AND status = 'issued'
         ORDER BY id DESC LIMIT 1`
      ).bind(dbUser.id).first();
      if (resetRow?.otpHash && resetRow.otpExpiresAt && new Date(resetRow.otpExpiresAt).getTime() > Date.now()) {
        const otpMatches = await verifyPassword(password, resetRow.otpHash);
        if (otpMatches) {
          valid = true;
          forceChange = true;
          await env.DB.prepare(`UPDATE users SET must_change_password = 1 WHERE id = ?`).bind(dbUser.id).run();
          await env.DB.prepare(
            `UPDATE password_reset_requests SET status = 'completed', otp_hash = NULL WHERE id = ?`
          ).bind(resetRow.id).run();
          await writeAuditLog(env.DB, {
            userId: dbUser.id,
            userName: dbUser.fullName,
            userRole: dbUser.role,
            action: "LOGIN_WITH_RESET_TOKEN",
            entityType: "password_reset_requests",
            entityId: resetRow.id
          });
        }
      }
    }
    if (!valid) {
      await recordAuthFailure(env, "login", phone);
      return errorResponse("\u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u062F\u062E\u0648\u0644 \u063A\u064A\u0631 \u0635\u062D\u064A\u062D\u0629", "Invalid phone or password", 401);
    }
    await clearAuthFailure(env, "login", phone);
    const rawToken = generateRandomToken(32);
    const tokenHash = await hashSessionToken(rawToken, env.SESSION_SECRET);
    const sessionId = generateRandomToken(16);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1e3).toISOString();
    await env.DB.prepare(
      `INSERT INTO sessions (id, user_id, token_hash, expires_at) VALUES (?, ?, ?, ?)`
    ).bind(sessionId, dbUser.id, tokenHash, expiresAt).run();
    return jsonResponse({
      token: rawToken,
      user: {
        id: dbUser.id,
        phone: dbUser.phone,
        fullName: dbUser.fullName,
        role: dbUser.role,
        isActive: dbUser.isActive,
        mustChangePassword: forceChange ? 1 : 0,
        avatarUrl: dbUser.avatarUrl,
        createdAt: dbUser.createdAt
      }
    });
  }
  if (path === "/api/auth/verify-reset-code" && method === "POST") {
    const body = await request.json().catch(() => null);
    const phone = body?.phone?.trim() ?? "";
    const code = body?.code?.trim() ?? "";
    if (!phone || !code) {
      return errorResponse("\u064A\u0631\u062C\u0649 \u0625\u062F\u062E\u0627\u0644 \u0631\u0642\u0645 \u0627\u0644\u0647\u0627\u062A\u0641 \u0648\u0631\u0645\u0632 \u0627\u0644\u0627\u0633\u062A\u0639\u0627\u062F\u0629 \u0627\u0644\u0645\u0624\u0642\u062A", "Phone and recovery code required", 400);
    }
    const otpRl = await checkAuthRateLimit(env, "otp", phone, 6);
    if (otpRl.blocked) {
      return errorResponse(
        "\u062A\u0645 \u062A\u062C\u0627\u0648\u0632 \u0645\u062D\u0627\u0648\u0644\u0627\u062A \u0627\u0644\u062A\u062D\u0642\u0642 \u0645\u0646 \u0627\u0644\u0631\u0645\u0632 \u0627\u0644\u0645\u0624\u0642\u062A. \u064A\u0631\u062C\u0649 \u0627\u0644\u0627\u0646\u062A\u0638\u0627\u0631 15 \u062F\u0642\u064A\u0642\u0629.",
        "Too many verification attempts.",
        429
      );
    }
    const dbUser = await env.DB.prepare(
      `SELECT id, phone, full_name as fullName, role, is_active as isActive,
              avatar_url as avatarUrl, created_at as createdAt
       FROM users WHERE phone = ?`
    ).bind(phone).first();
    if (!dbUser || !dbUser.isActive) {
      await recordAuthFailure(env, "otp", phone);
      return errorResponse("\u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u062A\u062D\u0642\u0642 \u063A\u064A\u0631 \u0635\u062D\u064A\u062D\u0629 \u0623\u0648 \u0627\u0644\u062D\u0633\u0627\u0628 \u0645\u0639\u0637\u0644", "Invalid code or inactive account", 401);
    }
    const resetRow = await env.DB.prepare(
      `SELECT id, otp_hash as otpHash, otp_expires_at as otpExpiresAt
       FROM password_reset_requests
       WHERE user_id = ? AND status = 'issued'
       ORDER BY id DESC LIMIT 1`
    ).bind(dbUser.id).first();
    if (!resetRow?.otpHash || !resetRow.otpExpiresAt || new Date(resetRow.otpExpiresAt).getTime() <= Date.now()) {
      await recordAuthFailure(env, "otp", phone);
      return errorResponse("\u0631\u0645\u0632 \u0627\u0644\u0627\u0633\u062A\u0639\u0627\u062F\u0629 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F \u0623\u0648 \u0645\u0646\u062A\u0647\u064A \u0627\u0644\u0635\u0644\u0627\u062D\u064A\u0629", "Recovery code invalid or expired", 401);
    }
    const otpMatches = await verifyPassword(code, resetRow.otpHash);
    if (!otpMatches) {
      await recordAuthFailure(env, "otp", phone);
      return errorResponse("\u0631\u0645\u0632 \u0627\u0644\u0627\u0633\u062A\u0639\u0627\u062F\u0629 \u0627\u0644\u0645\u0624\u0642\u062A \u063A\u064A\u0631 \u0635\u062D\u064A\u062D", "Invalid recovery code", 401);
    }
    await clearAuthFailure(env, "otp", phone);
    await env.DB.prepare(`UPDATE users SET must_change_password = 1 WHERE id = ?`).bind(dbUser.id).run();
    await env.DB.prepare(
      `UPDATE password_reset_requests SET status = 'completed', otp_hash = NULL WHERE id = ?`
    ).bind(resetRow.id).run();
    const rawToken = generateRandomToken(32);
    const tokenHash = await hashSessionToken(rawToken, env.SESSION_SECRET);
    const sessionId = generateRandomToken(16);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1e3).toISOString();
    await env.DB.prepare(
      `INSERT INTO sessions (id, user_id, token_hash, expires_at) VALUES (?, ?, ?, ?)`
    ).bind(sessionId, dbUser.id, tokenHash, expiresAt).run();
    await writeAuditLog(env.DB, {
      userId: dbUser.id,
      userName: dbUser.fullName,
      userRole: dbUser.role,
      action: "VERIFY_PASSWORD_RESET_CODE",
      entityType: "password_reset_requests",
      entityId: resetRow.id
    });
    return jsonResponse({
      token: rawToken,
      user: {
        id: dbUser.id,
        phone: dbUser.phone,
        fullName: dbUser.fullName,
        role: dbUser.role,
        isActive: dbUser.isActive,
        mustChangePassword: 1,
        avatarUrl: dbUser.avatarUrl,
        createdAt: dbUser.createdAt
      }
    });
  }
  if (path === "/api/auth/logout" && method === "POST") {
    const authHeader = request.headers.get("Authorization");
    if (authHeader?.startsWith("Bearer ")) {
      const tokenHash = await hashSessionToken(authHeader.slice(7).trim(), env.SESSION_SECRET);
      await env.DB.prepare(`DELETE FROM sessions WHERE token_hash = ?`).bind(tokenHash).run();
    }
    return jsonResponse({ ok: true });
  }
  if (path === "/api/auth/me" && method === "GET") {
    const err = requireAuth(user);
    if (err) return err;
    const school = await env.DB.prepare(
      `SELECT id, school_name_ar as schoolNameAr, school_name_en as schoolNameEn,
              instance_code as instanceCode, principal_name as principalName,
              phone, email, address, city, logo_url as logoUrl, stamp_url as stampUrl,
              signature_text as signatureText, currency,
              passing_score_default as passingScoreDefault, max_score_default as maxScoreDefault,
              updated_at as updatedAt
       FROM school_config WHERE id = 1`
    ).first();
    const activeYear = await env.DB.prepare(
      `SELECT id, name, start_date as startDate, end_date as endDate, status, created_at as createdAt
       FROM academic_years WHERE status = 'active' ORDER BY id DESC LIMIT 1`
    ).first();
    const authorizedStudents = await getAuthorizedStudentIdsForUser(env, user);
    return jsonResponse({
      user,
      school,
      activeYear,
      linkedStudentIds: authorizedStudents === "all" ? null : authorizedStudents
    });
  }
  if (path === "/api/auth/change-password" && method === "POST") {
    const err = requireAuth(user);
    if (err) return err;
    const body = await request.json().catch(() => null);
    const newPassword = body?.newPassword ?? "";
    if (newPassword.length < 6) {
      return errorResponse("\u0643\u0644\u0645\u0629 \u0627\u0644\u0645\u0631\u0648\u0631 \u0627\u0644\u062C\u062F\u064A\u062F\u0629 \u064A\u062C\u0628 \u0623\u0646 \u062A\u0643\u0648\u0646 6 \u0623\u062D\u0631\u0641 \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644", "New password min 6 chars", 400);
    }
    if (!user.mustChangePassword) {
      const dbRow = await env.DB.prepare(`SELECT password_hash as passwordHash FROM users WHERE id = ?`).bind(user.id).first();
      if (!dbRow || !await verifyPassword(body?.currentPassword ?? "", dbRow.passwordHash)) {
        return errorResponse("\u0643\u0644\u0645\u0629 \u0627\u0644\u0645\u0631\u0648\u0631 \u0627\u0644\u062D\u0627\u0644\u064A\u0629 \u063A\u064A\u0631 \u0635\u062D\u064A\u062D\u0629", "Current password is incorrect", 400);
      }
    }
    const newHash = await hashPassword(newPassword);
    await env.DB.prepare(
      `UPDATE users SET password_hash = ?, must_change_password = 0, updated_at = datetime('now') WHERE id = ?`
    ).bind(newHash, user.id).run();
    await writeAuditLog(env.DB, {
      userId: user.id,
      userName: user.fullName,
      userRole: user.role,
      action: "CHANGE_PASSWORD",
      entityType: "users",
      entityId: user.id
    });
    return jsonResponse({ ok: true });
  }
  if (path === "/api/auth/request-password-reset" && method === "POST") {
    const body = await request.json().catch(() => null);
    const phone = body?.phone?.trim() ?? "";
    if (phone.length < 7) {
      return errorResponse("\u064A\u0631\u062C\u0649 \u0625\u062F\u062E\u0627\u0644 \u0631\u0642\u0645 \u0647\u0627\u062A\u0641 \u0635\u062D\u064A\u062D", "Valid phone number required", 400);
    }
    const resetRl = await checkAuthRateLimit(env, "reset_req", phone, 5);
    if (resetRl.blocked) {
      return errorResponse(
        "\u062A\u0645 \u0625\u0631\u0633\u0627\u0644 \u0639\u062F\u0629 \u0637\u0644\u0628\u0627\u062A \u0627\u0633\u062A\u0639\u0627\u062F\u0629 \u0644\u0647\u0630\u0627 \u0627\u0644\u0631\u0642\u0645 \u0645\u0624\u062E\u0631\u0627\u064B. \u064A\u0631\u062C\u0649 \u0627\u0646\u062A\u0638\u0627\u0631 \u0631\u062F \u0627\u0644\u0625\u062F\u0627\u0631\u0629.",
        "Too many password reset requests for this phone",
        429
      );
    }
    await recordAuthFailure(env, "reset_req", phone);
    const foundUser = await env.DB.prepare(`SELECT id, full_name, role FROM users WHERE phone = ?`).bind(phone).first();
    await env.DB.prepare(
      `INSERT INTO password_reset_requests (phone, user_id, status, whatsapp_status, notes)
       VALUES (?, ?, 'pending', 'not_sent', ?)`
    ).bind(phone, foundUser?.id ?? null, body?.notes?.trim() ?? "").run();
    await writeAuditLog(env.DB, {
      userId: foundUser?.id ?? null,
      userName: foundUser?.full_name ?? phone,
      userRole: foundUser?.role ?? "anonymous",
      action: "REQUEST_PASSWORD_RESET",
      entityType: "password_reset_requests",
      entityId: phone
    });
    return jsonResponse({
      ok: true,
      message: "\u062A\u0645 \u0627\u0633\u062A\u0644\u0627\u0645 \u0637\u0644\u0628 \u0627\u0633\u062A\u0639\u0627\u062F\u0629 \u0643\u0644\u0645\u0629 \u0627\u0644\u0645\u0631\u0648\u0631 \u0648\u0633\u064A\u062A\u0645 \u062A\u062C\u0647\u064A\u0632 \u0631\u0645\u0632 \u0645\u0624\u0642\u062A \u0645\u0646 \u0642\u0628\u0644 \u0625\u062F\u0627\u0631\u0629 \u0627\u0644\u0645\u062F\u0631\u0633\u0629 \u0648\u0625\u0631\u0633\u0627\u0644\u0647 \u0639\u0628\u0631 \u0648\u0627\u062A\u0633\u0627\u0628."
    });
  }
  if (path === "/api/users" && method === "GET") {
    const err = user && (hasPermission(user.role, "users.manage_accounts") || hasPermission(user.role, "communications.send_admin_message")) ? null : requirePermission(user, "users.manage_accounts");
    if (err) return err;
    const roleFilter = url.searchParams.get("role");
    const query = roleFilter ? `SELECT id, phone, full_name as fullName, role, is_active as isActive, must_change_password as mustChangePassword, created_at as createdAt FROM users WHERE role = ? ORDER BY id DESC` : `SELECT id, phone, full_name as fullName, role, is_active as isActive, must_change_password as mustChangePassword, created_at as createdAt FROM users ORDER BY id DESC`;
    const rows = roleFilter ? await env.DB.prepare(query).bind(roleFilter).all() : await env.DB.prepare(query).all();
    return jsonResponse({ users: rows.results });
  }
  if (path === "/api/users" && method === "POST") {
    const err = requirePermission(user, "users.manage_accounts");
    if (err) return err;
    const body = await request.json().catch(() => null);
    const phone = body?.phone?.trim() ?? "";
    const fullName = body?.fullName?.trim() ?? "";
    const role = body?.role;
    const password = body?.password ?? "";
    const validRoles = ["principal", "vice_admin", "accountant", "teacher", "student", "parent"];
    if (!phone || !fullName || !role || !validRoles.includes(role) || password.length < 6) {
      return errorResponse(
        "\u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A \u063A\u064A\u0631 \u0645\u0643\u062A\u0645\u0644\u0629 \u0623\u0648 \u0643\u0644\u0645\u0629 \u0627\u0644\u0645\u0631\u0648\u0631 \u0623\u0642\u0644 \u0645\u0646 6 \u0623\u062D\u0631\u0641",
        "Valid phone, fullName, role, and password (min 6 chars) required",
        400
      );
    }
    if (user.role === "accountant" && role !== "student" && role !== "parent") {
      return errorResponse(
        "\u0635\u0644\u0627\u062D\u064A\u0629 \u0627\u0644\u0645\u062D\u0627\u0633\u0628 \u062A\u0642\u062A\u0635\u0631 \u0639\u0644\u0649 \u0625\u0646\u0634\u0627\u0621 \u062D\u0633\u0627\u0628\u0627\u062A \u0627\u0644\u0637\u0644\u0627\u0628 \u0648\u0623\u0648\u0644\u064A\u0627\u0621 \u0627\u0644\u0623\u0645\u0648\u0631 \u0641\u0642\u0637",
        "Accountant can only create student or parent accounts",
        403
      );
    }
    if (user.role === "vice_admin" && role === "principal") {
      return errorResponse("\u0644\u0627 \u064A\u0645\u0643\u0646 \u0644\u0644\u0645\u0639\u0627\u0648\u0646 \u0625\u0646\u0634\u0627\u0621 \u062D\u0633\u0627\u0628 \u0645\u062F\u064A\u0631 \u0645\u062F\u0631\u0633\u0629", "Vice admin cannot create principal", 403);
    }
    const existing = await env.DB.prepare(`SELECT id FROM users WHERE phone = ?`).bind(phone).first();
    if (existing) {
      return errorResponse("\u0631\u0642\u0645 \u0627\u0644\u0647\u0627\u062A\u0641 \u0645\u0633\u062C\u0644 \u0645\u0633\u0628\u0642\u0627\u064B", "Phone number already exists", 409);
    }
    const hash = await hashPassword(password);
    const res = await env.DB.prepare(
      `INSERT INTO users (phone, full_name, role, password_hash, is_active, must_change_password)
       VALUES (?, ?, ?, ?, 1, 1)`
    ).bind(phone, fullName, role, hash).run();
    await writeAuditLog(env.DB, {
      userId: user.id,
      userName: user.fullName,
      userRole: user.role,
      action: "CREATE_USER",
      entityType: "users",
      entityId: res.meta.last_row_id,
      newValue: { phone, fullName, role }
    });
    return jsonResponse({ id: res.meta.last_row_id, phone, fullName, role }, 201);
  }
  const userStatusMatch = path.match(/^\/api\/users\/(\d+)\/status$/);
  if (userStatusMatch && method === "PATCH") {
    const err = requirePermission(user, "users.manage_accounts");
    if (err) return err;
    if (user.role === "accountant") {
      return errorResponse("\u063A\u064A\u0631 \u0645\u0635\u0631\u062D \u0628\u062A\u0639\u062F\u064A\u0644 \u062D\u0627\u0644\u0629 \u0627\u0644\u062D\u0633\u0627\u0628\u0627\u062A", "Forbidden", 403);
    }
    const targetId = Number(userStatusMatch[1]);
    if (targetId === user.id) {
      return errorResponse("\u0644\u0627 \u064A\u0645\u0643\u0646 \u062A\u0639\u0637\u064A\u0644 \u062D\u0633\u0627\u0628\u0643 \u0627\u0644\u062D\u0627\u0644\u064A", "Cannot deactivate own account", 400);
    }
    const body = await request.json().catch(() => null);
    const isActive = body?.isActive ? 1 : 0;
    await env.DB.prepare(`UPDATE users SET is_active = ?, updated_at = datetime('now') WHERE id = ?`).bind(isActive, targetId).run();
    if (!isActive) {
      await env.DB.prepare(`DELETE FROM sessions WHERE user_id = ?`).bind(targetId).run();
    }
    await writeAuditLog(env.DB, {
      userId: user.id,
      userName: user.fullName,
      userRole: user.role,
      action: isActive ? "ACTIVATE_USER" : "DEACTIVATE_USER",
      entityType: "users",
      entityId: targetId
    });
    return jsonResponse({ ok: true });
  }
  if (path === "/api/password-resets" && method === "GET") {
    const err = requirePermission(user, "password_reset.handle");
    if (err) return err;
    const rows = await env.DB.prepare(
      `SELECT r.id, r.phone, r.user_id as userId, u.full_name as userName, u.role as userRole,
              (SELECT pu.phone FROM students st
               JOIN parent_students ps ON ps.student_id = st.id
               JOIN users pu ON pu.id = ps.parent_user_id
               WHERE st.user_id = r.user_id ORDER BY ps.id ASC LIMIT 1) as parentPhone,
              (SELECT pu.full_name FROM students st
               JOIN parent_students ps ON ps.student_id = st.id
               JOIN users pu ON pu.id = ps.parent_user_id
               WHERE st.user_id = r.user_id ORDER BY ps.id ASC LIMIT 1) as parentName,
              r.status, r.whatsapp_status as whatsappStatus, r.notes,
              r.requested_at as requestedAt, r.handled_by as handledBy, r.handled_at as handledAt
       FROM password_reset_requests r
       LEFT JOIN users u ON u.id = r.user_id
       ORDER BY r.id DESC`
    ).all();
    return jsonResponse({ requests: rows.results });
  }
  const resetIssueMatch = path.match(/^\/api\/password-resets\/(\d+)\/issue$/);
  if (resetIssueMatch && method === "POST") {
    const err = requirePermission(user, "password_reset.handle");
    if (err) return err;
    const reqId = Number(resetIssueMatch[1]);
    const resetReq = await env.DB.prepare(
      `SELECT r.id, r.phone, r.user_id as userId, u.full_name as userName, u.role as userRole
       FROM password_reset_requests r
       LEFT JOIN users u ON u.id = r.user_id
       WHERE r.id = ?`
    ).bind(reqId).first();
    if (!resetReq || !resetReq.userId) {
      return errorResponse(
        "\u0631\u0642\u0645 \u0627\u0644\u0647\u0627\u062A\u0641 \u063A\u064A\u0631 \u0645\u0631\u062A\u0628\u0637 \u0628\u062D\u0633\u0627\u0628 \u0645\u0633\u062C\u0644 \u0641\u064A \u0627\u0644\u0646\u0638\u0627\u0645",
        "Phone number does not match any registered account",
        404
      );
    }
    let parentPhone = null;
    let parentName = null;
    if (resetReq.userRole === "student") {
      const parentRow = await env.DB.prepare(
        `SELECT pu.phone, pu.full_name as fullName
         FROM students st
         JOIN parent_students ps ON ps.student_id = st.id
         JOIN users pu ON pu.id = ps.parent_user_id
         WHERE st.user_id = ?
         ORDER BY ps.id ASC LIMIT 1`
      ).bind(resetReq.userId).first();
      parentPhone = parentRow?.phone ?? null;
      parentName = parentRow?.fullName ?? null;
    }
    const oneTimePin = generateOneTimePin();
    const otpHash = await hashPassword(oneTimePin);
    const otpExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1e3).toISOString();
    const school = await env.DB.prepare(`SELECT school_name_ar as name FROM school_config WHERE id = 1`).first();
    const schoolName = school?.name ?? "\u0645\u062F\u0631\u0633\u0629 \u0627\u0644\u0645\u062A\u0645\u064A\u0632\u064A\u0646 \u0627\u0644\u0623\u0647\u0644\u064A\u0629";
    const whatsappTargetPhone = parentPhone || resetReq.phone;
    const e164Phone = formatWhatsAppE164(whatsappTargetPhone);
    const whatsappMessage = [
      `${schoolName} - \u0646\u0633\u064A\u062C \u0645\u062F\u0627\u0631\u0633`,
      `\u0645\u0631\u062D\u0628\u0627\u064B${parentName ? ` ${parentName}` : ""}`,
      `\u0631\u0645\u0632 \u0627\u0633\u062A\u0639\u0627\u062F\u0629 \u0643\u0644\u0645\u0629 \u0627\u0644\u0645\u0631\u0648\u0631 \u0627\u0644\u0645\u0624\u0642\u062A (\u0644\u0645\u0631\u0629 \u0648\u0627\u062D\u062F\u0629) \u0644\u0644\u062D\u0633\u0627\u0628 (${resetReq.userName ?? resetReq.phone} - ${resetReq.phone}): ${oneTimePin}`,
      `\u064A\u0631\u062C\u0649 \u0627\u0644\u062F\u062E\u0648\u0644 \u0625\u0644\u0649 \u0627\u0644\u0646\u0638\u0627\u0645 \u0628\u0627\u0633\u062A\u062E\u062F\u0627\u0645 \u0627\u0644\u0631\u0645\u0632 \u0648\u062A\u0639\u064A\u064A\u0646 \u0643\u0644\u0645\u0629 \u0645\u0631\u0648\u0631 \u062C\u062F\u064A\u062F\u0629 \u0641\u0648\u0631\u0627\u064B.`
    ].join("\n");
    const whatsappUrl = e164Phone ? `https://wa.me/${e164Phone}?text=${encodeURIComponent(whatsappMessage)}` : "";
    await env.DB.prepare(
      `UPDATE password_reset_requests
       SET status = 'issued', otp_hash = ?, otp_expires_at = ?,
           whatsapp_status = 'manual_ready', handled_by = ?, handled_at = datetime('now')
       WHERE id = ?`
    ).bind(otpHash, otpExpiresAt, user.id, reqId).run();
    await writeAuditLog(env.DB, {
      userId: user.id,
      userName: user.fullName,
      userRole: user.role,
      action: "ISSUE_PASSWORD_RESET_OTP",
      entityType: "password_reset_requests",
      entityId: reqId,
      newValue: { targetPhone: resetReq.phone, whatsappTargetPhone, whatsappStatus: "manual_ready" }
    });
    return jsonResponse({
      ok: true,
      oneTimePin,
      recipientPhone: resetReq.phone,
      whatsappTargetPhone,
      parentName,
      userName: resetReq.userName,
      schoolName,
      whatsappMessage,
      whatsappUrl
    });
  }
  const resetWaOpenedMatch = path.match(/^\/api\/password-resets\/(\d+)\/whatsapp-opened$/);
  if (resetWaOpenedMatch && method === "POST") {
    const err = requirePermission(user, "password_reset.handle");
    if (err) return err;
    const reqId = Number(resetWaOpenedMatch[1]);
    await env.DB.prepare(
      `UPDATE password_reset_requests SET whatsapp_status = 'whatsapp_opened' WHERE id = ?`
    ).bind(reqId).run();
    await writeAuditLog(env.DB, {
      userId: user.id,
      userName: user.fullName,
      userRole: user.role,
      action: "OPEN_WHATSAPP_RESET_LINK",
      entityType: "password_reset_requests",
      entityId: reqId
    });
    return jsonResponse({ ok: true });
  }
  const resetRejectMatch = path.match(/^\/api\/password-resets\/(\d+)\/reject$/);
  if (resetRejectMatch && method === "POST") {
    const err = requirePermission(user, "password_reset.handle");
    if (err) return err;
    const reqId = Number(resetRejectMatch[1]);
    await env.DB.prepare(
      `UPDATE password_reset_requests
       SET status = 'rejected', otp_hash = NULL, handled_by = ?, handled_at = datetime('now')
       WHERE id = ?`
    ).bind(user.id, reqId).run();
    await writeAuditLog(env.DB, {
      userId: user.id,
      userName: user.fullName,
      userRole: user.role,
      action: "REJECT_PASSWORD_RESET",
      entityType: "password_reset_requests",
      entityId: reqId
    });
    return jsonResponse({ ok: true });
  }
  const authMethodMap = {
    "/api/auth/bootstrap-status": ["GET"],
    "/api/auth/bootstrap-admin": ["POST"],
    "/api/auth/login": ["POST"],
    "/api/auth/verify-reset-code": ["POST"],
    "/api/auth/logout": ["POST"],
    "/api/auth/me": ["GET"],
    "/api/auth/change-password": ["POST"],
    "/api/auth/request-password-reset": ["POST"],
    "/api/users": ["GET", "POST"],
    "/api/password-resets": ["GET"]
  };
  if (authMethodMap[path]) {
    return methodNotAllowedResponse(authMethodMap[path]);
  }
  return null;
}
__name(handleAuthRoutes, "handleAuthRoutes");

// src/routes/communications.ts
async function handleCommunicationRoutes(request, url, ctx) {
  const { env, user } = ctx;
  const path = url.pathname;
  const method = request.method;
  if (path === "/api/announcements" && method === "GET") {
    const err = requireAuth(user);
    if (err) return err;
    const yearId = Number(url.searchParams.get("academicYearId") || 1);
    if (user.role === "principal" || user.role === "vice_admin") {
      const rows = await env.DB.prepare(
        `SELECT a.id, a.academic_year_id as academicYearId, a.title, a.body,
                a.target_role as targetRole, a.target_stage_id as targetStageId,
                a.target_grade_id as targetGradeId, a.target_section_id as targetSectionId,
                a.attachment_url as attachmentUrl, a.attachment_name as attachmentName,
                a.created_by as createdBy, u.full_name as createdByName, a.created_at as createdAt
         FROM announcements a JOIN users u ON u.id = a.created_by
         WHERE a.academic_year_id = ? ORDER BY a.id DESC`
      ).bind(yearId).all();
      return jsonResponse({ announcements: rows.results });
    }
    const authorizedIds = await getAuthorizedStudentIdsForUser(env, user);
    let studentScopes = [];
    if (Array.isArray(authorizedIds) && authorizedIds.length > 0) {
      const scRows = await env.DB.prepare(
        `SELECT stage_id as stageId, grade_id as gradeId, section_id as sectionId
         FROM student_academic_records WHERE academic_year_id = ? AND student_id IN (${authorizedIds.map(() => "?").join(",")})`
      ).bind(yearId, ...authorizedIds).all();
      studentScopes = scRows.results;
    }
    const allRows = await env.DB.prepare(
      `SELECT a.id, a.academic_year_id as academicYearId, a.title, a.body,
              a.target_role as targetRole, a.target_stage_id as targetStageId,
              a.target_grade_id as targetGradeId, a.target_section_id as targetSectionId,
              a.attachment_url as attachmentUrl, a.attachment_name as attachmentName,
              a.created_by as createdBy, u.full_name as createdByName, a.created_at as createdAt
       FROM announcements a JOIN users u ON u.id = a.created_by
       WHERE a.academic_year_id = ? ORDER BY a.id DESC`
    ).bind(yearId).all();
    const filtered = allRows.results.filter((a) => {
      if (a.targetRole && a.targetRole !== "all" && a.targetRole !== user.role) return false;
      if (!a.targetStageId && !a.targetGradeId && !a.targetSectionId) return true;
      return studentScopes.some(
        (s) => (!a.targetStageId || a.targetStageId === s.stageId) && (!a.targetGradeId || a.targetGradeId === s.gradeId) && (!a.targetSectionId || a.targetSectionId === s.sectionId)
      );
    });
    return jsonResponse({ announcements: filtered });
  }
  if (path === "/api/announcements" && method === "POST") {
    const err = requirePermission(user, "communications.post_announcement");
    if (err) return err;
    const body = await request.json().catch(() => null);
    if (!body?.academicYearId || !body?.title?.trim() || !body?.body?.trim()) {
      return errorResponse("\u0639\u0646\u0648\u0627\u0646 \u0627\u0644\u0625\u0639\u0644\u0627\u0646 \u0648\u0646\u0635\u0647 \u0645\u0637\u0644\u0648\u0628\u0627\u0646", "Announcement title and body required", 400);
    }
    const res = await env.DB.prepare(
      `INSERT INTO announcements (
        academic_year_id, title, body, target_role, target_stage_id, target_grade_id, target_section_id,
        attachment_url, attachment_name, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      body.academicYearId,
      body.title.trim(),
      body.body.trim(),
      body.targetRole || "all",
      body.targetStageId ?? null,
      body.targetGradeId ?? null,
      body.targetSectionId ?? null,
      body.attachmentUrl ?? null,
      body.attachmentName ?? null,
      user.id
    ).run();
    let userSql = `SELECT id FROM users WHERE is_active = 1`;
    const userBind = [];
    if (body.targetRole && body.targetRole !== "all") {
      userSql += ` AND role = ?`;
      userBind.push(body.targetRole);
    }
    const targetUsers = await env.DB.prepare(userSql).bind(...userBind).all();
    for (const u of targetUsers.results) {
      await createNotification(env.DB, {
        userId: u.id,
        category: "announcements",
        title: `\u0625\u0639\u0644\u0627\u0646 \u0645\u062F\u0631\u0633\u064A: ${body.title.trim()}`,
        body: body.body.trim().slice(0, 140),
        relatedType: "announcement",
        relatedId: res.meta.last_row_id
      });
    }
    await writeAuditLog(env.DB, {
      userId: user.id,
      userName: user.fullName,
      userRole: user.role,
      action: "CREATE_ANNOUNCEMENT",
      entityType: "announcements",
      entityId: res.meta.last_row_id,
      newValue: { title: body.title, targetRole: body.targetRole }
    });
    return jsonResponse({ id: res.meta.last_row_id }, 201);
  }
  if (path === "/api/messages" && method === "GET") {
    const err = requireAuth(user);
    if (err) return err;
    const isAdminSender = user.role === "principal" || user.role === "vice_admin" || user.role === "accountant";
    const sql = isAdminSender ? `SELECT m.id, m.sender_id as senderId, su.full_name as senderName,
                m.recipient_user_id as recipientUserId, ru.full_name as recipientName,
                m.subject, m.body, m.is_read as isRead, m.created_at as createdAt
         FROM admin_messages m
         JOIN users su ON su.id = m.sender_id
         JOIN users ru ON ru.id = m.recipient_user_id
         WHERE m.sender_id = ? OR m.recipient_user_id = ?
         ORDER BY m.id DESC` : `SELECT m.id, m.sender_id as senderId, su.full_name as senderName,
                m.recipient_user_id as recipientUserId, ru.full_name as recipientName,
                m.subject, m.body, m.is_read as isRead, m.created_at as createdAt
         FROM admin_messages m
         JOIN users su ON su.id = m.sender_id
         JOIN users ru ON ru.id = m.recipient_user_id
         WHERE m.recipient_user_id = ?
         ORDER BY m.id DESC`;
    const rows = isAdminSender ? await env.DB.prepare(sql).bind(user.id, user.id).all() : await env.DB.prepare(sql).bind(user.id).all();
    return jsonResponse({ messages: rows.results });
  }
  if (path === "/api/messages" && method === "POST") {
    const err = requirePermission(user, "communications.send_admin_message");
    if (err) return err;
    const body = await request.json().catch(() => null);
    if (!body?.recipientUserId || !body?.subject?.trim() || !body?.body?.trim()) {
      return errorResponse("\u0627\u0644\u0645\u0633\u062A\u0644\u0645 \u0648\u0627\u0644\u0645\u0648\u0636\u0648\u0639 \u0648\u0646\u0635 \u0627\u0644\u0631\u0633\u0627\u0644\u0629 \u0645\u0637\u0644\u0648\u0628\u0629", "Recipient, subject, and body required", 400);
    }
    const res = await env.DB.prepare(
      `INSERT INTO admin_messages (sender_id, recipient_user_id, subject, body, is_read)
       VALUES (?, ?, ?, ?, 0)`
    ).bind(user.id, body.recipientUserId, body.subject.trim(), body.body.trim()).run();
    await createNotification(env.DB, {
      userId: body.recipientUserId,
      category: "admin_message",
      title: `\u0631\u0633\u0627\u0644\u0629 \u0625\u062F\u0627\u0631\u064A\u0629: ${body.subject.trim()}`,
      body: body.body.trim().slice(0, 120),
      relatedType: "admin_message",
      relatedId: res.meta.last_row_id
    });
    return jsonResponse({ id: res.meta.last_row_id }, 201);
  }
  const readMsgMatch = path.match(/^\/api\/messages\/(\d+)\/read$/);
  if (readMsgMatch && method === "PATCH") {
    const err = requireAuth(user);
    if (err) return err;
    await env.DB.prepare(`UPDATE admin_messages SET is_read = 1 WHERE id = ? AND recipient_user_id = ?`).bind(Number(readMsgMatch[1]), user.id).run();
    return jsonResponse({ ok: true });
  }
  if (path === "/api/notifications" && method === "GET") {
    const err = requireAuth(user);
    if (err) return err;
    const rows = await env.DB.prepare(
      `SELECT id, user_id as userId, category, title, body, related_type as relatedType,
              related_id as relatedId, is_read as isRead, created_at as createdAt
       FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 100`
    ).bind(user.id).all();
    const unreadCount = await env.DB.prepare(
      `SELECT COUNT(*) as cnt FROM notifications WHERE user_id = ? AND is_read = 0`
    ).bind(user.id).first();
    return jsonResponse({ notifications: rows.results, unreadCount: unreadCount?.cnt ?? 0 });
  }
  const readNotifMatch = path.match(/^\/api\/notifications\/(\d+)\/read$/);
  if (readNotifMatch && method === "PATCH") {
    const err = requireAuth(user);
    if (err) return err;
    await env.DB.prepare(`UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?`).bind(Number(readNotifMatch[1]), user.id).run();
    return jsonResponse({ ok: true });
  }
  if (path === "/api/notifications/read-all" && method === "POST") {
    const err = requireAuth(user);
    if (err) return err;
    await env.DB.prepare(`UPDATE notifications SET is_read = 1 WHERE user_id = ?`).bind(user.id).run();
    return jsonResponse({ ok: true });
  }
  return null;
}
__name(handleCommunicationRoutes, "handleCommunicationRoutes");

// src/routes/finance.ts
async function generateReceiptNumber(env) {
  const year = (/* @__PURE__ */ new Date()).getFullYear();
  const countRow = await env.DB.prepare(`SELECT COUNT(*) as cnt FROM financial_ledger WHERE receipt_number IS NOT NULL`).first();
  const seq = String((countRow?.cnt ?? 0) + 1).padStart(5, "0");
  return `REC-${year}-${seq}`;
}
__name(generateReceiptNumber, "generateReceiptNumber");
async function handleFinanceRoutes(request, url, ctx) {
  const { env, user } = ctx;
  const path = url.pathname;
  const method = request.method;
  if (path === "/api/finance/tuition" && method === "GET") {
    const err = requireAnyPermission(user, ["finance.manage", "finance.view_reports", "finance.view_own_or_children"]);
    if (err) return err;
    const yearId = Number(url.searchParams.get("academicYearId") || 1);
    const authorizedIds = await getAuthorizedStudentIdsForUser(env, user);
    if (Array.isArray(authorizedIds) && authorizedIds.length === 0) {
      return jsonResponse({ plans: [] });
    }
    let sql = `
      SELECT tp.id, tp.student_id as studentId, s.full_name as studentName, s.school_code as schoolCode,
             tp.academic_year_id as academicYearId, tp.total_amount as totalAmount,
             tp.discount_amount as discountAmount, tp.discount_reason as discountReason,
             (tp.total_amount - tp.discount_amount) as netAmount,
             COALESCE((
               SELECT SUM(fl.amount) FROM financial_ledger fl
               WHERE fl.student_id = tp.student_id AND fl.academic_year_id = tp.academic_year_id
                 AND fl.entry_type = 'tuition_payment' AND fl.status = 'approved'
             ), 0) as paidAmount,
             tp.notes
      FROM tuition_plans tp
      JOIN students s ON s.id = tp.student_id
      WHERE tp.academic_year_id = ?
    `;
    const bindings = [yearId];
    if (Array.isArray(authorizedIds)) {
      sql += ` AND tp.student_id IN (${authorizedIds.map(() => "?").join(",")})`;
      bindings.push(...authorizedIds);
    }
    sql += ` ORDER BY s.full_name ASC`;
    const rows = await env.DB.prepare(sql).bind(...bindings).all();
    const plans = rows.results.map((r) => ({
      ...r,
      remainingAmount: Math.max(0, r.netAmount - r.paidAmount)
    }));
    return jsonResponse({ plans });
  }
  if (path === "/api/finance/tuition" && method === "POST") {
    const err = requirePermission(user, "finance.manage");
    if (err) return err;
    const body = await request.json().catch(() => null);
    if (!body?.studentId || !body?.academicYearId || body.totalAmount === void 0 || body.totalAmount < 0) {
      return errorResponse("\u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u0642\u0633\u0637 \u0627\u0644\u062F\u0631\u0627\u0633\u064A \u063A\u064A\u0631 \u0635\u0627\u0644\u062D\u0629", "Invalid tuition plan data", 400);
    }
    const discount = Math.max(0, Number(body.discountAmount ?? 0));
    if (discount > body.totalAmount) {
      return errorResponse("\u0644\u0627 \u064A\u0645\u0643\u0646 \u0623\u0646 \u064A\u062A\u062C\u0627\u0648\u0632 \u0627\u0644\u062E\u0635\u0645 \u0642\u064A\u0645\u0629 \u0627\u0644\u0642\u0633\u0637 \u0627\u0644\u0643\u0644\u064A", "Discount cannot exceed total amount", 400);
    }
    await env.DB.prepare(
      `INSERT INTO tuition_plans (student_id, academic_year_id, total_amount, discount_amount, discount_reason, notes)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(student_id, academic_year_id) DO UPDATE SET
         total_amount = excluded.total_amount,
         discount_amount = excluded.discount_amount,
         discount_reason = excluded.discount_reason,
         notes = excluded.notes`
    ).bind(
      body.studentId,
      body.academicYearId,
      body.totalAmount,
      discount,
      body.discountReason?.trim() ?? "",
      body.notes?.trim() ?? ""
    ).run();
    await writeAuditLog(env.DB, {
      userId: user.id,
      userName: user.fullName,
      userRole: user.role,
      action: "UPSERT_TUITION_PLAN",
      entityType: "tuition_plans",
      entityId: `${body.studentId}:${body.academicYearId}`,
      newValue: body
    });
    return jsonResponse({ ok: true }, 201);
  }
  if (path === "/api/finance/payments" && method === "POST") {
    const err = requirePermission(user, "finance.manage");
    if (err) return err;
    const body = await request.json().catch(() => null);
    if (!body?.studentId || !body?.academicYearId || !body?.amount || body.amount <= 0) {
      return errorResponse("\u0645\u0628\u0644\u063A \u0627\u0644\u062F\u0641\u0639\u0629 \u0648\u0627\u0644\u0637\u0627\u0644\u0628 \u0645\u0637\u0644\u0648\u0628\u0627\u0646", "Valid amount and student required", 400);
    }
    if (body.idempotencyKey) {
      const dup = await env.DB.prepare(`SELECT id, receipt_number FROM financial_ledger WHERE idempotency_key = ?`).bind(body.idempotencyKey).first();
      if (dup) {
        return jsonResponse({ id: dup.id, receiptNumber: dup.receipt_number, duplicatePrevented: true });
      }
    }
    const student = await env.DB.prepare(`SELECT full_name FROM students WHERE id = ?`).bind(body.studentId).first();
    if (!student) return errorResponse("\u0627\u0644\u0637\u0627\u0644\u0628 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F", "Student not found", 404);
    const receiptNumber = await generateReceiptNumber(env);
    const entryDate = body.entryDate || (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
    const res = await env.DB.prepare(
      `INSERT INTO financial_ledger (
        academic_year_id, entry_type, direction, category, amount, student_id,
        beneficiary, receipt_number, idempotency_key, description, entry_date, status, created_by
      ) VALUES (?, 'tuition_payment', 'in', '\u0623\u0642\u0633\u0627\u0637 \u062F\u0631\u0627\u0633\u064A\u0629', ?, ?, ?, ?, ?, ?, ?, 'approved', ?)`
    ).bind(
      body.academicYearId,
      body.amount,
      body.studentId,
      student.full_name,
      receiptNumber,
      body.idempotencyKey ?? null,
      body.description?.trim() || `\u062F\u0641\u0639\u0629 \u0642\u0633\u0637 \u062F\u0631\u0627\u0633\u064A \u0644\u0644\u0637\u0627\u0644\u0628 ${student.full_name}`,
      entryDate,
      user.id
    ).run();
    await notifyStudentAndParents(
      env.DB,
      body.studentId,
      "finance",
      `\u0627\u0633\u062A\u0644\u0627\u0645 \u062F\u0641\u0639\u0629 \u0642\u0633\u0637 \u062F\u0631\u0627\u0633\u064A (${receiptNumber})`,
      `\u062A\u0645 \u0627\u0633\u062A\u0644\u0627\u0645 \u0645\u0628\u0644\u063A ${Number(body.amount).toLocaleString()} \u062F.\u0639 \u0628\u062A\u0627\u0631\u064A\u062E ${entryDate}.`,
      "receipt",
      res.meta.last_row_id
    );
    await writeAuditLog(env.DB, {
      userId: user.id,
      userName: user.fullName,
      userRole: user.role,
      action: "RECORD_TUITION_PAYMENT",
      entityType: "financial_ledger",
      entityId: res.meta.last_row_id,
      newValue: { studentId: body.studentId, amount: body.amount, receiptNumber }
    });
    return jsonResponse({ id: res.meta.last_row_id, receiptNumber }, 201);
  }
  if (path === "/api/finance/entries" && method === "POST") {
    const err = requirePermission(user, "finance.manage");
    if (err) return err;
    const body = await request.json().catch(() => null);
    if (!body?.academicYearId || body.entryType !== "other_revenue" && body.entryType !== "expense" || !body.category?.trim() || !body.amount || body.amount <= 0) {
      return errorResponse("\u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u0639\u0645\u0644\u064A\u0629 \u0627\u0644\u0645\u0627\u0644\u064A\u0629 \u063A\u064A\u0631 \u0635\u0627\u0644\u062D\u0629", "Invalid financial entry", 400);
    }
    if (body.idempotencyKey) {
      const dup = await env.DB.prepare(`SELECT id FROM financial_ledger WHERE idempotency_key = ?`).bind(body.idempotencyKey).first();
      if (dup) return jsonResponse({ id: dup.id, duplicatePrevented: true });
    }
    const direction = body.entryType === "other_revenue" ? "in" : "out";
    const receiptNumber = direction === "in" ? await generateReceiptNumber(env) : null;
    const res = await env.DB.prepare(
      `INSERT INTO financial_ledger (
        academic_year_id, entry_type, direction, category, amount,
        beneficiary, receipt_number, idempotency_key, description, entry_date, status, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'approved', ?)`
    ).bind(
      body.academicYearId,
      body.entryType,
      direction,
      body.category.trim(),
      body.amount,
      body.beneficiary?.trim() || "\u0627\u0644\u0635\u0646\u062F\u0648\u0642 \u0627\u0644\u0645\u062F\u0631\u0633\u064A",
      receiptNumber,
      body.idempotencyKey ?? null,
      body.description?.trim() ?? "",
      body.entryDate || (/* @__PURE__ */ new Date()).toISOString().slice(0, 10),
      user.id
    ).run();
    await writeAuditLog(env.DB, {
      userId: user.id,
      userName: user.fullName,
      userRole: user.role,
      action: body.entryType === "other_revenue" ? "RECORD_REVENUE" : "RECORD_EXPENSE",
      entityType: "financial_ledger",
      entityId: res.meta.last_row_id,
      newValue: body
    });
    return jsonResponse({ id: res.meta.last_row_id, receiptNumber }, 201);
  }
  if (path === "/api/finance/ledger" && method === "GET") {
    const err = requireAnyPermission(user, ["finance.manage", "finance.view_reports", "finance.view_own_or_children"]);
    if (err) return err;
    const yearId = Number(url.searchParams.get("academicYearId") || 1);
    const entryType = url.searchParams.get("entryType");
    const studentId = url.searchParams.get("studentId");
    const authorizedIds = await getAuthorizedStudentIdsForUser(env, user);
    if (Array.isArray(authorizedIds) && authorizedIds.length === 0) {
      return jsonResponse({ entries: [] });
    }
    let sql = `
      SELECT fl.id, fl.academic_year_id as academicYearId, fl.entry_type as entryType,
             fl.direction, fl.category, fl.amount, fl.student_id as studentId,
             s.full_name as studentName, fl.staff_id as staffId, sp.full_name as staffName,
             fl.beneficiary, fl.receipt_number as receiptNumber, fl.description,
             fl.entry_date as entryDate, fl.status, fl.reversed_entry_id as reversedEntryId,
             fl.reversal_reason as reversalReason, fl.created_by as createdBy,
             u.full_name as createdByName, fl.created_at as createdAt
      FROM financial_ledger fl
      LEFT JOIN students s ON s.id = fl.student_id
      LEFT JOIN staff_profiles sp ON sp.id = fl.staff_id
      JOIN users u ON u.id = fl.created_by
      WHERE fl.academic_year_id = ?
    `;
    const bindings = [yearId];
    if (Array.isArray(authorizedIds)) {
      sql += ` AND fl.student_id IN (${authorizedIds.map(() => "?").join(",")}) AND fl.entry_type = 'tuition_payment'`;
      bindings.push(...authorizedIds);
    }
    if (entryType) {
      sql += ` AND fl.entry_type = ?`;
      bindings.push(entryType);
    }
    if (studentId) {
      sql += ` AND fl.student_id = ?`;
      bindings.push(Number(studentId));
    }
    sql += ` ORDER BY fl.id DESC`;
    const rows = await env.DB.prepare(sql).bind(...bindings).all();
    return jsonResponse({ entries: rows.results });
  }
  const reverseMatch = path.match(/^\/api\/finance\/ledger\/(\d+)\/reverse$/);
  if (reverseMatch && method === "POST") {
    const err = requirePermission(user, "finance.manage");
    if (err) return err;
    const entryId = Number(reverseMatch[1]);
    const body = await request.json().catch(() => null);
    const reason = body?.reason?.trim() ?? "";
    if (reason.length < 3) {
      return errorResponse("\u064A\u062C\u0628 \u0643\u062A\u0627\u0628\u0629 \u0633\u0628\u0628 \u0648\u0627\u0636\u062D \u0644\u0639\u0643\u0633 \u0627\u0644\u0639\u0645\u0644\u064A\u0629 \u0627\u0644\u0645\u0627\u0644\u064A\u0629", "Reversal reason is mandatory", 400);
    }
    const orig = await env.DB.prepare(`SELECT * FROM financial_ledger WHERE id = ?`).bind(entryId).first();
    if (!orig) return errorResponse("\u0627\u0644\u0639\u0645\u0644\u064A\u0629 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F\u0629", "Ledger entry not found", 404);
    if (orig.status === "reversed") {
      return errorResponse("\u062A\u0645 \u0639\u0643\u0633 \u0647\u0630\u0647 \u0627\u0644\u0639\u0645\u0644\u064A\u0629 \u0645\u0633\u0628\u0642\u0627\u064B", "Entry already reversed", 409);
    }
    const counterDirection = orig.direction === "in" ? "out" : "in";
    await env.DB.prepare(
      `UPDATE financial_ledger SET status = 'reversed', reversal_reason = ? WHERE id = ?`
    ).bind(reason, entryId).run();
    const revRes = await env.DB.prepare(
      `INSERT INTO financial_ledger (
        academic_year_id, entry_type, direction, category, amount, student_id, staff_id,
        beneficiary, description, entry_date, status, reversed_entry_id, reversal_reason, created_by
      ) VALUES (?, 'reversal', ?, ?, ?, ?, ?, ?, ?, date('now'), 'approved', ?, ?, ?)`
    ).bind(
      orig.academic_year_id,
      counterDirection,
      `\u0639\u0643\u0633 \u0639\u0645\u0644\u064A\u0629: ${orig.category}`,
      orig.amount,
      orig.student_id,
      orig.staff_id,
      orig.beneficiary,
      `\u0639\u0643\u0633 \u0642\u064A\u062F \u0631\u0642\u0645 #${orig.id} - \u0627\u0644\u0633\u0628\u0628: ${reason}`,
      orig.id,
      reason,
      user.id
    ).run();
    await writeAuditLog(env.DB, {
      userId: user.id,
      userName: user.fullName,
      userRole: user.role,
      action: "REVERSE_FINANCIAL_ENTRY",
      entityType: "financial_ledger",
      entityId: orig.id,
      previousValue: orig,
      newValue: { reversalId: revRes.meta.last_row_id, reason }
    });
    return jsonResponse({ ok: true, reversalId: revRes.meta.last_row_id });
  }
  if (path === "/api/finance/salaries" && method === "GET") {
    const err = requireAnyPermission(user, ["finance.manage", "finance.view_reports"]);
    if (err) return err;
    const yearId = Number(url.searchParams.get("academicYearId") || 1);
    const month = url.searchParams.get("month");
    let sql = `
      SELECT sr.id, sr.staff_id as staffId, sp.full_name as staffName, sp.job_title as jobTitle,
             sr.academic_year_id as academicYearId, sr.salary_month as salaryMonth,
             sr.due_amount as dueAmount, sr.paid_amount as paidAmount,
             (sr.due_amount - sr.paid_amount) as remainingAmount, sr.notes
      FROM salary_records sr
      JOIN staff_profiles sp ON sp.id = sr.staff_id
      WHERE sr.academic_year_id = ?
    `;
    const bindings = [yearId];
    if (month) {
      sql += ` AND sr.salary_month = ?`;
      bindings.push(month);
    }
    sql += ` ORDER BY sr.salary_month DESC, sp.full_name ASC`;
    const rows = await env.DB.prepare(sql).bind(...bindings).all();
    return jsonResponse({ salaries: rows.results });
  }
  if (path === "/api/finance/salaries/generate" && method === "POST") {
    const err = requirePermission(user, "finance.manage");
    if (err) return err;
    const body = await request.json().catch(() => null);
    if (!body?.academicYearId || !body?.salaryMonth) {
      return errorResponse("\u0627\u0644\u0633\u0646\u0629 \u0648\u0627\u0644\u0634\u0647\u0631 \u0645\u0637\u0644\u0648\u0628\u0627\u0646", "Academic year and month required", 400);
    }
    const activeStaff = await env.DB.prepare(
      `SELECT id, base_salary FROM staff_profiles WHERE status != 'inactive'`
    ).all();
    for (const st of activeStaff.results) {
      await env.DB.prepare(
        `INSERT OR IGNORE INTO salary_records (staff_id, academic_year_id, salary_month, due_amount, paid_amount)
         VALUES (?, ?, ?, ?, 0)`
      ).bind(st.id, body.academicYearId, body.salaryMonth, st.base_salary).run();
    }
    return jsonResponse({ ok: true, count: activeStaff.results.length });
  }
  const salaryPayMatch = path.match(/^\/api\/finance\/salaries\/(\d+)\/pay$/);
  if (salaryPayMatch && method === "POST") {
    const err = requirePermission(user, "finance.manage");
    if (err) return err;
    const salaryId = Number(salaryPayMatch[1]);
    const body = await request.json().catch(() => null);
    if (!body?.amount || body.amount <= 0) {
      return errorResponse("\u0645\u0628\u0644\u063A \u0627\u0644\u0635\u0631\u0641 \u063A\u064A\u0631 \u0635\u0627\u0644\u062D", "Valid payout amount required", 400);
    }
    const sr = await env.DB.prepare(
      `SELECT sr.*, sp.full_name as staffName
       FROM salary_records sr JOIN staff_profiles sp ON sp.id = sr.staff_id WHERE sr.id = ?`
    ).bind(salaryId).first();
    if (!sr) return errorResponse("\u0633\u062C\u0644 \u0627\u0644\u0631\u0627\u062A\u0628 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F", "Salary record not found", 404);
    const remaining = sr.due_amount - sr.paid_amount;
    if (body.amount > remaining) {
      return errorResponse("\u0627\u0644\u0645\u0628\u0644\u063A \u064A\u062A\u062C\u0627\u0648\u0632 \u0627\u0644\u0645\u0633\u062A\u062D\u0642 \u0627\u0644\u0645\u062A\u0628\u0642\u064A \u0644\u0644\u0631\u0627\u062A\u0628", "Amount exceeds remaining salary due", 400);
    }
    await env.DB.prepare(`UPDATE salary_records SET paid_amount = paid_amount + ?, notes = COALESCE(?, notes) WHERE id = ?`).bind(body.amount, body.notes ?? null, salaryId).run();
    await env.DB.prepare(
      `INSERT INTO financial_ledger (
        academic_year_id, entry_type, direction, category, amount, staff_id,
        beneficiary, description, entry_date, status, created_by
      ) VALUES (?, 'salary_payment', 'out', '\u0631\u0648\u0627\u062A\u0628 \u0627\u0644\u0643\u0627\u062F\u0631', ?, ?, ?, ?, date('now'), 'approved', ?)`
    ).bind(
      sr.academic_year_id,
      body.amount,
      sr.staff_id,
      sr.staffName,
      `\u0635\u0631\u0641 \u0631\u0627\u062A\u0628 \u0634\u0647\u0631 ${sr.salary_month} - ${sr.staffName}`,
      user.id
    ).run();
    await writeAuditLog(env.DB, {
      userId: user.id,
      userName: user.fullName,
      userRole: user.role,
      action: "PAY_STAFF_SALARY",
      entityType: "salary_records",
      entityId: salaryId,
      newValue: { staffName: sr.staffName, amount: body.amount, month: sr.salary_month }
    });
    return jsonResponse({ ok: true });
  }
  if (path === "/api/finance/reports" && method === "GET") {
    const err = requireAnyPermission(user, ["finance.manage", "finance.view_reports"]);
    if (err) return err;
    const yearId = Number(url.searchParams.get("academicYearId") || 1);
    const ledgerAgg = await env.DB.prepare(
      `SELECT
        COALESCE(SUM(CASE WHEN entry_type = 'tuition_payment' AND status = 'approved' THEN amount ELSE 0 END), 0) as collectedTuition,
        COALESCE(SUM(CASE WHEN entry_type = 'other_revenue' AND status = 'approved' THEN amount ELSE 0 END), 0) as otherRevenue,
        COALESCE(SUM(CASE WHEN entry_type = 'expense' AND status = 'approved' THEN amount ELSE 0 END), 0) as totalExpenses,
        COALESCE(SUM(CASE WHEN entry_type = 'salary_payment' AND status = 'approved' THEN amount ELSE 0 END), 0) as totalSalariesPaid,
        COALESCE(SUM(CASE WHEN direction = 'in' AND status = 'approved' THEN amount ELSE 0 END), 0) as totalCashIn,
        COALESCE(SUM(CASE WHEN direction = 'out' AND status = 'approved' THEN amount ELSE 0 END), 0) as totalCashOut
       FROM financial_ledger
       WHERE academic_year_id = ?`
    ).bind(yearId).first();
    const tuitionTotals = await env.DB.prepare(
      `SELECT COALESCE(SUM(total_amount - discount_amount), 0) as totalExpectedNet
       FROM tuition_plans WHERE academic_year_id = ?`
    ).bind(yearId).first();
    const collectedTuition = ledgerAgg?.collectedTuition ?? 0;
    const totalExpectedNet = tuitionTotals?.totalExpectedNet ?? 0;
    const outstandingDebts = Math.max(0, totalExpectedNet - collectedTuition);
    const totalRevenue = collectedTuition + (ledgerAgg?.otherRevenue ?? 0);
    const totalOutflow = (ledgerAgg?.totalExpenses ?? 0) + (ledgerAgg?.totalSalariesPaid ?? 0);
    const netProfit = totalRevenue - totalOutflow;
    const cashboxBalance = (ledgerAgg?.totalCashIn ?? 0) - (ledgerAgg?.totalCashOut ?? 0);
    const monthlySeries = await env.DB.prepare(
      `SELECT substr(entry_date, 1, 7) as month,
              SUM(CASE WHEN direction = 'in' AND status = 'approved' THEN amount ELSE 0 END) as revenue,
              SUM(CASE WHEN direction = 'out' AND status = 'approved' THEN amount ELSE 0 END) as expense
       FROM financial_ledger
       WHERE academic_year_id = ?
       GROUP BY substr(entry_date, 1, 7)
       ORDER BY month ASC`
    ).bind(yearId).all();
    return jsonResponse({
      summary: {
        collectedTuition,
        otherRevenue: ledgerAgg?.otherRevenue ?? 0,
        totalRevenue,
        totalExpenses: ledgerAgg?.totalExpenses ?? 0,
        totalSalariesPaid: ledgerAgg?.totalSalariesPaid ?? 0,
        totalOutflow,
        netProfit,
        totalExpectedNet,
        outstandingDebts,
        cashboxBalance
      },
      monthlySeries: monthlySeries.results
    });
  }
  return null;
}
__name(handleFinanceRoutes, "handleFinanceRoutes");

// src/routes/operations.ts
var ALLOWED_UPLOAD_MIMES = /* @__PURE__ */ new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
]);
var ALLOWED_UPLOAD_CATEGORIES = /* @__PURE__ */ new Set([
  "school_branding",
  "student_photo",
  "homework_attachment",
  "announcement_attachment",
  "document",
  "general"
]);
var MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
async function runBackupSnapshot(env, backupType, actorName) {
  const tables = [
    "school_config",
    "academic_years",
    "stages",
    "grades",
    "sections",
    "subjects",
    "users",
    "students",
    "student_academic_records",
    "parent_students",
    "staff_profiles",
    "teacher_assignments",
    "staff_leaves",
    "attendance_records",
    "attendance_logs",
    "exam_types",
    "student_grades",
    "homeworks",
    "timetable_slots",
    "exam_schedules",
    "behavior_records",
    "tuition_plans",
    "financial_ledger",
    "salary_records",
    "announcements",
    "admin_messages",
    "notifications",
    "r2_objects_meta",
    "audit_logs"
  ];
  const databaseDump = {};
  let recordsCount = 0;
  for (const tbl of tables) {
    const res = await env.DB.prepare(`SELECT * FROM ${tbl}`).all();
    databaseDump[tbl] = res.results;
    recordsCount += res.results.length;
  }
  const r2List = await env.BUCKET.list({ prefix: "uploads/" });
  const r2Files = [];
  for (const objMeta of r2List.objects) {
    const obj = await env.BUCKET.get(objMeta.key);
    if (obj) {
      const buf = new Uint8Array(await obj.arrayBuffer());
      let bin = "";
      for (let i = 0; i < buf.length; i++) bin += String.fromCharCode(buf[i]);
      r2Files.push({
        key: objMeta.key,
        contentType: obj.httpMetadata?.contentType || "application/octet-stream",
        base64: btoa(bin)
      });
    }
  }
  const instanceCode = env.SCHOOL_INSTANCE_CODE || "AL_MUMAYIZEEN_01";
  const createdAt = (/* @__PURE__ */ new Date()).toISOString();
  const bundlePayload = {
    version: "1.0",
    instanceCode,
    createdAt,
    backupType,
    database: databaseDump,
    r2Files
  };
  const plainJsonStr = JSON.stringify(bundlePayload);
  const encKey = env.BACKUP_ENCRYPTION_KEY?.trim();
  let storedStr = plainJsonStr;
  let isEncrypted = 0;
  if (encKey) {
    const envelope = await encryptBackupText(plainJsonStr, encKey);
    storedStr = JSON.stringify({
      ...envelope,
      instanceCode,
      createdAt,
      backupType
    });
    isEncrypted = 1;
  }
  const checksumSha256 = await sha256Hex(storedStr);
  const bytes = new TextEncoder().encode(storedStr);
  const r2Key = `backups/naseej-backup-${Date.now()}.json`;
  await env.BUCKET.put(r2Key, bytes, { httpMetadata: { contentType: "application/json" } });
  const ins = await env.DB.prepare(
    `INSERT INTO backups (backup_type, checksum_sha256, records_count, r2_objects_count, size_bytes, r2_key, is_encrypted, created_by_name)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(backupType, checksumSha256, recordsCount, r2Files.length, bytes.byteLength, r2Key, isEncrypted, actorName).run();
  return {
    id: ins.meta.last_row_id,
    checksumSha256,
    recordsCount,
    r2ObjectsCount: r2Files.length,
    sizeBytes: bytes.byteLength,
    isEncrypted
  };
}
__name(runBackupSnapshot, "runBackupSnapshot");
async function unwrapBackupPayload(rawText, env) {
  const parsed = JSON.parse(rawText);
  if (parsed.encrypted && parsed.iv && parsed.ciphertext) {
    const encKey = env.BACKUP_ENCRYPTION_KEY?.trim();
    if (!encKey) {
      throw new Error("BACKUP_ENCRYPTION_KEY_MISSING");
    }
    const decrypted = await decryptBackupText(
      { encrypted: true, iv: parsed.iv, ciphertext: parsed.ciphertext },
      encKey
    );
    return JSON.parse(decrypted);
  }
  return parsed;
}
__name(unwrapBackupPayload, "unwrapBackupPayload");
async function handleOperationRoutes(request, url, ctx) {
  const { env, user } = ctx;
  const path = url.pathname;
  const method = request.method;
  if (path === "/api/dashboard/executive" && method === "GET") {
    const err = requirePermission(user, "dashboard.view_executive");
    if (err) return err;
    const yearId = Number(url.searchParams.get("academicYearId") || 1);
    const dateFilter = url.searchParams.get("date") || (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
    const totalStudents = await env.DB.prepare(
      `SELECT COUNT(*) as cnt FROM student_academic_records sar
       JOIN students s ON s.id = sar.student_id
       WHERE sar.academic_year_id = ? AND s.status = 'active'`
    ).bind(yearId).first();
    const byStage = await env.DB.prepare(
      `SELECT st.name_ar as stageNameAr, COUNT(*) as count
       FROM student_academic_records sar
       JOIN stages st ON st.id = sar.stage_id
       WHERE sar.academic_year_id = ?
       GROUP BY st.id ORDER BY st.sort_order ASC`
    ).bind(yearId).all();
    const byGrade = await env.DB.prepare(
      `SELECT g.name_ar as gradeNameAr, COUNT(*) as count
       FROM student_academic_records sar
       JOIN grades g ON g.id = sar.grade_id
       WHERE sar.academic_year_id = ?
       GROUP BY g.id ORDER BY g.sort_order ASC`
    ).bind(yearId).all();
    const todayAttendance = await env.DB.prepare(
      `SELECT
        SUM(CASE WHEN status = 'present' THEN 1 ELSE 0 END) as presentCount,
        SUM(CASE WHEN status = 'absent' THEN 1 ELSE 0 END) as absentCount,
        SUM(CASE WHEN status = 'late' THEN 1 ELSE 0 END) as lateCount,
        COUNT(*) as totalMarked
       FROM attendance_records WHERE academic_year_id = ? AND attendance_date = ?`
    ).bind(yearId, dateFilter).first();
    const attendanceTrend = await env.DB.prepare(
      `SELECT attendance_date as date,
              SUM(CASE WHEN status = 'present' THEN 1 ELSE 0 END) as present,
              SUM(CASE WHEN status = 'absent' THEN 1 ELSE 0 END) as absent,
              SUM(CASE WHEN status = 'late' THEN 1 ELSE 0 END) as late
       FROM attendance_records WHERE academic_year_id = ?
       GROUP BY attendance_date ORDER BY attendance_date DESC LIMIT 14`
    ).bind(yearId).all();
    const staffCounts = await env.DB.prepare(
      `SELECT
        SUM(CASE WHEN staff_type = 'teacher' THEN 1 ELSE 0 END) as teachersCount,
        SUM(CASE WHEN staff_type != 'teacher' THEN 1 ELSE 0 END) as employeesCount,
        COUNT(*) as totalStaff
       FROM staff_profiles WHERE status != 'inactive'`
    ).first();
    const leavesCount = await env.DB.prepare(`SELECT COUNT(*) as cnt FROM staff_leaves`).first();
    const announcementsCount = await env.DB.prepare(
      `SELECT COUNT(*) as cnt FROM announcements WHERE academic_year_id = ?`
    ).bind(yearId).first();
    const finance = await env.DB.prepare(
      `SELECT
        COALESCE(SUM(CASE WHEN entry_type = 'tuition_payment' AND status = 'approved' THEN amount ELSE 0 END), 0) as collectedTuition,
        COALESCE(SUM(CASE WHEN entry_type = 'other_revenue' AND status = 'approved' THEN amount ELSE 0 END), 0) as otherRevenue,
        COALESCE(SUM(CASE WHEN entry_type = 'expense' AND status = 'approved' THEN amount ELSE 0 END), 0) as expenses,
        COALESCE(SUM(CASE WHEN entry_type = 'salary_payment' AND status = 'approved' THEN amount ELSE 0 END), 0) as salariesPaid,
        COALESCE(SUM(CASE WHEN direction = 'in' AND status = 'approved' THEN amount ELSE 0 END), 0) -
        COALESCE(SUM(CASE WHEN direction = 'out' AND status = 'approved' THEN amount ELSE 0 END), 0) as cashboxBalance
       FROM financial_ledger WHERE academic_year_id = ?`
    ).bind(yearId).first();
    const expectedTuition = await env.DB.prepare(
      `SELECT COALESCE(SUM(total_amount - discount_amount), 0) as totalNet FROM tuition_plans WHERE academic_year_id = ?`
    ).bind(yearId).first();
    const gradeStats = await env.DB.prepare(
      `SELECT
        SUM(CASE WHEN score >= passing_score THEN 1 ELSE 0 END) as passedEntries,
        SUM(CASE WHEN score < passing_score THEN 1 ELSE 0 END) as failedEntries
       FROM student_grades WHERE academic_year_id = ?`
    ).bind(yearId).first();
    return jsonResponse({
      students: {
        total: totalStudents?.cnt ?? 0,
        byStage: byStage.results,
        byGrade: byGrade.results,
        passedEntries: gradeStats?.passedEntries ?? 0,
        failedEntries: gradeStats?.failedEntries ?? 0
      },
      attendance: {
        date: dateFilter,
        present: todayAttendance?.presentCount ?? 0,
        absent: todayAttendance?.absentCount ?? 0,
        late: todayAttendance?.lateCount ?? 0,
        totalMarked: todayAttendance?.totalMarked ?? 0,
        trend: attendanceTrend.results.reverse()
      },
      finance: {
        collectedTuition: finance?.collectedTuition ?? 0,
        outstandingDebts: Math.max(0, (expectedTuition?.totalNet ?? 0) - (finance?.collectedTuition ?? 0)),
        totalRevenue: (finance?.collectedTuition ?? 0) + (finance?.otherRevenue ?? 0),
        expenses: finance?.expenses ?? 0,
        salariesPaid: finance?.salariesPaid ?? 0,
        cashboxBalance: finance?.cashboxBalance ?? 0
      },
      admin: {
        staff: staffCounts,
        leavesCount: leavesCount?.cnt ?? 0,
        announcementsCount: announcementsCount?.cnt ?? 0
      }
    });
  }
  if (path === "/api/search" && method === "GET") {
    const err = requirePermission(user, "search.global");
    if (err) return err;
    const q = url.searchParams.get("q")?.trim() ?? "";
    const yearId = Number(url.searchParams.get("academicYearId") || 1);
    const stageId = url.searchParams.get("stageId");
    const gradeId = url.searchParams.get("gradeId");
    const sectionId = url.searchParams.get("sectionId");
    if (q.length < 1 && !stageId && !gradeId && !sectionId) {
      return jsonResponse({ students: [], parents: [], staff: [], ledger: [], announcements: [] });
    }
    const like = `%${q}%`;
    let stuSql = `
      SELECT s.id, s.school_code as schoolCode, s.full_name as fullName, s.phone, s.status,
             g.name_ar as gradeNameAr, sec.name as sectionName
      FROM students s
      JOIN student_academic_records sar ON sar.student_id = s.id AND sar.academic_year_id = ?
      JOIN grades g ON g.id = sar.grade_id
      JOIN sections sec ON sec.id = sar.section_id
      WHERE (s.full_name LIKE ? OR s.school_code LIKE ? OR s.phone LIKE ?)
    `;
    const stuBind = [yearId, like, like, like];
    if (stageId) {
      stuSql += ` AND sar.stage_id = ?`;
      stuBind.push(Number(stageId));
    }
    if (gradeId) {
      stuSql += ` AND sar.grade_id = ?`;
      stuBind.push(Number(gradeId));
    }
    if (sectionId) {
      stuSql += ` AND sar.section_id = ?`;
      stuBind.push(Number(sectionId));
    }
    stuSql += ` LIMIT 30`;
    const students = await env.DB.prepare(stuSql).bind(...stuBind).all();
    const parents = user.role === "principal" || user.role === "vice_admin" || user.role === "accountant" ? await env.DB.prepare(
      `SELECT id, full_name as fullName, phone FROM users WHERE role = 'parent' AND (full_name LIKE ? OR phone LIKE ?) LIMIT 20`
    ).bind(like, like).all() : { results: [] };
    const staff = await env.DB.prepare(
      `SELECT id, full_name as fullName, phone, job_title as jobTitle, specialty
       FROM staff_profiles WHERE full_name LIKE ? OR phone LIKE ? OR job_title LIKE ? LIMIT 20`
    ).bind(like, like, like).all();
    const ledger = user.role === "principal" || user.role === "accountant" ? await env.DB.prepare(
      `SELECT id, receipt_number as receiptNumber, entry_type as entryType, amount, beneficiary, description, entry_date as entryDate
             FROM financial_ledger
             WHERE academic_year_id = ? AND (receipt_number LIKE ? OR beneficiary LIKE ? OR description LIKE ?)
             ORDER BY id DESC LIMIT 25`
    ).bind(yearId, like, like, like).all() : { results: [] };
    const announcements = await env.DB.prepare(
      `SELECT id, title, created_at as createdAt FROM announcements WHERE academic_year_id = ? AND (title LIKE ? OR body LIKE ?) LIMIT 15`
    ).bind(yearId, like, like).all();
    return jsonResponse({
      students: students.results,
      parents: parents.results,
      staff: staff.results,
      ledger: ledger.results,
      announcements: announcements.results
    });
  }
  if (path === "/api/files/upload" && method === "POST") {
    const err = requireAuth(user);
    if (err) return err;
    const formData = await request.formData().catch(() => null);
    const file = formData?.get("file");
    if (!file || !(file instanceof File)) {
      return errorResponse("\u0644\u0645 \u064A\u062A\u0645 \u0625\u0631\u0641\u0627\u0642 \u0645\u0644\u0641 \u0635\u0627\u0644\u062D", "Valid file required", 400);
    }
    if (!ALLOWED_UPLOAD_MIMES.has(file.type)) {
      return errorResponse(
        "\u0646\u0648\u0639 \u0627\u0644\u0645\u0644\u0641 \u063A\u064A\u0631 \u0645\u0633\u0645\u0648\u062D. \u0627\u0644\u0623\u0646\u0648\u0627\u0639 \u0627\u0644\u0645\u0633\u0645\u0648\u062D\u0629: JPG, PNG, WEBP, PDF, XLSX, DOCX",
        "Unsupported file MIME type",
        400
      );
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      return errorResponse("\u062D\u062C\u0645 \u0627\u0644\u0645\u0644\u0641 \u064A\u062A\u062C\u0627\u0648\u0632 \u0627\u0644\u062D\u062F \u0627\u0644\u0623\u0642\u0635\u0649 (10 \u0645\u064A\u062C\u0627\u0628\u0627\u064A\u062A)", "File exceeds 10MB limit", 400);
    }
    const rawCategory = String(formData?.get("category") || "general").trim();
    const category = ALLOWED_UPLOAD_CATEGORIES.has(rawCategory) ? rawCategory : "general";
    if (category === "school_branding" && !hasPermission(user.role, "school.manage_settings")) {
      return errorResponse("\u063A\u064A\u0631 \u0645\u0635\u0631\u062D \u0628\u0631\u0641\u0639 \u0645\u0644\u0641\u0627\u062A \u0627\u0644\u0647\u0648\u064A\u0629 \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0629", "Forbidden", 403);
    }
    if (category === "student_photo" && !hasPermission(user.role, "students.manage")) {
      return errorResponse("\u063A\u064A\u0631 \u0645\u0635\u0631\u062D \u0628\u0631\u0641\u0639 \u0635\u0648\u0631 \u0627\u0644\u0637\u0644\u0627\u0628", "Forbidden", 403);
    }
    const rawStudentId = formData?.get("studentId");
    const studentId = rawStudentId && !Number.isNaN(Number(rawStudentId)) ? Number(rawStudentId) : null;
    const visibility = category === "school_branding" ? "public_branding" : "private";
    const safeExt = file.name.split(".").pop()?.replace(/[^a-zA-Z0-9]/g, "").slice(0, 8) || "bin";
    const r2Key = `uploads/${category}/${(/* @__PURE__ */ new Date()).toISOString().slice(0, 10)}/${generateRandomToken(12)}.${safeExt}`;
    const buffer = await file.arrayBuffer();
    await env.BUCKET.put(r2Key, buffer, { httpMetadata: { contentType: file.type } });
    await env.DB.prepare(
      `INSERT INTO r2_objects_meta (r2_key, original_name, mime_type, size_bytes, category, visibility, student_id, uploaded_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(r2Key, file.name, file.type, file.size, category, visibility, studentId, user.id).run();
    await writeAuditLog(env.DB, {
      userId: user.id,
      userName: user.fullName,
      userRole: user.role,
      action: "UPLOAD_R2_FILE",
      entityType: "r2_objects_meta",
      entityId: r2Key,
      newValue: { category, visibility, sizeBytes: file.size, studentId }
    });
    return jsonResponse(
      { key: r2Key, url: `/api/files/${encodeURIComponent(r2Key)}`, name: file.name, visibility, category },
      201
    );
  }
  if (path.startsWith("/api/files/") && method === "GET") {
    const rawKey = decodeURIComponent(path.slice("/api/files/".length));
    if (!rawKey.startsWith("uploads/") || rawKey.includes("..")) {
      return errorResponse("\u0645\u0633\u0627\u0631 \u0645\u0644\u0641 \u063A\u064A\u0631 \u0635\u0627\u0644\u062D", "Invalid file key", 400);
    }
    const meta = await env.DB.prepare(
      `SELECT r2_key as r2Key, original_name as originalName, mime_type as mimeType,
              category, visibility, student_id as studentId, uploaded_by as uploadedBy
       FROM r2_objects_meta WHERE r2_key = ?`
    ).bind(rawKey).first();
    if (meta?.visibility !== "public_branding") {
      const err = requireAuth(user);
      if (err) return err;
      if (user.role === "student" || user.role === "parent") {
        const authorizedIds = await getAuthorizedStudentIdsForUser(env, user);
        const allowedStudentIds = Array.isArray(authorizedIds) ? authorizedIds : [];
        const fileUrlMatch = `/api/files/${encodeURIComponent(rawKey)}`;
        let allowed = false;
        if (meta?.uploadedBy === user.id) {
          allowed = true;
        } else if (meta?.studentId && allowedStudentIds.includes(meta.studentId)) {
          allowed = true;
        } else if (meta?.category === "student_photo") {
          if (allowedStudentIds.length > 0) {
            const stuPhoto = await env.DB.prepare(
              `SELECT id FROM students WHERE photo_url = ? AND id IN (${allowedStudentIds.map(() => "?").join(",")})`
            ).bind(fileUrlMatch, ...allowedStudentIds).first();
            if (stuPhoto) allowed = true;
          }
        } else if (meta?.category === "homework_attachment") {
          if (allowedStudentIds.length > 0) {
            const hwRow = await env.DB.prepare(
              `SELECT h.id FROM homeworks h
               JOIN student_academic_records sar ON sar.section_id = h.section_id AND sar.academic_year_id = h.academic_year_id
               WHERE h.attachment_url = ? AND sar.student_id IN (${allowedStudentIds.map(() => "?").join(",")})
               LIMIT 1`
            ).bind(fileUrlMatch, ...allowedStudentIds).first();
            if (hwRow) allowed = true;
          }
        } else if (meta?.category === "announcement_attachment") {
          const annRow = await env.DB.prepare(
            `SELECT id, target_role as targetRole FROM announcements WHERE attachment_url = ? LIMIT 1`
          ).bind(fileUrlMatch).first();
          if (annRow && (!annRow.targetRole || annRow.targetRole === "all" || annRow.targetRole === user.role)) {
            allowed = true;
          }
        }
        if (!allowed) {
          return errorResponse("\u063A\u064A\u0631 \u0645\u0635\u0631\u062D \u0628\u0627\u0644\u0648\u0635\u0648\u0644 \u0625\u0644\u0649 \u0647\u0630\u0627 \u0627\u0644\u0645\u0644\u0641 \u0627\u0644\u062E\u0627\u0635", "Forbidden: private R2 file", 403);
        }
      }
    }
    const obj = await env.BUCKET.get(rawKey);
    if (!obj) return errorResponse("\u0627\u0644\u0645\u0644\u0641 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F", "File not found", 404);
    return new Response(await obj.arrayBuffer(), {
      headers: {
        "Content-Type": obj.httpMetadata?.contentType || meta?.mimeType || "application/octet-stream",
        "Cache-Control": meta?.visibility === "public_branding" ? "public, max-age=3600" : "private, no-store",
        "X-Content-Type-Options": "nosniff"
      }
    });
  }
  if (path === "/api/excel/validate" && method === "POST") {
    const err = requirePermission(user, "excel.import_export");
    if (err) return err;
    const body = await request.json().catch(() => null);
    if (!body?.importType || !Array.isArray(body.rows)) {
      return errorResponse("\u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u0627\u0633\u062A\u064A\u0631\u0627\u062F \u063A\u064A\u0631 \u0635\u0627\u0644\u062D\u0629", "Invalid import payload", 400);
    }
    const errors = [];
    const validRows = [];
    const seenKeys = /* @__PURE__ */ new Set();
    if (body.importType === "students") {
      const existingCodes = new Set(
        (await env.DB.prepare(`SELECT school_code FROM students`).all()).results.map(
          (r) => r.school_code
        )
      );
      body.rows.forEach((r, idx) => {
        const rowNum = idx + 2;
        const fullName = String(r.fullName ?? r["\u0627\u0644\u0627\u0633\u0645 \u0627\u0644\u0643\u0627\u0645\u0644"] ?? "").trim();
        const schoolCode = String(r.schoolCode ?? r["\u0627\u0644\u0631\u0642\u0645 \u0627\u0644\u0645\u062F\u0631\u0633\u064A"] ?? "").trim();
        const gradeId = Number(r.gradeId ?? r["\u0645\u0639\u0631\u0641 \u0627\u0644\u0635\u0641"] ?? 0);
        const sectionId = Number(r.sectionId ?? r["\u0645\u0639\u0631\u0641 \u0627\u0644\u0634\u0639\u0628\u0629"] ?? 0);
        const stageId = Number(r.stageId ?? r["\u0645\u0639\u0631\u0641 \u0627\u0644\u0645\u0631\u062D\u0644\u0629"] ?? 1);
        if (!fullName || !schoolCode || !gradeId || !sectionId) {
          errors.push({ row: rowNum, message: "\u062D\u0642\u0648\u0644 \u0645\u0637\u0644\u0648\u0628\u0629 \u0646\u0627\u0642\u0635\u0629 (\u0627\u0644\u0627\u0633\u0645\u060C \u0627\u0644\u0631\u0642\u0645 \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u060C \u0627\u0644\u0635\u0641\u060C \u0627\u0644\u0634\u0639\u0628\u0629)" });
          return;
        }
        if (existingCodes.has(schoolCode) || seenKeys.has(schoolCode)) {
          errors.push({ row: rowNum, message: `\u062A\u0643\u0631\u0627\u0631 \u0641\u064A \u0627\u0644\u0631\u0642\u0645 \u0627\u0644\u0645\u062F\u0631\u0633\u064A: ${schoolCode}` });
          return;
        }
        seenKeys.add(schoolCode);
        validRows.push({
          fullName,
          schoolCode,
          gender: String(r.gender ?? r["\u0627\u0644\u062C\u0646\u0633"] ?? "male") === "female" ? "female" : "male",
          phone: String(r.phone ?? r["\u0627\u0644\u0647\u0627\u062A\u0641"] ?? "").trim(),
          address: String(r.address ?? r["\u0627\u0644\u0639\u0646\u0648\u0627\u0646"] ?? "").trim(),
          stageId,
          gradeId,
          sectionId
        });
      });
    } else if (body.importType === "staff") {
      const existingPhones = new Set(
        (await env.DB.prepare(`SELECT phone FROM staff_profiles`).all()).results.map((r) => r.phone)
      );
      body.rows.forEach((r, idx) => {
        const rowNum = idx + 2;
        const fullName = String(r.fullName ?? r["\u0627\u0644\u0627\u0633\u0645"] ?? "").trim();
        const phone = String(r.phone ?? r["\u0631\u0642\u0645 \u0627\u0644\u0647\u0627\u062A\u0641"] ?? "").trim();
        const jobTitle = String(r.jobTitle ?? r["\u0627\u0644\u0645\u0633\u0645\u0649 \u0627\u0644\u0648\u0638\u064A\u0641\u064A"] ?? "").trim();
        const baseSalary = Number(r.baseSalary ?? r["\u0627\u0644\u0631\u0627\u062A\u0628"] ?? 0);
        if (!fullName || !phone || !jobTitle) {
          errors.push({ row: rowNum, message: "\u062D\u0642\u0648\u0644 \u0645\u0637\u0644\u0648\u0628\u0629 \u0646\u0627\u0642\u0635\u0629 (\u0627\u0644\u0627\u0633\u0645\u060C \u0627\u0644\u0647\u0627\u062A\u0641\u060C \u0627\u0644\u0645\u0633\u0645\u0649 \u0627\u0644\u0648\u0638\u064A\u0641\u064A)" });
          return;
        }
        if (existingPhones.has(phone) || seenKeys.has(phone)) {
          errors.push({ row: rowNum, message: `\u062A\u0643\u0631\u0627\u0631 \u0641\u064A \u0631\u0642\u0645 \u0627\u0644\u0647\u0627\u062A\u0641: ${phone}` });
          return;
        }
        seenKeys.add(phone);
        validRows.push({
          fullName,
          phone,
          jobTitle,
          staffType: String(r.staffType ?? "teacher"),
          specialty: String(r.specialty ?? r["\u0627\u0644\u062A\u062E\u0635\u0635"] ?? "").trim(),
          baseSalary: Number.isNaN(baseSalary) ? 0 : baseSalary
        });
      });
    }
    return jsonResponse({ totalRows: body.rows.length, validRows, errors });
  }
  if (path === "/api/excel/commit" && method === "POST") {
    const err = requirePermission(user, "excel.import_export");
    if (err) return err;
    const body = await request.json().catch(() => null);
    if (!body?.importType || !Array.isArray(body.rows) || body.rows.length === 0) {
      return errorResponse("\u0644\u0627 \u062A\u0648\u062C\u062F \u0635\u0641\u0648\u0641 \u0635\u0627\u0644\u062D\u0629 \u0644\u0644\u0627\u0633\u062A\u064A\u0631\u0627\u062F", "No valid rows to import", 400);
    }
    let inserted = 0;
    const yearId = body.academicYearId ?? 1;
    if (body.importType === "students") {
      for (const r of body.rows) {
        const res = await env.DB.prepare(
          `INSERT INTO students (school_code, full_name, gender, phone, address, status) VALUES (?, ?, ?, ?, ?, 'active')`
        ).bind(r.schoolCode, r.fullName, r.gender ?? "male", r.phone ?? "", r.address ?? "").run();
        await env.DB.prepare(
          `INSERT INTO student_academic_records (student_id, academic_year_id, stage_id, grade_id, section_id, enrollment_status)
           VALUES (?, ?, ?, ?, ?, 'enrolled')`
        ).bind(res.meta.last_row_id, yearId, r.stageId ?? 1, r.gradeId, r.sectionId).run();
        inserted++;
      }
    } else if (body.importType === "staff") {
      for (const r of body.rows) {
        await env.DB.prepare(
          `INSERT INTO staff_profiles (full_name, phone, job_title, staff_type, specialty, base_salary, status)
           VALUES (?, ?, ?, ?, ?, ?, 'active')`
        ).bind(r.fullName, r.phone, r.jobTitle, r.staffType ?? "teacher", r.specialty ?? "", r.baseSalary ?? 0).run();
        inserted++;
      }
    }
    await writeAuditLog(env.DB, {
      userId: user.id,
      userName: user.fullName,
      userRole: user.role,
      action: "EXCEL_IMPORT_COMMIT",
      entityType: body.importType,
      newValue: { inserted }
    });
    return jsonResponse({ ok: true, inserted });
  }
  if (path === "/api/audit-logs" && method === "GET") {
    const err = requirePermission(user, "audit.view");
    if (err) return err;
    const action = url.searchParams.get("action");
    let sql = `
      SELECT id, user_id as userId, user_name as userName, user_role as userRole,
             action, entity_type as entityType, entity_id as entityId,
             previous_value as previousValue, new_value as newValue, created_at as createdAt
      FROM audit_logs WHERE 1=1
    `;
    const bindings = [];
    if (action) {
      sql += ` AND action LIKE ?`;
      bindings.push(`%${action}%`);
    }
    sql += ` ORDER BY id DESC LIMIT 250`;
    const rows = await env.DB.prepare(sql).bind(...bindings).all();
    return jsonResponse({ logs: rows.results });
  }
  if (path === "/api/backups" && method === "GET") {
    const err = requirePermission(user, "backup.manage");
    if (err) return err;
    const rows = await env.DB.prepare(
      `SELECT id, backup_type as backupType, checksum_sha256 as checksumSha256,
              records_count as recordsCount, r2_objects_count as r2ObjectsCount,
              size_bytes as sizeBytes, r2_key as r2Key, is_encrypted as isEncrypted,
              created_by_name as createdByName, created_at as createdAt
       FROM backups ORDER BY id DESC`
    ).all();
    return jsonResponse({ backups: rows.results });
  }
  if (path === "/api/backups/create" && method === "POST") {
    const err = requirePermission(user, "backup.manage");
    if (err) return err;
    const snap = await runBackupSnapshot(env, "manual", user.fullName);
    await writeAuditLog(env.DB, {
      userId: user.id,
      userName: user.fullName,
      userRole: user.role,
      action: "CREATE_MANUAL_BACKUP",
      entityType: "backups",
      entityId: snap.id,
      newValue: snap
    });
    return jsonResponse({ backup: snap }, 201);
  }
  const backupDownloadMatch = path.match(/^\/api\/backups\/(\d+)\/download$/);
  if (backupDownloadMatch && method === "GET") {
    const err = requirePermission(user, "backup.manage");
    if (err) return err;
    const row = await env.DB.prepare(`SELECT r2_key, checksum_sha256 FROM backups WHERE id = ?`).bind(Number(backupDownloadMatch[1])).first();
    if (!row) return errorResponse("\u0627\u0644\u0646\u0633\u062E\u0629 \u0627\u0644\u0627\u062D\u062A\u064A\u0627\u0637\u064A\u0629 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F\u0629", "Backup not found", 404);
    const obj = await env.BUCKET.get(row.r2_key);
    if (!obj) return errorResponse("\u0645\u0644\u0641 \u0627\u0644\u0646\u0633\u062E\u0629 \u0627\u0644\u0627\u062D\u062A\u064A\u0627\u0637\u064A\u0629 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F \u0641\u064A R2", "Backup file missing in R2", 404);
    const text = await obj.text();
    const verifiedHash = await sha256Hex(text);
    if (verifiedHash !== row.checksum_sha256) {
      return errorResponse("\u0641\u0634\u0644 \u0627\u0644\u062A\u062D\u0642\u0642 \u0645\u0646 \u0633\u0644\u0627\u0645\u0629 \u0627\u0644\u0646\u0633\u062E\u0629 \u0627\u0644\u0627\u062D\u062A\u064A\u0627\u0637\u064A\u0629 (SHA-256 mismatch)", "Backup integrity check failed", 500);
    }
    let outputText = text;
    try {
      const unwrapped = await unwrapBackupPayload(text, env);
      outputText = JSON.stringify(unwrapped, null, 2);
    } catch (err2) {
      if (err2 instanceof Error && err2.message === "BACKUP_ENCRYPTION_KEY_MISSING") {
        return errorResponse(
          "\u0627\u0644\u0646\u0633\u062E\u0629 \u0645\u0634\u0641\u0631\u0629 \u0648\u0645\u0641\u062A\u0627\u062D BACKUP_ENCRYPTION_KEY \u063A\u064A\u0631 \u0645\u062A\u0648\u0641\u0631 \u0644\u0641\u0643 \u0627\u0644\u062A\u0634\u0641\u064A\u0631",
          "BACKUP_ENCRYPTION_KEY required to decrypt backup",
          400
        );
      }
      throw err2;
    }
    return new Response(outputText, {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="naseej-backup-${backupDownloadMatch[1]}.json"`
      }
    });
  }
  if (path === "/api/backups/verify" && method === "POST") {
    const err = requirePermission(user, "backup.manage");
    if (err) return err;
    const body = await request.json().catch(() => null);
    const row = await env.DB.prepare(`SELECT id, r2_key, checksum_sha256 FROM backups WHERE id = ?`).bind(body?.backupId ?? 0).first();
    if (!row) return errorResponse("\u0627\u0644\u0646\u0633\u062E\u0629 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F\u0629", "Backup not found", 404);
    const obj = await env.BUCKET.get(row.r2_key);
    if (!obj) return jsonResponse({ valid: false, reason: "\u0627\u0644\u0645\u0644\u0641 \u0645\u0641\u0642\u0648\u062F \u0645\u0646 R2" });
    const actualHash = await sha256Hex(await obj.text());
    return jsonResponse({ valid: actualHash === row.checksum_sha256, expected: row.checksum_sha256, actual: actualHash });
  }
  if (path === "/api/backups/restore" && method === "POST") {
    const err = requirePermission(user, "backup.manage");
    if (err) return err;
    const body = await request.json().catch(() => null);
    if (!body?.backupId || !body.confirmRestore) {
      return errorResponse("\u064A\u0631\u062C\u0649 \u062A\u0623\u0643\u064A\u062F \u0627\u0644\u0627\u0633\u062A\u0639\u0627\u062F\u0629 \u0648\u062A\u062D\u062F\u064A\u062F \u0631\u0642\u0645 \u0627\u0644\u0646\u0633\u062E\u0629", "Backup ID and confirmation required", 400);
    }
    const row = await env.DB.prepare(`SELECT r2_key, checksum_sha256 FROM backups WHERE id = ?`).bind(body.backupId).first();
    if (!row) return errorResponse("\u0627\u0644\u0646\u0633\u062E\u0629 \u0627\u0644\u0627\u062D\u062A\u064A\u0627\u0637\u064A\u0629 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F\u0629", "Backup not found", 404);
    const obj = await env.BUCKET.get(row.r2_key);
    if (!obj) return errorResponse("\u0645\u0644\u0641 \u0627\u0644\u0646\u0633\u062E\u0629 \u0645\u0641\u0642\u0648\u062F \u0645\u0646 R2", "Backup file missing in R2", 404);
    const rawText = await obj.text();
    const actualHash = await sha256Hex(rawText);
    if (actualHash !== row.checksum_sha256) {
      return errorResponse("\u062A\u0639\u0630\u0631 \u0627\u0644\u0627\u0633\u062A\u0639\u0627\u062F\u0629: \u062A\u0644\u0641 \u0641\u064A \u0633\u0644\u0627\u0645\u0629 \u0627\u0644\u0646\u0633\u062E\u0629 \u0627\u0644\u0627\u062D\u062A\u064A\u0627\u0637\u064A\u0629", "Checksum mismatch", 400);
    }
    let parsed;
    try {
      parsed = await unwrapBackupPayload(rawText, env);
    } catch (err2) {
      if (err2 instanceof Error && err2.message === "BACKUP_ENCRYPTION_KEY_MISSING") {
        return errorResponse(
          "\u062A\u0639\u0630\u0631 \u0641\u0643 \u062A\u0634\u0641\u064A\u0631 \u0627\u0644\u0646\u0633\u062E\u0629: BACKUP_ENCRYPTION_KEY \u063A\u064A\u0631 \u0645\u0636\u0628\u0648\u0637",
          "BACKUP_ENCRYPTION_KEY missing",
          400
        );
      }
      throw err2;
    }
    for (const file of parsed.r2Files ?? []) {
      const bin = atob(file.base64);
      const arr = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      await env.BUCKET.put(file.key, arr, { httpMetadata: { contentType: file.contentType } });
    }
    const restoreOrder = [
      "school_config",
      "academic_years",
      "stages",
      "grades",
      "sections",
      "subjects",
      "students",
      "student_academic_records",
      "parent_students",
      "staff_profiles",
      "teacher_assignments",
      "staff_leaves",
      "attendance_records",
      "exam_types",
      "student_grades",
      "homeworks",
      "timetable_slots",
      "exam_schedules",
      "behavior_records",
      "tuition_plans",
      "financial_ledger",
      "salary_records",
      "announcements",
      "r2_objects_meta"
    ];
    for (const tbl of [...restoreOrder].reverse()) {
      await env.DB.prepare(`DELETE FROM ${tbl}`).run();
    }
    for (const tbl of restoreOrder) {
      const rows = parsed.database[tbl] ?? [];
      for (const r of rows) {
        const cols = Object.keys(r);
        if (cols.length === 0) continue;
        const placeholders = cols.map(() => "?").join(", ");
        const values = cols.map((c) => r[c]);
        await env.DB.prepare(`INSERT OR REPLACE INTO ${tbl} (${cols.join(", ")}) VALUES (${placeholders})`).bind(...values).run();
      }
    }
    await writeAuditLog(env.DB, {
      userId: user.id,
      userName: user.fullName,
      userRole: user.role,
      action: "RESTORE_BACKUP",
      entityType: "backups",
      entityId: body.backupId
    });
    await invalidateSchoolConfigCache(env);
    return jsonResponse({ ok: true });
  }
  return null;
}
__name(handleOperationRoutes, "handleOperationRoutes");

// src/routes/school.ts
async function handleSchoolRoutes(request, url, ctx) {
  const { env, user } = ctx;
  const path = url.pathname;
  const method = request.method;
  if (path === "/api/school" && method === "GET") {
    const err = requireAuth(user);
    if (err) return err;
    const school = await env.DB.prepare(
      `SELECT id, school_name_ar as schoolNameAr, school_name_en as schoolNameEn,
              instance_code as instanceCode, principal_name as principalName,
              phone, email, address, city, logo_url as logoUrl, stamp_url as stampUrl,
              signature_text as signatureText, currency,
              passing_score_default as passingScoreDefault, max_score_default as maxScoreDefault,
              updated_at as updatedAt
       FROM school_config WHERE id = 1`
    ).first();
    return jsonResponse({ school });
  }
  if (path === "/api/school" && method === "PUT") {
    const err = requirePermission(user, "school.manage_settings");
    if (err) return err;
    const prev = await env.DB.prepare(`SELECT * FROM school_config WHERE id = 1`).first();
    const body = await request.json().catch(() => null);
    if (!body) return errorResponse("\u0628\u064A\u0627\u0646\u0627\u062A \u063A\u064A\u0631 \u0635\u0627\u0644\u062D\u0629", "Invalid payload", 400);
    await env.DB.prepare(
      `UPDATE school_config SET
        school_name_ar = COALESCE(?, school_name_ar),
        school_name_en = COALESCE(?, school_name_en),
        principal_name = COALESCE(?, principal_name),
        phone = COALESCE(?, phone),
        email = COALESCE(?, email),
        address = COALESCE(?, address),
        city = COALESCE(?, city),
        logo_url = COALESCE(?, logo_url),
        stamp_url = COALESCE(?, stamp_url),
        signature_text = COALESCE(?, signature_text),
        passing_score_default = COALESCE(?, passing_score_default),
        max_score_default = COALESCE(?, max_score_default),
        updated_at = datetime('now')
       WHERE id = 1`
    ).bind(
      body.schoolNameAr ?? null,
      body.schoolNameEn ?? null,
      body.principalName ?? null,
      body.phone ?? null,
      body.email ?? null,
      body.address ?? null,
      body.city ?? null,
      body.logoUrl ?? null,
      body.stampUrl ?? null,
      body.signatureText ?? null,
      body.passingScoreDefault ?? null,
      body.maxScoreDefault ?? null
    ).run();
    await writeAuditLog(env.DB, {
      userId: user.id,
      userName: user.fullName,
      userRole: user.role,
      action: "UPDATE_SCHOOL_SETTINGS",
      entityType: "school_config",
      entityId: 1,
      previousValue: prev,
      newValue: body
    });
    await invalidateSchoolConfigCache(env);
    return jsonResponse({ ok: true });
  }
  if (path === "/api/academic-years" && method === "GET") {
    const err = requireAuth(user);
    if (err) return err;
    const years = await env.DB.prepare(
      `SELECT id, name, start_date as startDate, end_date as endDate, status, created_at as createdAt
       FROM academic_years ORDER BY id DESC`
    ).all();
    return jsonResponse({ academicYears: years.results });
  }
  if (path === "/api/academic-years" && method === "POST") {
    const err = requirePermission(user, "school.manage_years_archive");
    if (err) return err;
    const body = await request.json().catch(() => null);
    if (!body?.name?.trim() || !body?.startDate || !body?.endDate) {
      return errorResponse("\u064A\u0631\u062C\u0649 \u062A\u062D\u062F\u064A\u062F \u0627\u0633\u0645 \u0627\u0644\u0633\u0646\u0629 \u0627\u0644\u062F\u0631\u0627\u0633\u064A\u0629 \u0648\u062A\u0627\u0631\u064A\u062E \u0627\u0644\u0628\u062F\u0627\u064A\u0629 \u0648\u0627\u0644\u0646\u0647\u0627\u064A\u0629", "Year name and dates required", 400);
    }
    const res = await env.DB.prepare(
      `INSERT INTO academic_years (name, start_date, end_date, status) VALUES (?, ?, ?, 'upcoming')`
    ).bind(body.name.trim(), body.startDate, body.endDate).run();
    const newYearId = res.meta.last_row_id;
    const activeYear = await env.DB.prepare(`SELECT id FROM academic_years WHERE status = 'active' ORDER BY id DESC LIMIT 1`).first();
    if (activeYear) {
      const sections = await env.DB.prepare(
        `SELECT grade_id, name, room_name, capacity FROM sections WHERE academic_year_id = ?`
      ).bind(activeYear.id).all();
      for (const sec of sections.results) {
        await env.DB.prepare(
          `INSERT OR IGNORE INTO sections (grade_id, academic_year_id, name, room_name, capacity) VALUES (?, ?, ?, ?, ?)`
        ).bind(sec.grade_id, newYearId, sec.name, sec.room_name, sec.capacity).run();
      }
      const examTypes = await env.DB.prepare(
        `SELECT stage_id, name_ar, name_en, category, weight_percent, max_score FROM exam_types WHERE academic_year_id = ?`
      ).bind(activeYear.id).all();
      for (const et of examTypes.results) {
        await env.DB.prepare(
          `INSERT INTO exam_types (academic_year_id, stage_id, name_ar, name_en, category, weight_percent, max_score) VALUES (?, ?, ?, ?, ?, ?, ?)`
        ).bind(newYearId, et.stage_id, et.name_ar, et.name_en, et.category, et.weight_percent, et.max_score).run();
      }
    }
    await writeAuditLog(env.DB, {
      userId: user.id,
      userName: user.fullName,
      userRole: user.role,
      action: "CREATE_ACADEMIC_YEAR",
      entityType: "academic_years",
      entityId: newYearId,
      newValue: body
    });
    return jsonResponse({ id: newYearId }, 201);
  }
  const promoteMatch = path.match(/^\/api\/academic-years\/(\d+)\/activate-and-promote$/);
  if (promoteMatch && method === "POST") {
    const err = requirePermission(user, "school.manage_years_archive");
    if (err) return err;
    const targetYearId = Number(promoteMatch[1]);
    const targetYear = await env.DB.prepare(`SELECT id, name, status FROM academic_years WHERE id = ?`).bind(targetYearId).first();
    if (!targetYear) {
      return errorResponse("\u0627\u0644\u0633\u0646\u0629 \u0627\u0644\u062F\u0631\u0627\u0633\u064A\u0629 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F\u0629", "Academic year not found", 404);
    }
    const currentActive = await env.DB.prepare(`SELECT id, name FROM academic_years WHERE status = 'active' ORDER BY id DESC LIMIT 1`).first();
    let promotedCount = 0;
    let retainedCount = 0;
    let graduatedCount = 0;
    if (currentActive && currentActive.id !== targetYearId) {
      const records = await env.DB.prepare(
        `SELECT sar.id, sar.student_id, sar.stage_id, sar.grade_id, sar.section_id,
                g.sort_order as grade_sort
         FROM student_academic_records sar
         JOIN grades g ON g.id = sar.grade_id
         WHERE sar.academic_year_id = ? AND sar.enrollment_status = 'enrolled'`
      ).bind(currentActive.id).all();
      const allGrades = await env.DB.prepare(
        `SELECT id, stage_id, sort_order FROM grades WHERE is_active = 1 ORDER BY sort_order ASC`
      ).all();
      for (const rec of records.results) {
        const subjStats = await env.DB.prepare(
          `SELECT sg.subject_id,
                  SUM(sg.score * et.weight_percent / NULLIF(sg.max_score, 0)) / NULLIF(SUM(et.weight_percent), 0) * sub.max_score as weighted,
                  sub.passing_score as passing_score
           FROM student_grades sg
           JOIN exam_types et ON et.id = sg.exam_type_id
           JOIN subjects sub ON sub.id = sg.subject_id
           WHERE sg.student_id = ? AND sg.academic_year_id = ?
           GROUP BY sg.subject_id`
        ).bind(rec.student_id, currentActive.id).all();
        const hasRecordedGrades = subjStats.results.length > 0;
        const failedSubjects = subjStats.results.filter(
          (s) => (s.weighted ?? 0) < s.passing_score
        ).length;
        const avg = hasRecordedGrades ? Math.round(
          subjStats.results.reduce((a, b) => a + (b.weighted ?? 0), 0) / subjStats.results.length * 100
        ) / 100 : null;
        const isPassing = !hasRecordedGrades || failedSubjects === 0;
        if (isPassing) {
          const nextGrade = allGrades.results.find((g) => g.sort_order > rec.grade_sort);
          if (!nextGrade) {
            await env.DB.prepare(
              `UPDATE student_academic_records SET enrollment_status = 'graduated', final_average = ? WHERE id = ?`
            ).bind(avg, rec.id).run();
            await env.DB.prepare(`UPDATE students SET status = 'graduated' WHERE id = ?`).bind(rec.student_id).run();
            graduatedCount++;
          } else {
            await env.DB.prepare(
              `UPDATE student_academic_records SET enrollment_status = 'promoted', final_average = ? WHERE id = ?`
            ).bind(avg, rec.id).run();
            let targetSec = await env.DB.prepare(
              `SELECT id FROM sections WHERE grade_id = ? AND academic_year_id = ? ORDER BY id ASC LIMIT 1`
            ).bind(nextGrade.id, targetYearId).first();
            if (!targetSec) {
              const secRes = await env.DB.prepare(
                `INSERT INTO sections (grade_id, academic_year_id, name, room_name, capacity) VALUES (?, ?, '\u0623', '', 35)`
              ).bind(nextGrade.id, targetYearId).run();
              targetSec = { id: secRes.meta.last_row_id };
            }
            await env.DB.prepare(
              `INSERT OR IGNORE INTO student_academic_records (student_id, academic_year_id, stage_id, grade_id, section_id, enrollment_status)
               VALUES (?, ?, ?, ?, ?, 'enrolled')`
            ).bind(rec.student_id, targetYearId, nextGrade.stage_id, nextGrade.id, targetSec.id).run();
            promotedCount++;
          }
        } else {
          await env.DB.prepare(
            `UPDATE student_academic_records SET enrollment_status = 'retained', final_average = ? WHERE id = ?`
          ).bind(avg, rec.id).run();
          let sameSec = await env.DB.prepare(
            `SELECT id FROM sections WHERE grade_id = ? AND academic_year_id = ? ORDER BY id ASC LIMIT 1`
          ).bind(rec.grade_id, targetYearId).first();
          if (!sameSec) {
            const secRes = await env.DB.prepare(
              `INSERT INTO sections (grade_id, academic_year_id, name, room_name, capacity) VALUES (?, ?, '\u0623', '', 35)`
            ).bind(rec.grade_id, targetYearId).run();
            sameSec = { id: secRes.meta.last_row_id };
          }
          await env.DB.prepare(
            `INSERT OR IGNORE INTO student_academic_records (student_id, academic_year_id, stage_id, grade_id, section_id, enrollment_status)
             VALUES (?, ?, ?, ?, ?, 'enrolled')`
          ).bind(rec.student_id, targetYearId, rec.stage_id, rec.grade_id, sameSec.id).run();
          retainedCount++;
        }
      }
      await env.DB.prepare(`UPDATE academic_years SET status = 'archived' WHERE id = ?`).bind(currentActive.id).run();
    }
    await env.DB.prepare(`UPDATE academic_years SET status = 'active' WHERE id = ?`).bind(targetYearId).run();
    await writeAuditLog(env.DB, {
      userId: user.id,
      userName: user.fullName,
      userRole: user.role,
      action: "ARCHIVE_AND_PROMOTE_YEAR",
      entityType: "academic_years",
      entityId: targetYearId,
      previousValue: currentActive,
      newValue: { targetYearId, promotedCount, retainedCount, graduatedCount }
    });
    return jsonResponse({ ok: true, promotedCount, retainedCount, graduatedCount });
  }
  if (path === "/api/structure" && method === "GET") {
    const err = requireAuth(user);
    if (err) return err;
    const yearIdParam = url.searchParams.get("academicYearId");
    let yearId = yearIdParam ? Number(yearIdParam) : 0;
    if (!yearId) {
      const active = await env.DB.prepare(`SELECT id FROM academic_years WHERE status = 'active' ORDER BY id DESC LIMIT 1`).first();
      yearId = active?.id ?? 1;
    }
    const stages = await env.DB.prepare(
      `SELECT id, name_ar as nameAr, name_en as nameEn, code, sort_order as sortOrder, is_active as isActive
       FROM stages ORDER BY sort_order ASC`
    ).all();
    const grades = await env.DB.prepare(
      `SELECT g.id, g.stage_id as stageId, s.name_ar as stageNameAr, s.name_en as stageNameEn,
              g.name_ar as nameAr, g.name_en as nameEn, g.sort_order as sortOrder, g.is_active as isActive
       FROM grades g JOIN stages s ON s.id = g.stage_id
       ORDER BY g.sort_order ASC`
    ).all();
    const sections = await env.DB.prepare(
      `SELECT sec.id, sec.grade_id as gradeId, sec.academic_year_id as academicYearId,
              sec.name, sec.room_name as roomName, sec.capacity,
              g.name_ar as gradeNameAr, st.name_ar as stageNameAr
       FROM sections sec
       JOIN grades g ON g.id = sec.grade_id
       JOIN stages st ON st.id = g.stage_id
       WHERE sec.academic_year_id = ?
       ORDER BY g.sort_order ASC, sec.name ASC`
    ).bind(yearId).all();
    const subjects = await env.DB.prepare(
      `SELECT sub.id, sub.grade_id as gradeId, sub.name_ar as nameAr, sub.name_en as nameEn,
              sub.max_score as maxScore, sub.passing_score as passingScore, sub.is_active as isActive,
              g.name_ar as gradeNameAr
       FROM subjects sub JOIN grades g ON g.id = sub.grade_id
       ORDER BY g.sort_order ASC, sub.id ASC`
    ).all();
    return jsonResponse({
      academicYearId: yearId,
      stages: stages.results,
      grades: grades.results,
      sections: sections.results,
      subjects: subjects.results
    });
  }
  const stageToggleMatch = path.match(/^\/api\/stages\/(\d+)\/toggle$/);
  if (stageToggleMatch && method === "POST") {
    const err = requirePermission(user, "academics.manage_structure");
    if (err) return err;
    const stageId = Number(stageToggleMatch[1]);
    const body = await request.json().catch(() => null);
    await env.DB.prepare(`UPDATE stages SET is_active = ? WHERE id = ?`).bind(body?.isActive ? 1 : 0, stageId).run();
    await writeAuditLog(env.DB, {
      userId: user.id,
      userName: user.fullName,
      userRole: user.role,
      action: "TOGGLE_STAGE",
      entityType: "stages",
      entityId: stageId,
      newValue: body
    });
    return jsonResponse({ ok: true });
  }
  if (path === "/api/grades" && method === "POST") {
    const err = requirePermission(user, "academics.manage_structure");
    if (err) return err;
    const body = await request.json().catch(() => null);
    if (!body?.stageId || !body?.nameAr?.trim()) {
      return errorResponse("\u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u0635\u0641 \u063A\u064A\u0631 \u0645\u0643\u062A\u0645\u0644\u0629", "Stage and grade Arabic name required", 400);
    }
    const res = await env.DB.prepare(
      `INSERT INTO grades (stage_id, name_ar, name_en, sort_order, is_active) VALUES (?, ?, ?, ?, 1)`
    ).bind(body.stageId, body.nameAr.trim(), body.nameEn?.trim() || body.nameAr.trim(), body.sortOrder ?? 99).run();
    return jsonResponse({ id: res.meta.last_row_id }, 201);
  }
  const gradeToggleMatch = path.match(/^\/api\/grades\/(\d+)$/);
  if (gradeToggleMatch && method === "PUT") {
    const err = requirePermission(user, "academics.manage_structure");
    if (err) return err;
    const gradeId = Number(gradeToggleMatch[1]);
    const body = await request.json().catch(() => null);
    await env.DB.prepare(
      `UPDATE grades SET name_ar = COALESCE(?, name_ar), name_en = COALESCE(?, name_en), is_active = COALESCE(?, is_active) WHERE id = ?`
    ).bind(body?.nameAr ?? null, body?.nameEn ?? null, body?.isActive ?? null, gradeId).run();
    return jsonResponse({ ok: true });
  }
  if (path === "/api/sections" && method === "POST") {
    const err = requirePermission(user, "academics.manage_structure");
    if (err) return err;
    const body = await request.json().catch(() => null);
    if (!body?.gradeId || !body?.academicYearId || !body?.name?.trim()) {
      return errorResponse("\u0627\u0644\u0635\u0641 \u0648\u0627\u0644\u0633\u0646\u0629 \u0648\u0627\u0633\u0645 \u0627\u0644\u0634\u0639\u0628\u0629 \u0645\u0637\u0644\u0648\u0628\u0629", "Grade, academic year, and section name required", 400);
    }
    const res = await env.DB.prepare(
      `INSERT INTO sections (grade_id, academic_year_id, name, room_name, capacity) VALUES (?, ?, ?, ?, ?)`
    ).bind(body.gradeId, body.academicYearId, body.name.trim(), body.roomName?.trim() ?? "", body.capacity ?? 35).run();
    await writeAuditLog(env.DB, {
      userId: user.id,
      userName: user.fullName,
      userRole: user.role,
      action: "CREATE_SECTION",
      entityType: "sections",
      entityId: res.meta.last_row_id,
      newValue: body
    });
    return jsonResponse({ id: res.meta.last_row_id }, 201);
  }
  if (path === "/api/subjects" && method === "POST") {
    const err = requirePermission(user, "academics.manage_structure");
    if (err) return err;
    const body = await request.json().catch(() => null);
    if (!body?.gradeId || !body?.nameAr?.trim()) {
      return errorResponse("\u0627\u0644\u0635\u0641 \u0648\u0627\u0633\u0645 \u0627\u0644\u0645\u0627\u062F\u0629 \u0645\u0637\u0644\u0648\u0628\u0627\u0646", "Grade and subject name required", 400);
    }
    const res = await env.DB.prepare(
      `INSERT INTO subjects (grade_id, name_ar, name_en, max_score, passing_score, is_active) VALUES (?, ?, ?, ?, ?, 1)`
    ).bind(
      body.gradeId,
      body.nameAr.trim(),
      body.nameEn?.trim() || body.nameAr.trim(),
      body.maxScore ?? 100,
      body.passingScore ?? 50
    ).run();
    return jsonResponse({ id: res.meta.last_row_id }, 201);
  }
  const subjectUpdateMatch = path.match(/^\/api\/subjects\/(\d+)$/);
  if (subjectUpdateMatch && method === "PUT") {
    const err = requirePermission(user, "academics.manage_structure");
    if (err) return err;
    const subId = Number(subjectUpdateMatch[1]);
    const body = await request.json().catch(() => null);
    await env.DB.prepare(
      `UPDATE subjects SET
        name_ar = COALESCE(?, name_ar),
        max_score = COALESCE(?, max_score),
        passing_score = COALESCE(?, passing_score),
        is_active = COALESCE(?, is_active)
       WHERE id = ?`
    ).bind(body?.nameAr ?? null, body?.maxScore ?? null, body?.passingScore ?? null, body?.isActive ?? null, subId).run();
    return jsonResponse({ ok: true });
  }
  return null;
}
__name(handleSchoolRoutes, "handleSchoolRoutes");

// src/routes/staff.ts
async function handleStaffRoutes(request, url, ctx) {
  const { env, user } = ctx;
  const path = url.pathname;
  const method = request.method;
  if (path === "/api/staff" && method === "GET") {
    const err = requireAuth(user);
    if (err) return err;
    const rows = await env.DB.prepare(
      `SELECT id, user_id as userId, full_name as fullName, phone, national_id as nationalId,
              address, job_title as jobTitle, staff_type as staffType, specialty,
              base_salary as baseSalary, status, hire_date as hireDate
       FROM staff_profiles ORDER BY id DESC`
    ).all();
    return jsonResponse({ staff: rows.results });
  }
  if (path === "/api/staff" && method === "POST") {
    const err = requirePermission(user, "staff.manage");
    if (err) return err;
    const body = await request.json().catch(() => null);
    if (!body?.fullName?.trim() || !body?.phone?.trim() || !body?.jobTitle?.trim()) {
      return errorResponse("\u0627\u0644\u0627\u0633\u0645 \u0648\u0631\u0642\u0645 \u0627\u0644\u0647\u0627\u062A\u0641 \u0648\u0627\u0644\u0645\u0633\u0645\u0649 \u0627\u0644\u0648\u0638\u064A\u0641\u064A \u0645\u0637\u0644\u0648\u0628\u0629", "Name, phone, and job title required", 400);
    }
    const dup = await env.DB.prepare(`SELECT id FROM staff_profiles WHERE phone = ?`).bind(body.phone.trim()).first();
    if (dup) {
      return errorResponse("\u0631\u0642\u0645 \u0627\u0644\u0647\u0627\u062A\u0641 \u0645\u0633\u062C\u0644 \u0644\u0645\u0648\u0638\u0641 \u0622\u062E\u0631", "Staff phone already exists", 409);
    }
    let linkedUserId = null;
    if (body.createUserAccount && body.password && body.password.length >= 6) {
      const existingUser = await env.DB.prepare(`SELECT id FROM users WHERE phone = ?`).bind(body.phone.trim()).first();
      if (existingUser) {
        return errorResponse("\u0631\u0642\u0645 \u0627\u0644\u0647\u0627\u062A\u0641 \u0645\u0631\u062A\u0628\u0637 \u0628\u062D\u0633\u0627\u0628 \u0645\u0633\u062A\u062E\u062F\u0645 \u0645\u0633\u0628\u0642\u0627\u064B", "Phone already registered as user", 409);
      }
      const role = body.accountRole ?? (body.staffType === "teacher" ? "teacher" : "vice_admin");
      const pHash = await hashPassword(body.password);
      const uRes = await env.DB.prepare(
        `INSERT INTO users (phone, full_name, role, password_hash, is_active, must_change_password)
         VALUES (?, ?, ?, ?, 1, 1)`
      ).bind(body.phone.trim(), body.fullName.trim(), role, pHash).run();
      linkedUserId = uRes.meta.last_row_id;
    }
    const res = await env.DB.prepare(
      `INSERT INTO staff_profiles (user_id, full_name, phone, national_id, address, job_title, staff_type, specialty, base_salary, status, hire_date)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)`
    ).bind(
      linkedUserId,
      body.fullName.trim(),
      body.phone.trim(),
      body.nationalId?.trim() ?? "",
      body.address?.trim() ?? "",
      body.jobTitle.trim(),
      body.staffType ?? "teacher",
      body.specialty?.trim() ?? "",
      body.baseSalary ?? 0,
      body.hireDate || (/* @__PURE__ */ new Date()).toISOString().slice(0, 10)
    ).run();
    await writeAuditLog(env.DB, {
      userId: user.id,
      userName: user.fullName,
      userRole: user.role,
      action: "CREATE_STAFF",
      entityType: "staff_profiles",
      entityId: res.meta.last_row_id,
      newValue: { fullName: body.fullName, jobTitle: body.jobTitle, staffType: body.staffType }
    });
    return jsonResponse({ id: res.meta.last_row_id }, 201);
  }
  const staffUpdateMatch = path.match(/^\/api\/staff\/(\d+)$/);
  if (staffUpdateMatch && method === "PUT") {
    const err = requirePermission(user, "staff.manage");
    if (err) return err;
    const staffId = Number(staffUpdateMatch[1]);
    const body = await request.json().catch(() => null);
    if (!body) return errorResponse("\u0628\u064A\u0627\u0646\u0627\u062A \u063A\u064A\u0631 \u0635\u0627\u0644\u062D\u0629", "Invalid payload", 400);
    await env.DB.prepare(
      `UPDATE staff_profiles SET
        full_name = COALESCE(?, full_name),
        phone = COALESCE(?, phone),
        national_id = COALESCE(?, national_id),
        address = COALESCE(?, address),
        job_title = COALESCE(?, job_title),
        specialty = COALESCE(?, specialty),
        base_salary = COALESCE(?, base_salary),
        status = COALESCE(?, status)
       WHERE id = ?`
    ).bind(
      body.fullName ?? null,
      body.phone ?? null,
      body.nationalId ?? null,
      body.address ?? null,
      body.jobTitle ?? null,
      body.specialty ?? null,
      body.baseSalary ?? null,
      body.status ?? null,
      staffId
    ).run();
    await writeAuditLog(env.DB, {
      userId: user.id,
      userName: user.fullName,
      userRole: user.role,
      action: "UPDATE_STAFF",
      entityType: "staff_profiles",
      entityId: staffId,
      newValue: body
    });
    return jsonResponse({ ok: true });
  }
  if (path === "/api/teacher-assignments" && method === "GET") {
    const err = requireAuth(user);
    if (err) return err;
    const yearId = Number(url.searchParams.get("academicYearId") || 1);
    const rows = await env.DB.prepare(
      `SELECT ta.id, ta.teacher_user_id as teacherUserId, u.full_name as teacherName,
              ta.section_id as sectionId, sec.name as sectionName, g.name_ar as gradeNameAr,
              ta.subject_id as subjectId, sub.name_ar as subjectNameAr
       FROM teacher_assignments ta
       JOIN users u ON u.id = ta.teacher_user_id
       JOIN sections sec ON sec.id = ta.section_id
       JOIN grades g ON g.id = sec.grade_id
       JOIN subjects sub ON sub.id = ta.subject_id
       WHERE ta.academic_year_id = ?`
    ).bind(yearId).all();
    return jsonResponse({ assignments: rows.results });
  }
  if (path === "/api/teacher-assignments" && method === "POST") {
    const err = requirePermission(user, "staff.manage");
    if (err) return err;
    const body = await request.json().catch(() => null);
    if (!body?.teacherUserId || !body?.academicYearId || !body?.sectionId || !body?.subjectId) {
      return errorResponse("\u062C\u0645\u064A\u0639 \u0627\u0644\u062D\u0642\u0648\u0644 \u0645\u0637\u0644\u0648\u0628\u0629", "All fields required", 400);
    }
    await env.DB.prepare(
      `INSERT OR IGNORE INTO teacher_assignments (teacher_user_id, academic_year_id, section_id, subject_id)
       VALUES (?, ?, ?, ?)`
    ).bind(body.teacherUserId, body.academicYearId, body.sectionId, body.subjectId).run();
    return jsonResponse({ ok: true }, 201);
  }
  if (path === "/api/leaves" && method === "GET") {
    const err = requirePermission(user, "leaves.manage");
    if (err) return err;
    const rows = await env.DB.prepare(
      `SELECT l.id, l.staff_id as staffId, sp.full_name as staffName, l.leave_type as leaveType,
              l.start_date as startDate, l.end_date as endDate, l.days_count as daysCount,
              l.notes, l.recorded_by as recordedBy, u.full_name as recordedByName, l.created_at as createdAt
       FROM staff_leaves l
       JOIN staff_profiles sp ON sp.id = l.staff_id
       JOIN users u ON u.id = l.recorded_by
       ORDER BY l.id DESC`
    ).all();
    return jsonResponse({ leaves: rows.results });
  }
  if (path === "/api/leaves" && method === "POST") {
    const err = requirePermission(user, "leaves.manage");
    if (err) return err;
    const body = await request.json().catch(() => null);
    if (!body?.staffId || !body?.leaveType || !body?.startDate || !body?.endDate) {
      return errorResponse("\u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u0625\u062C\u0627\u0632\u0629 \u063A\u064A\u0631 \u0645\u0643\u062A\u0645\u0644\u0629", "Leave details required", 400);
    }
    const res = await env.DB.prepare(
      `INSERT INTO staff_leaves (staff_id, leave_type, start_date, end_date, days_count, notes, recorded_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      body.staffId,
      body.leaveType,
      body.startDate,
      body.endDate,
      body.daysCount ?? 1,
      body.notes?.trim() ?? "",
      user.id
    ).run();
    await writeAuditLog(env.DB, {
      userId: user.id,
      userName: user.fullName,
      userRole: user.role,
      action: "RECORD_STAFF_LEAVE",
      entityType: "staff_leaves",
      entityId: res.meta.last_row_id,
      newValue: body
    });
    return jsonResponse({ id: res.meta.last_row_id }, 201);
  }
  return null;
}
__name(handleStaffRoutes, "handleStaffRoutes");

// src/routes/students.ts
async function handleStudentRoutes(request, url, ctx) {
  const { env, user } = ctx;
  const path = url.pathname;
  const method = request.method;
  if (path === "/api/students" && method === "GET") {
    const err = requireAuth(user);
    if (err) return err;
    const yearIdParam = url.searchParams.get("academicYearId");
    let yearId = yearIdParam ? Number(yearIdParam) : 0;
    if (!yearId) {
      const active = await env.DB.prepare(`SELECT id FROM academic_years WHERE status = 'active' ORDER BY id DESC LIMIT 1`).first();
      yearId = active?.id ?? 1;
    }
    const authorizedIds = await getAuthorizedStudentIdsForUser(env, user);
    if (Array.isArray(authorizedIds) && authorizedIds.length === 0) {
      return jsonResponse({ students: [] });
    }
    const sectionId = url.searchParams.get("sectionId");
    const gradeId = url.searchParams.get("gradeId");
    const search = url.searchParams.get("q")?.trim() ?? "";
    let sql = `
      SELECT s.id, s.user_id as userId, s.school_code as schoolCode, s.full_name as fullName,
             s.gender, s.birth_date as birthDate, s.phone, s.address, s.photo_url as photoUrl,
             s.blood_group as bloodGroup, s.health_status as healthStatus, s.allergies,
             s.emergency_contact_name as emergencyContactName, s.emergency_contact_phone as emergencyContactPhone,
             s.status, sar.academic_year_id as academicYearId, sar.stage_id as stageId,
             sar.grade_id as gradeId, sar.section_id as sectionId,
             g.name_ar as gradeNameAr, sec.name as sectionName, st.name_ar as stageNameAr,
             GROUP_CONCAT(pu.full_name, '\u060C ') as parentNames,
             GROUP_CONCAT(pu.phone, '\u060C ') as parentPhones
      FROM students s
      JOIN student_academic_records sar ON sar.student_id = s.id AND sar.academic_year_id = ?
      JOIN grades g ON g.id = sar.grade_id
      JOIN sections sec ON sec.id = sar.section_id
      JOIN stages st ON st.id = sar.stage_id
      LEFT JOIN parent_students ps ON ps.student_id = s.id
      LEFT JOIN users pu ON pu.id = ps.parent_user_id
      WHERE 1=1
    `;
    const bindings = [yearId];
    if (Array.isArray(authorizedIds)) {
      sql += ` AND s.id IN (${authorizedIds.map(() => "?").join(",")})`;
      bindings.push(...authorizedIds);
    }
    if (sectionId) {
      sql += ` AND sar.section_id = ?`;
      bindings.push(Number(sectionId));
    }
    if (gradeId) {
      sql += ` AND sar.grade_id = ?`;
      bindings.push(Number(gradeId));
    }
    if (search) {
      sql += ` AND (s.full_name LIKE ? OR s.school_code LIKE ? OR s.phone LIKE ?)`;
      const like = `%${search}%`;
      bindings.push(like, like, like);
    }
    sql += ` GROUP BY s.id ORDER BY g.sort_order ASC, s.full_name ASC`;
    const rows = await env.DB.prepare(sql).bind(...bindings).all();
    return jsonResponse({ students: rows.results });
  }
  const studentDetailMatch = path.match(/^\/api\/students\/(\d+)$/);
  if (studentDetailMatch && method === "GET") {
    const err = requireAuth(user);
    if (err) return err;
    const studentId = Number(studentDetailMatch[1]);
    const authorizedIds = await getAuthorizedStudentIdsForUser(env, user);
    if (Array.isArray(authorizedIds) && !authorizedIds.includes(studentId)) {
      return errorResponse("\u063A\u064A\u0631 \u0645\u0635\u0631\u062D \u0628\u0639\u0631\u0636 \u0645\u0644\u0641 \u0647\u0630\u0627 \u0627\u0644\u0637\u0627\u0644\u0628", "Forbidden", 403);
    }
    const student = await env.DB.prepare(
      `SELECT s.id, s.user_id as userId, s.school_code as schoolCode, s.full_name as fullName,
              s.gender, s.birth_date as birthDate, s.phone, s.address, s.photo_url as photoUrl,
              s.blood_group as bloodGroup, s.health_status as healthStatus, s.allergies,
              s.emergency_contact_name as emergencyContactName, s.emergency_contact_phone as emergencyContactPhone,
              s.status, s.created_at as createdAt
       FROM students s WHERE s.id = ?`
    ).bind(studentId).first();
    if (!student) return errorResponse("\u0627\u0644\u0637\u0627\u0644\u0628 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F", "Student not found", 404);
    const history = await env.DB.prepare(
      `SELECT sar.id, sar.academic_year_id as academicYearId, ay.name as academicYearName,
              st.name_ar as stageNameAr, g.name_ar as gradeNameAr, sec.name as sectionName,
              sar.enrollment_status as enrollmentStatus, sar.final_average as finalAverage, sar.notes
       FROM student_academic_records sar
       JOIN academic_years ay ON ay.id = sar.academic_year_id
       JOIN stages st ON st.id = sar.stage_id
       JOIN grades g ON g.id = sar.grade_id
       JOIN sections sec ON sec.id = sar.section_id
       WHERE sar.student_id = ?
       ORDER BY ay.id DESC`
    ).bind(studentId).all();
    const parents = await env.DB.prepare(
      `SELECT u.id as parentId, u.full_name as parentName, u.phone as parentPhone, ps.relationship
       FROM parent_students ps JOIN users u ON u.id = ps.parent_user_id
       WHERE ps.student_id = ?`
    ).bind(studentId).all();
    return jsonResponse({ student, academicHistory: history.results, parents: parents.results });
  }
  if (path === "/api/students" && method === "POST") {
    const err = requirePermission(user, "students.manage");
    if (err) return err;
    const body = await request.json().catch(() => null);
    if (!body?.fullName?.trim() || !body?.gradeId || !body?.sectionId || !body?.stageId) {
      return errorResponse("\u0627\u0644\u0627\u0633\u0645 \u0648\u0627\u0644\u0645\u0631\u062D\u0644\u0629 \u0648\u0627\u0644\u0635\u0641 \u0648\u0627\u0644\u0634\u0639\u0628\u0629 \u0645\u0637\u0644\u0648\u0628\u0629", "Student name, stage, grade, and section required", 400);
    }
    let yearId = body.academicYearId ?? 0;
    if (!yearId) {
      const active = await env.DB.prepare(`SELECT id FROM academic_years WHERE status = 'active' ORDER BY id DESC LIMIT 1`).first();
      yearId = active?.id ?? 1;
    }
    const schoolCode = body.schoolCode?.trim() || `ALM-${(/* @__PURE__ */ new Date()).getFullYear()}-${String(Math.floor(1e3 + Math.random() * 9e3))}`;
    const dupCode = await env.DB.prepare(`SELECT id FROM students WHERE school_code = ?`).bind(schoolCode).first();
    if (dupCode) {
      return errorResponse("\u0627\u0644\u0631\u0642\u0645 \u0627\u0644\u0645\u062F\u0631\u0633\u064A \u0645\u0633\u062A\u062E\u062F\u0645 \u0644\u0637\u0627\u0644\u0628 \u0622\u062E\u0631", "School code already exists", 409);
    }
    let studentUserId = null;
    if (body.createStudentAccount && body.phone?.trim() && body.studentPassword && body.studentPassword.length >= 6) {
      const existingUser = await env.DB.prepare(`SELECT id FROM users WHERE phone = ?`).bind(body.phone.trim()).first();
      if (existingUser) {
        return errorResponse("\u0631\u0642\u0645 \u0647\u0627\u062A\u0641 \u0627\u0644\u0637\u0627\u0644\u0628 \u0645\u0633\u062C\u0644 \u0644\u062D\u0633\u0627\u0628 \u0622\u062E\u0631", "Student phone already has an account", 409);
      }
      const pHash = await hashPassword(body.studentPassword);
      const uRes = await env.DB.prepare(
        `INSERT INTO users (phone, full_name, role, password_hash, is_active, must_change_password)
         VALUES (?, ?, 'student', ?, 1, 1)`
      ).bind(body.phone.trim(), body.fullName.trim(), pHash).run();
      studentUserId = uRes.meta.last_row_id;
    }
    const sRes = await env.DB.prepare(
      `INSERT INTO students (
        user_id, school_code, full_name, gender, birth_date, phone, address, photo_url,
        blood_group, health_status, allergies, emergency_contact_name, emergency_contact_phone, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')`
    ).bind(
      studentUserId,
      schoolCode,
      body.fullName.trim(),
      body.gender ?? "male",
      body.birthDate ?? "",
      body.phone?.trim() ?? "",
      body.address?.trim() ?? "",
      body.photoUrl ?? null,
      body.bloodGroup?.trim() ?? "",
      body.healthStatus?.trim() || "\u0633\u0644\u064A\u0645",
      body.allergies?.trim() || "\u0644\u0627 \u064A\u0648\u062C\u062F",
      body.emergencyContactName?.trim() ?? "",
      body.emergencyContactPhone?.trim() ?? ""
    ).run();
    const studentId = sRes.meta.last_row_id;
    await env.DB.prepare(
      `INSERT INTO student_academic_records (student_id, academic_year_id, stage_id, grade_id, section_id, enrollment_status)
       VALUES (?, ?, ?, ?, ?, 'enrolled')`
    ).bind(studentId, yearId, body.stageId, body.gradeId, body.sectionId).run();
    if (body.parentPhone?.trim()) {
      const pPhone = body.parentPhone.trim();
      let parentUser = await env.DB.prepare(`SELECT id, role FROM users WHERE phone = ?`).bind(pPhone).first();
      if (!parentUser && body.parentName?.trim() && body.parentPassword && body.parentPassword.length >= 6) {
        const pHash = await hashPassword(body.parentPassword);
        const puRes = await env.DB.prepare(
          `INSERT INTO users (phone, full_name, role, password_hash, is_active, must_change_password)
           VALUES (?, ?, 'parent', ?, 1, 1)`
        ).bind(pPhone, body.parentName.trim(), pHash).run();
        parentUser = { id: puRes.meta.last_row_id, role: "parent" };
      }
      if (parentUser && parentUser.role === "parent") {
        await env.DB.prepare(
          `INSERT OR IGNORE INTO parent_students (parent_user_id, student_id, relationship) VALUES (?, ?, ?)`
        ).bind(parentUser.id, studentId, body.relationship?.trim() || "\u0648\u0644\u064A \u0627\u0644\u0623\u0645\u0631").run();
      }
    }
    await writeAuditLog(env.DB, {
      userId: user.id,
      userName: user.fullName,
      userRole: user.role,
      action: "CREATE_STUDENT",
      entityType: "students",
      entityId: studentId,
      newValue: { schoolCode, fullName: body.fullName, gradeId: body.gradeId, sectionId: body.sectionId }
    });
    return jsonResponse({ id: studentId, schoolCode }, 201);
  }
  if (studentDetailMatch && method === "PUT") {
    const err = requirePermission(user, "students.manage");
    if (err) return err;
    const studentId = Number(studentDetailMatch[1]);
    const prev = await env.DB.prepare(`SELECT * FROM students WHERE id = ?`).bind(studentId).first();
    if (!prev) return errorResponse("\u0627\u0644\u0637\u0627\u0644\u0628 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F", "Student not found", 404);
    const body = await request.json().catch(() => null);
    if (!body) return errorResponse("\u0628\u064A\u0627\u0646\u0627\u062A \u063A\u064A\u0631 \u0635\u0627\u0644\u062D\u0629", "Invalid payload", 400);
    await env.DB.prepare(
      `UPDATE students SET
        full_name = COALESCE(?, full_name),
        gender = COALESCE(?, gender),
        birth_date = COALESCE(?, birth_date),
        phone = COALESCE(?, phone),
        address = COALESCE(?, address),
        photo_url = COALESCE(?, photo_url),
        blood_group = COALESCE(?, blood_group),
        health_status = COALESCE(?, health_status),
        allergies = COALESCE(?, allergies),
        emergency_contact_name = COALESCE(?, emergency_contact_name),
        emergency_contact_phone = COALESCE(?, emergency_contact_phone),
        status = COALESCE(?, status)
       WHERE id = ?`
    ).bind(
      body.fullName ?? null,
      body.gender ?? null,
      body.birthDate ?? null,
      body.phone ?? null,
      body.address ?? null,
      body.photoUrl ?? null,
      body.bloodGroup ?? null,
      body.healthStatus ?? null,
      body.allergies ?? null,
      body.emergencyContactName ?? null,
      body.emergencyContactPhone ?? null,
      body.status ?? null,
      studentId
    ).run();
    await writeAuditLog(env.DB, {
      userId: user.id,
      userName: user.fullName,
      userRole: user.role,
      action: "UPDATE_STUDENT",
      entityType: "students",
      entityId: studentId,
      previousValue: prev,
      newValue: body
    });
    return jsonResponse({ ok: true });
  }
  const transferMatch = path.match(/^\/api\/students\/(\d+)\/transfer$/);
  if (transferMatch && method === "POST") {
    const err = requirePermission(user, "students.manage");
    if (err) return err;
    const studentId = Number(transferMatch[1]);
    const body = await request.json().catch(() => null);
    if (!body?.academicYearId || !body?.stageId || !body?.gradeId || !body?.sectionId) {
      return errorResponse("\u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u0646\u0642\u0644 \u063A\u064A\u0631 \u0645\u0643\u062A\u0645\u0644\u0629", "Transfer target required", 400);
    }
    const prev = await env.DB.prepare(
      `SELECT stage_id, grade_id, section_id FROM student_academic_records WHERE student_id = ? AND academic_year_id = ?`
    ).bind(studentId, body.academicYearId).first();
    await env.DB.prepare(
      `UPDATE student_academic_records
       SET stage_id = ?, grade_id = ?, section_id = ?, notes = COALESCE(?, notes)
       WHERE student_id = ? AND academic_year_id = ?`
    ).bind(body.stageId, body.gradeId, body.sectionId, body.notes ?? null, studentId, body.academicYearId).run();
    if (body.status) {
      await env.DB.prepare(`UPDATE students SET status = ? WHERE id = ?`).bind(body.status, studentId).run();
    }
    await writeAuditLog(env.DB, {
      userId: user.id,
      userName: user.fullName,
      userRole: user.role,
      action: "TRANSFER_STUDENT",
      entityType: "student_academic_records",
      entityId: studentId,
      previousValue: prev,
      newValue: body
    });
    return jsonResponse({ ok: true });
  }
  if (path === "/api/parents" && method === "GET") {
    const err = requirePermission(user, "parents.manage");
    if (err) return err;
    const parents = await env.DB.prepare(
      `SELECT u.id, u.full_name as fullName, u.phone, u.is_active as isActive, u.created_at as createdAt
       FROM users u WHERE u.role = 'parent' ORDER BY u.id DESC`
    ).all();
    const links = await env.DB.prepare(
      `SELECT ps.parent_user_id as parentId, pu.full_name as parentName, pu.phone as parentPhone,
              ps.student_id as studentId, s.full_name as studentName, s.school_code as schoolCode,
              ps.relationship, g.name_ar as gradeNameAr, sec.name as sectionName
       FROM parent_students ps
       JOIN users pu ON pu.id = ps.parent_user_id
       JOIN students s ON s.id = ps.student_id
       LEFT JOIN student_academic_records sar ON sar.student_id = s.id
       LEFT JOIN academic_years ay ON ay.id = sar.academic_year_id AND ay.status = 'active'
       LEFT JOIN grades g ON g.id = sar.grade_id
       LEFT JOIN sections sec ON sec.id = sar.section_id
       GROUP BY ps.parent_user_id, ps.student_id`
    ).all();
    return jsonResponse({ parents: parents.results, links: links.results });
  }
  if (path === "/api/parents/link" && method === "POST") {
    const err = requirePermission(user, "parents.manage");
    if (err) return err;
    const body = await request.json().catch(() => null);
    if (!body?.parentUserId || !body?.studentId) {
      return errorResponse("\u064A\u0631\u062C\u0649 \u062A\u062D\u062F\u064A\u062F \u0648\u0644\u064A \u0627\u0644\u0623\u0645\u0631 \u0648\u0627\u0644\u0637\u0627\u0644\u0628", "Parent and student required", 400);
    }
    await env.DB.prepare(
      `INSERT OR IGNORE INTO parent_students (parent_user_id, student_id, relationship) VALUES (?, ?, ?)`
    ).bind(body.parentUserId, body.studentId, body.relationship?.trim() || "\u0648\u0644\u064A \u0627\u0644\u0623\u0645\u0631").run();
    await writeAuditLog(env.DB, {
      userId: user.id,
      userName: user.fullName,
      userRole: user.role,
      action: "LINK_PARENT_STUDENT",
      entityType: "parent_students",
      entityId: `${body.parentUserId}-${body.studentId}`,
      newValue: body
    });
    return jsonResponse({ ok: true }, 201);
  }
  if (path === "/api/parents/link" && method === "DELETE") {
    const err = requirePermission(user, "parents.manage");
    if (err) return err;
    const parentId = Number(url.searchParams.get("parentUserId"));
    const studentId = Number(url.searchParams.get("studentId"));
    await env.DB.prepare(`DELETE FROM parent_students WHERE parent_user_id = ? AND student_id = ?`).bind(parentId, studentId).run();
    return jsonResponse({ ok: true });
  }
  return null;
}
__name(handleStudentRoutes, "handleStudentRoutes");

// src/index.ts
function resolveAllowedCorsOrigin(request, url, env) {
  const origin = request.headers.get("Origin");
  if (!origin) return null;
  if (origin === url.origin) return origin;
  try {
    const parsed = new URL(origin);
    if (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1") {
      return origin;
    }
  } catch {
    return null;
  }
  const configured = (env.ALLOWED_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean);
  if (configured.includes(origin)) {
    return origin;
  }
  return null;
}
__name(resolveAllowedCorsOrigin, "resolveAllowedCorsOrigin");
function withCorsHeaders(response, allowedOrigin) {
  if (!allowedOrigin) return response;
  const headers = new Headers(response.headers);
  headers.set("Access-Control-Allow-Origin", allowedOrigin);
  headers.set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
  headers.set("Access-Control-Allow-Headers", "Content-Type, Authorization");
  headers.set("Vary", "Origin");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
}
__name(withCorsHeaders, "withCorsHeaders");
var index_default = {
  async fetch(request, env) {
    const rawUrl = new URL(request.url);
    const normalizedPathname = !rawUrl.pathname.startsWith("/api/files/") && rawUrl.pathname.length > 1 && rawUrl.pathname.endsWith("/") ? rawUrl.pathname.slice(0, -1) : rawUrl.pathname;
    const url = new URL(rawUrl.toString());
    url.pathname = normalizedPathname;
    const allowedOrigin = resolveAllowedCorsOrigin(request, url, env);
    if (!url.pathname.startsWith("/api/") && url.pathname !== "/api") {
      if (env.ASSETS) {
        return env.ASSETS.fetch(request);
      }
      return errorResponse("\u0627\u0644\u0645\u0633\u0627\u0631 \u0627\u0644\u0645\u0637\u0644\u0648\u0628 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F", "Route not found", 404);
    }
    if (request.method === "OPTIONS") {
      const headers = new Headers();
      if (allowedOrigin) {
        headers.set("Access-Control-Allow-Origin", allowedOrigin);
        headers.set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
        headers.set("Access-Control-Allow-Headers", "Content-Type, Authorization");
        headers.set("Access-Control-Max-Age", "86400");
        headers.set("Vary", "Origin");
      }
      return new Response(null, { status: 204, headers });
    }
    if (url.pathname === "/api/health" && request.method === "GET") {
      let dbOk = false;
      let bucketOk = false;
      let kvOk = false;
      try {
        const row = await env.DB.prepare("SELECT 1 as ok").first();
        dbOk = row?.ok === 1;
      } catch {
        dbOk = false;
      }
      try {
        await env.BUCKET.list({ prefix: "health-check/" });
        bucketOk = true;
      } catch {
        bucketOk = false;
      }
      try {
        if (env.KV) {
          await env.KV.get("health:ping");
          kvOk = true;
        }
      } catch {
        kvOk = false;
      }
      return withCorsHeaders(
        jsonResponse(
          {
            ok: dbOk && bucketOk,
            instanceCode: env.SCHOOL_INSTANCE_CODE || "AL_MUMAYIZEEN_01",
            bindings: { DB: dbOk, BUCKET: bucketOk, KV: kvOk }
          },
          dbOk && bucketOk ? 200 : 503
        ),
        allowedOrigin
      );
    }
    try {
      const user = await authenticateRequest(request, env);
      const allowedWhileMustChange = /* @__PURE__ */ new Set([
        "/api/auth/me",
        "/api/auth/change-password",
        "/api/auth/logout",
        "/api/auth/bootstrap-status",
        "/api/auth/bootstrap-admin",
        "/api/auth/login",
        "/api/auth/verify-reset-code",
        "/api/auth/request-password-reset"
      ]);
      if (user && user.mustChangePassword === 1 && !allowedWhileMustChange.has(url.pathname)) {
        return withCorsHeaders(
          errorResponse(
            "\u064A\u062C\u0628 \u062A\u0639\u064A\u064A\u0646 \u0643\u0644\u0645\u0629 \u0645\u0631\u0648\u0631 \u062C\u062F\u064A\u062F\u0629 \u0642\u0628\u0644 \u0645\u062A\u0627\u0628\u0639\u0629 \u0627\u0633\u062A\u062E\u062F\u0627\u0645 \u0627\u0644\u0646\u0638\u0627\u0645",
            "Password change required before accessing resources",
            403
          ),
          allowedOrigin
        );
      }
      const ctx = { env, user };
      const handlers = [
        handleAuthRoutes,
        handleSchoolRoutes,
        handleStudentRoutes,
        handleStaffRoutes,
        handleAcademicRoutes,
        handleFinanceRoutes,
        handleCommunicationRoutes,
        handleOperationRoutes
      ];
      for (const handler of handlers) {
        const res = await handler(request, url, ctx);
        if (res) return withCorsHeaders(res, allowedOrigin);
      }
      return withCorsHeaders(
        errorResponse("\u0627\u0644\u0645\u0633\u0627\u0631 \u0627\u0644\u0645\u0637\u0644\u0648\u0628 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F", "API endpoint not found", 404),
        allowedOrigin
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Unexpected server error";
      console.error("Worker Error:", msg);
      return withCorsHeaders(
        errorResponse("\u062D\u062F\u062B \u062E\u0637\u0623 \u062F\u0627\u062E\u0644\u064A \u0641\u064A \u0627\u0644\u062E\u0627\u062F\u0645", "Internal server error", 500),
        allowedOrigin
      );
    }
  },
  async scheduled(_event, env) {
    const snap = await runBackupSnapshot(env, "scheduled_daily", "\u0627\u0644\u0646\u0638\u0627\u0645 \u0627\u0644\u062A\u0644\u0642\u0627\u0626\u064A \u0627\u0644\u064A\u0648\u0645\u064A");
    await writeAuditLog(env.DB, {
      userId: null,
      userName: "\u0627\u0644\u0646\u0638\u0627\u0645 \u0627\u0644\u062A\u0644\u0642\u0627\u0626\u064A \u0627\u0644\u064A\u0648\u0645\u064A",
      userRole: "system",
      action: "SCHEDULED_DAILY_BACKUP",
      entityType: "backups",
      entityId: snap.id,
      newValue: snap
    });
  }
};
export {
  index_default as default
};
//# sourceMappingURL=index.js.map
