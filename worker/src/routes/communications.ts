import { getAuthorizedStudentIdsForUser, requireAuth, requirePermission } from '../lib/auth';
import { writeAuditLog } from '../lib/audit';
import { createNotification } from '../lib/notifications';
import { errorResponse, etagJsonResponse, jsonResponse, type RequestContext } from '../types';

export async function handleCommunicationRoutes(
  request: Request,
  url: URL,
  ctx: RequestContext
): Promise<Response | null> {
  const { env, user } = ctx;
  const path = url.pathname;
  const method = request.method;

  // 1. Announcements
  if (path === '/api/announcements' && method === 'GET') {
    const err = requireAuth(user);
    if (err) return err;

    const yearId = Number(url.searchParams.get('academicYearId') || 1);

    if (user!.role === 'principal' || user!.role === 'vice_admin') {
      const limit = Math.min(Math.max(Number(url.searchParams.get('limit') || 0), 0), 200);
      const offset = Math.max(Number(url.searchParams.get('offset') || 0), 0);
      let sql = `SELECT a.id, a.academic_year_id as academicYearId, a.title, a.body,
                a.target_role as targetRole, a.target_stage_id as targetStageId,
                a.target_grade_id as targetGradeId, a.target_section_id as targetSectionId,
                a.attachment_url as attachmentUrl, a.attachment_name as attachmentName,
                a.created_by as createdBy, u.full_name as createdByName, a.created_at as createdAt,
                (SELECT COUNT(*) FROM announcement_reads ar WHERE ar.announcement_id = a.id) as readCount,
                (SELECT COUNT(*) FROM users tu WHERE tu.is_active = 1 AND (a.target_role IS NULL OR a.target_role = 'all' OR tu.role = a.target_role)) as targetCount,
                EXISTS(SELECT 1 FROM announcement_reads ar2 WHERE ar2.announcement_id = a.id AND ar2.user_id = ?) as isReadByMe
         FROM announcements a JOIN users u ON u.id = a.created_by
         WHERE a.academic_year_id = ? ORDER BY a.id DESC`;
      const bind: unknown[] = [user!.id, yearId];
      if (limit > 0) {
        sql += ` LIMIT ? OFFSET ?`;
        bind.push(limit, offset);
      }
      const rows = await env.DB.prepare(sql).bind(...bind).all();
      return etagJsonResponse(request, { announcements: rows.results });
    }

    // Filter announcements relevant to user role or their student/children's stage/grade/section
    const authorizedIds = await getAuthorizedStudentIdsForUser(env, user!);
    let studentScopes: Array<{ stageId: number; gradeId: number; sectionId: number }> = [];
    if (Array.isArray(authorizedIds) && authorizedIds.length > 0) {
      const scRows = await env.DB.prepare(
        `SELECT stage_id as stageId, grade_id as gradeId, section_id as sectionId
         FROM student_academic_records WHERE academic_year_id = ? AND student_id IN (${authorizedIds.map(() => '?').join(',')})`
      )
        .bind(yearId, ...authorizedIds)
        .all<{ stageId: number; gradeId: number; sectionId: number }>();
      studentScopes = scRows.results;
    }

    const allRows = await env.DB.prepare(
      `SELECT a.id, a.academic_year_id as academicYearId, a.title, a.body,
              a.target_role as targetRole, a.target_stage_id as targetStageId,
              a.target_grade_id as targetGradeId, a.target_section_id as targetSectionId,
              a.attachment_url as attachmentUrl, a.attachment_name as attachmentName,
              a.created_by as createdBy, u.full_name as createdByName, a.created_at as createdAt,
              EXISTS(SELECT 1 FROM announcement_reads ar WHERE ar.announcement_id = a.id AND ar.user_id = ?) as isReadByMe
       FROM announcements a JOIN users u ON u.id = a.created_by
       WHERE a.academic_year_id = ? ORDER BY a.id DESC`
    )
      .bind(user!.id, yearId)
      .all<{
        id: number;
        targetRole: string | null;
        targetStageId: number | null;
        targetGradeId: number | null;
        targetSectionId: number | null;
      }>();

    const filtered = allRows.results.filter((a) => {
      if (a.targetRole && a.targetRole !== 'all' && a.targetRole !== user!.role) return false;
      if (!a.targetStageId && !a.targetGradeId && !a.targetSectionId) return true;
      return studentScopes.some(
        (s) =>
          (!a.targetStageId || a.targetStageId === s.stageId) &&
          (!a.targetGradeId || a.targetGradeId === s.gradeId) &&
          (!a.targetSectionId || a.targetSectionId === s.sectionId)
      );
    });

    return etagJsonResponse(request, { announcements: filtered });
  }

  const annReadMatch = path.match(/^\/api\/announcements\/(\d+)\/read$/);
  if (annReadMatch && method === 'POST') {
    const err = requireAuth(user);
    if (err) return err;
    const annId = Number(annReadMatch[1]);
    await env.DB.prepare(
      `INSERT OR IGNORE INTO announcement_reads (announcement_id, user_id) VALUES (?, ?)`
    )
      .bind(annId, user!.id)
      .run();
    await env.DB.prepare(
      `UPDATE notifications SET is_read = 1 WHERE user_id = ? AND related_type = 'announcement' AND related_id = ?`
    )
      .bind(user!.id, annId)
      .run();
    return jsonResponse({ ok: true });
  }

  const annReadsListMatch = path.match(/^\/api\/announcements\/(\d+)\/reads$/);
  if (annReadsListMatch && method === 'GET') {
    const err = requirePermission(user, 'communications.post_announcement');
    if (err) return err;
    const annId = Number(annReadsListMatch[1]);
    const ann = await env.DB.prepare(`SELECT id, title, target_role as targetRole FROM announcements WHERE id = ?`)
      .bind(annId)
      .first<{ id: number; title: string; targetRole: string | null }>();
    if (!ann) return errorResponse('الإعلان غير موجود', 'Announcement not found', 404);

    const readers = await env.DB.prepare(
      `SELECT u.id as userId, u.full_name as fullName, u.role, u.phone, ar.read_at as readAt
       FROM announcement_reads ar
       JOIN users u ON u.id = ar.user_id
       WHERE ar.announcement_id = ?
       ORDER BY ar.read_at DESC`
    )
      .bind(annId)
      .all();

    let unreadSql = `SELECT id as userId, full_name as fullName, role, phone FROM users WHERE is_active = 1 AND id NOT IN (SELECT user_id FROM announcement_reads WHERE announcement_id = ?)`;
    const unreadBind: unknown[] = [annId];
    if (ann.targetRole && ann.targetRole !== 'all') {
      unreadSql += ` AND role = ?`;
      unreadBind.push(ann.targetRole);
    }
    unreadSql += ` ORDER BY role ASC, full_name ASC LIMIT 100`;
    const unread = await env.DB.prepare(unreadSql).bind(...unreadBind).all();

    return jsonResponse({
      announcement: ann,
      readers: readers.results,
      unread: unread.results,
    });
  }

  if (path === '/api/announcements' && method === 'POST') {
    const err = requirePermission(user, 'communications.post_announcement');
    if (err) return err;

    const body = (await request.json().catch(() => null)) as {
      academicYearId?: number;
      title?: string;
      body?: string;
      targetRole?: string;
      targetStageId?: number | null;
      targetGradeId?: number | null;
      targetSectionId?: number | null;
      attachmentUrl?: string | null;
      attachmentName?: string | null;
    } | null;

    if (!body?.academicYearId || !body?.title?.trim() || !body?.body?.trim()) {
      return errorResponse('عنوان الإعلان ونصه مطلوبان', 'Announcement title and body required', 400);
    }

    const res = await env.DB.prepare(
      `INSERT INTO announcements (
        academic_year_id, title, body, target_role, target_stage_id, target_grade_id, target_section_id,
        attachment_url, attachment_name, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        body.academicYearId,
        body.title.trim(),
        body.body.trim(),
        body.targetRole || 'all',
        body.targetStageId ?? null,
        body.targetGradeId ?? null,
        body.targetSectionId ?? null,
        body.attachmentUrl ?? null,
        body.attachmentName ?? null,
        user!.id
      )
      .run();

    // Dispatch in-app notifications to matching active users
    let userSql = `SELECT id FROM users WHERE is_active = 1`;
    const userBind: unknown[] = [];
    if (body.targetRole && body.targetRole !== 'all') {
      userSql += ` AND role = ?`;
      userBind.push(body.targetRole);
    }
    const targetUsers = await env.DB.prepare(userSql).bind(...userBind).all<{ id: number }>();
    for (const u of targetUsers.results) {
      await createNotification(env, {
        userId: u.id,
        category: 'announcements',
        title: `إعلان مدرسي: ${body.title.trim()}`,
        body: body.body.trim().slice(0, 140),
        relatedType: 'announcement',
        relatedId: res.meta.last_row_id,
        execCtx: ctx.execCtx,
      });
    }

    await writeAuditLog(env.DB, {
      userId: user!.id,
      userName: user!.fullName,
      userRole: user!.role,
      action: 'CREATE_ANNOUNCEMENT',
      entityType: 'announcements',
      entityId: res.meta.last_row_id,
      newValue: { title: body.title, targetRole: body.targetRole },
    });

    return jsonResponse({ id: res.meta.last_row_id }, 201);
  }

  // 2. Administrative Messages (Strictly Admin -> User; NO Teacher<->Parent or Public Chat!)
  if (path === '/api/messages' && method === 'GET') {
    const err = requireAuth(user);
    if (err) return err;

    const isAdminSender = user!.role === 'principal' || user!.role === 'vice_admin' || user!.role === 'accountant';
    const sql = isAdminSender
      ? `SELECT m.id, m.sender_id as senderId, su.full_name as senderName,
                m.recipient_user_id as recipientUserId, ru.full_name as recipientName,
                m.subject, m.body, m.is_read as isRead, m.created_at as createdAt
         FROM admin_messages m
         JOIN users su ON su.id = m.sender_id
         JOIN users ru ON ru.id = m.recipient_user_id
         WHERE m.sender_id = ? OR m.recipient_user_id = ?
         ORDER BY m.id DESC`
      : `SELECT m.id, m.sender_id as senderId, su.full_name as senderName,
                m.recipient_user_id as recipientUserId, ru.full_name as recipientName,
                m.subject, m.body, m.is_read as isRead, m.created_at as createdAt
         FROM admin_messages m
         JOIN users su ON su.id = m.sender_id
         JOIN users ru ON ru.id = m.recipient_user_id
         WHERE m.recipient_user_id = ?
         ORDER BY m.id DESC`;

    const rows = isAdminSender
      ? await env.DB.prepare(sql).bind(user!.id, user!.id).all()
      : await env.DB.prepare(sql).bind(user!.id).all();

    return etagJsonResponse(request, { messages: rows.results });
  }

  if (path === '/api/messages' && method === 'POST') {
    const err = requirePermission(user, 'communications.send_admin_message');
    if (err) return err;

    const body = (await request.json().catch(() => null)) as {
      recipientUserId?: number;
      subject?: string;
      body?: string;
    } | null;

    if (!body?.recipientUserId || !body?.subject?.trim() || !body?.body?.trim()) {
      return errorResponse('المستلم والموضوع ونص الرسالة مطلوبة', 'Recipient, subject, and body required', 400);
    }

    const res = await env.DB.prepare(
      `INSERT INTO admin_messages (sender_id, recipient_user_id, subject, body, is_read)
       VALUES (?, ?, ?, ?, 0)`
    )
      .bind(user!.id, body.recipientUserId, body.subject.trim(), body.body.trim())
      .run();

    await createNotification(env, {
      userId: body.recipientUserId,
      category: 'admin_message',
      title: `رسالة إدارية: ${body.subject.trim()}`,
      body: body.body.trim().slice(0, 120),
      relatedType: 'admin_message',
      relatedId: res.meta.last_row_id,
      execCtx: ctx.execCtx,
    });

    return jsonResponse({ id: res.meta.last_row_id }, 201);
  }

  const readMsgMatch = path.match(/^\/api\/messages\/(\d+)\/read$/);
  if (readMsgMatch && method === 'PATCH') {
    const err = requireAuth(user);
    if (err) return err;
    await env.DB.prepare(`UPDATE admin_messages SET is_read = 1 WHERE id = ? AND recipient_user_id = ?`)
      .bind(Number(readMsgMatch[1]), user!.id)
      .run();
    return jsonResponse({ ok: true });
  }

  // 3. In-App Notification Center
  if (path === '/api/notifications' && method === 'GET') {
    const err = requireAuth(user);
    if (err) return err;

    const rows = await env.DB.prepare(
      `SELECT id, user_id as userId, category, title, body, related_type as relatedType,
              related_id as relatedId, is_read as isRead, created_at as createdAt
       FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 100`
    )
      .bind(user!.id)
      .all();

    const unreadCount = await env.DB.prepare(
      `SELECT COUNT(*) as cnt FROM notifications WHERE user_id = ? AND is_read = 0`
    )
      .bind(user!.id)
      .first<{ cnt: number }>();

    return etagJsonResponse(request, { notifications: rows.results, unreadCount: unreadCount?.cnt ?? 0 });
  }

  const readNotifMatch = path.match(/^\/api\/notifications\/(\d+)\/read$/);
  if (readNotifMatch && method === 'PATCH') {
    const err = requireAuth(user);
    if (err) return err;
    await env.DB.prepare(`UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?`)
      .bind(Number(readNotifMatch[1]), user!.id)
      .run();
    return jsonResponse({ ok: true });
  }

  if (path === '/api/notifications/read-all' && method === 'POST') {
    const err = requireAuth(user);
    if (err) return err;
    await env.DB.prepare(`UPDATE notifications SET is_read = 1 WHERE user_id = ?`).bind(user!.id).run();
    return jsonResponse({ ok: true });
  }

  return null;
}
