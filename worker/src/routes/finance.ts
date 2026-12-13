import { getAuthorizedStudentIdsForUser, requireAnyPermission, requirePermission } from '../lib/auth';
import { writeAuditLog } from '../lib/audit';
import { notifyStudentAndParents } from '../lib/notifications';
import { errorResponse, etagJsonResponse, jsonResponse, type RequestContext, type WorkerEnv } from '../types';

async function generateReceiptNumber(env: WorkerEnv): Promise<string> {
  const year = new Date().getFullYear();
  const countRow = await env.DB.prepare(`SELECT COUNT(*) as cnt FROM financial_ledger WHERE receipt_number IS NOT NULL`)
    .first<{ cnt: number }>();
  const seq = String((countRow?.cnt ?? 0) + 1).padStart(5, '0');
  return `REC-${year}-${seq}`;
}

export async function handleFinanceRoutes(
  request: Request,
  url: URL,
  ctx: RequestContext
): Promise<Response | null> {
  const { env, user } = ctx;
  const path = url.pathname;
  const method = request.method;

  // 1. Tuition Plans (Admin/Accountant OR Parent viewing own children)
  if (path === '/api/finance/tuition' && method === 'GET') {
    const err = requireAnyPermission(user, ['finance.manage', 'finance.view_reports', 'finance.view_own_or_children']);
    if (err) return err;

    const yearId = Number(url.searchParams.get('academicYearId') || 1);
    const authorizedIds = await getAuthorizedStudentIdsForUser(env, user!);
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
    const bindings: unknown[] = [yearId];

    if (Array.isArray(authorizedIds)) {
      sql += ` AND tp.student_id IN (${authorizedIds.map(() => '?').join(',')})`;
      bindings.push(...authorizedIds);
    }

    sql += ` ORDER BY s.full_name ASC`;
    const rows = await env.DB.prepare(sql).bind(...bindings).all<{
      id: number;
      studentId: number;
      studentName: string;
      schoolCode: string;
      academicYearId: number;
      totalAmount: number;
      discountAmount: number;
      discountReason: string;
      netAmount: number;
      paidAmount: number;
      notes: string;
    }>();

    const plans = rows.results.map((r) => ({
      ...r,
      remainingAmount: Math.max(0, r.netAmount - r.paidAmount),
    }));

    return jsonResponse({ plans });
  }

  if (path === '/api/finance/tuition' && method === 'POST') {
    const err = requirePermission(user, 'finance.manage');
    if (err) return err;

    const body = (await request.json().catch(() => null)) as {
      studentId?: number;
      academicYearId?: number;
      totalAmount?: number;
      discountAmount?: number;
      discountReason?: string;
      notes?: string;
    } | null;

    if (!body?.studentId || !body?.academicYearId || body.totalAmount === undefined || body.totalAmount < 0) {
      return errorResponse('بيانات القسط الدراسي غير صالحة', 'Invalid tuition plan data', 400);
    }

    const discount = Math.max(0, Number(body.discountAmount ?? 0));
    if (discount > body.totalAmount) {
      return errorResponse('لا يمكن أن يتجاوز الخصم قيمة القسط الكلي', 'Discount cannot exceed total amount', 400);
    }

    await env.DB.prepare(
      `INSERT INTO tuition_plans (student_id, academic_year_id, total_amount, discount_amount, discount_reason, notes)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(student_id, academic_year_id) DO UPDATE SET
         total_amount = excluded.total_amount,
         discount_amount = excluded.discount_amount,
         discount_reason = excluded.discount_reason,
         notes = excluded.notes`
    )
      .bind(
        body.studentId,
        body.academicYearId,
        body.totalAmount,
        discount,
        body.discountReason?.trim() ?? '',
        body.notes?.trim() ?? ''
      )
      .run();

    await writeAuditLog(env.DB, {
      userId: user!.id,
      userName: user!.fullName,
      userRole: user!.role,
      action: 'UPSERT_TUITION_PLAN',
      entityType: 'tuition_plans',
      entityId: `${body.studentId}:${body.academicYearId}`,
      newValue: body,
    });

    return jsonResponse({ ok: true }, 201);
  }

  // 2. Tuition Payment + Official Receipt (Duplicate-guarded via idempotencyKey)
  if (path === '/api/finance/payments' && method === 'POST') {
    const err = requirePermission(user, 'finance.manage');
    if (err) return err;

    const body = (await request.json().catch(() => null)) as {
      studentId?: number;
      academicYearId?: number;
      amount?: number;
      entryDate?: string;
      description?: string;
      idempotencyKey?: string;
    } | null;

    if (!body?.studentId || !body?.academicYearId || !body?.amount || body.amount <= 0) {
      return errorResponse('مبلغ الدفعة والطالب مطلوبان', 'Valid amount and student required', 400);
    }

    if (body.idempotencyKey) {
      const dup = await env.DB.prepare(`SELECT id, receipt_number FROM financial_ledger WHERE idempotency_key = ?`)
        .bind(body.idempotencyKey)
        .first<{ id: number; receipt_number: string }>();
      if (dup) {
        return jsonResponse({ id: dup.id, receiptNumber: dup.receipt_number, duplicatePrevented: true });
      }
    }

    const student = await env.DB.prepare(`SELECT full_name FROM students WHERE id = ?`)
      .bind(body.studentId)
      .first<{ full_name: string }>();
    if (!student) return errorResponse('الطالب غير موجود', 'Student not found', 404);

    const receiptNumber = await generateReceiptNumber(env);
    const entryDate = body.entryDate || new Date().toISOString().slice(0, 10);

    const res = await env.DB.prepare(
      `INSERT INTO financial_ledger (
        academic_year_id, entry_type, direction, category, amount, student_id,
        beneficiary, receipt_number, idempotency_key, description, entry_date, status, created_by
      ) VALUES (?, 'tuition_payment', 'in', 'أقساط دراسية', ?, ?, ?, ?, ?, ?, ?, 'approved', ?)`
    )
      .bind(
        body.academicYearId,
        body.amount,
        body.studentId,
        student.full_name,
        receiptNumber,
        body.idempotencyKey ?? null,
        body.description?.trim() || `دفعة قسط دراسي للطالب ${student.full_name}`,
        entryDate,
        user!.id
      )
      .run();

    await notifyStudentAndParents(
      env,
      body.studentId,
      'finance',
      `استلام دفعة قسط دراسي (${receiptNumber})`,
      `تم استلام مبلغ ${Number(body.amount).toLocaleString()} د.ع بتاريخ ${entryDate}.`,
      'receipt',
      res.meta.last_row_id,
      ctx.execCtx
    );

    await writeAuditLog(env.DB, {
      userId: user!.id,
      userName: user!.fullName,
      userRole: user!.role,
      action: 'RECORD_TUITION_PAYMENT',
      entityType: 'financial_ledger',
      entityId: res.meta.last_row_id,
      newValue: { studentId: body.studentId, amount: body.amount, receiptNumber },
    });

    return jsonResponse({ id: res.meta.last_row_id, receiptNumber }, 201);
  }

  // 3. Other Revenues & Operational Expenses
  if (path === '/api/finance/entries' && method === 'POST') {
    const err = requirePermission(user, 'finance.manage');
    if (err) return err;

    const body = (await request.json().catch(() => null)) as {
      academicYearId?: number;
      entryType?: 'other_revenue' | 'expense';
      category?: string;
      amount?: number;
      beneficiary?: string;
      description?: string;
      entryDate?: string;
      idempotencyKey?: string;
    } | null;

    if (
      !body?.academicYearId ||
      (body.entryType !== 'other_revenue' && body.entryType !== 'expense') ||
      !body.category?.trim() ||
      !body.amount ||
      body.amount <= 0
    ) {
      return errorResponse('بيانات العملية المالية غير صالحة', 'Invalid financial entry', 400);
    }

    if (body.idempotencyKey) {
      const dup = await env.DB.prepare(`SELECT id FROM financial_ledger WHERE idempotency_key = ?`)
        .bind(body.idempotencyKey)
        .first<{ id: number }>();
      if (dup) return jsonResponse({ id: dup.id, duplicatePrevented: true });
    }

    const direction = body.entryType === 'other_revenue' ? 'in' : 'out';
    const receiptNumber = direction === 'in' ? await generateReceiptNumber(env) : null;

    const res = await env.DB.prepare(
      `INSERT INTO financial_ledger (
        academic_year_id, entry_type, direction, category, amount,
        beneficiary, receipt_number, idempotency_key, description, entry_date, status, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'approved', ?)`
    )
      .bind(
        body.academicYearId,
        body.entryType,
        direction,
        body.category.trim(),
        body.amount,
        body.beneficiary?.trim() || 'الصندوق المدرسي',
        receiptNumber,
        body.idempotencyKey ?? null,
        body.description?.trim() ?? '',
        body.entryDate || new Date().toISOString().slice(0, 10),
        user!.id
      )
      .run();

    await writeAuditLog(env.DB, {
      userId: user!.id,
      userName: user!.fullName,
      userRole: user!.role,
      action: body.entryType === 'other_revenue' ? 'RECORD_REVENUE' : 'RECORD_EXPENSE',
      entityType: 'financial_ledger',
      entityId: res.meta.last_row_id,
      newValue: body,
    });

    return jsonResponse({ id: res.meta.last_row_id, receiptNumber }, 201);
  }

  // 4. Ledger Viewing & Immutable Reversal (NO DELETE ALLOWED!)
  if (path === '/api/finance/ledger' && method === 'GET') {
    const err = requireAnyPermission(user, ['finance.manage', 'finance.view_reports', 'finance.view_own_or_children']);
    if (err) return err;

    const yearId = Number(url.searchParams.get('academicYearId') || 1);
    const entryType = url.searchParams.get('entryType');
    const studentId = url.searchParams.get('studentId');

    const authorizedIds = await getAuthorizedStudentIdsForUser(env, user!);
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
    const bindings: unknown[] = [yearId];

    if (Array.isArray(authorizedIds)) {
      sql += ` AND fl.student_id IN (${authorizedIds.map(() => '?').join(',')}) AND fl.entry_type = 'tuition_payment'`;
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

    const limit = Math.min(Math.max(Number(url.searchParams.get('limit') || 0), 0), 500);
    const offset = Math.max(Number(url.searchParams.get('offset') || 0), 0);
    sql += ` ORDER BY fl.id DESC`;
    if (limit > 0) {
      sql += ` LIMIT ? OFFSET ?`;
      bindings.push(limit, offset);
    }
    const rows = await env.DB.prepare(sql).bind(...bindings).all();
    return etagJsonResponse(request, { entries: rows.results });
  }

  const reverseMatch = path.match(/^\/api\/finance\/ledger\/(\d+)\/reverse$/);
  if (reverseMatch && method === 'POST') {
    const err = requirePermission(user, 'finance.manage');
    if (err) return err;

    const entryId = Number(reverseMatch[1]);
    const body = (await request.json().catch(() => null)) as { reason?: string } | null;
    const reason = body?.reason?.trim() ?? '';
    if (reason.length < 3) {
      return errorResponse('يجب كتابة سبب واضح لعكس العملية المالية', 'Reversal reason is mandatory', 400);
    }

    const orig = await env.DB.prepare(`SELECT * FROM financial_ledger WHERE id = ?`)
      .bind(entryId)
      .first<{
        id: number;
        academic_year_id: number;
        entry_type: string;
        direction: 'in' | 'out';
        category: string;
        amount: number;
        student_id: number | null;
        staff_id: number | null;
        beneficiary: string;
        status: string;
      }>();

    if (!orig) return errorResponse('العملية غير موجودة', 'Ledger entry not found', 404);
    if (orig.status === 'reversed') {
      return errorResponse('تم عكس هذه العملية مسبقاً', 'Entry already reversed', 409);
    }

    const counterDirection = orig.direction === 'in' ? 'out' : 'in';

    await env.DB.prepare(
      `UPDATE financial_ledger SET status = 'reversed', reversal_reason = ? WHERE id = ?`
    )
      .bind(reason, entryId)
      .run();

    const revRes = await env.DB.prepare(
      `INSERT INTO financial_ledger (
        academic_year_id, entry_type, direction, category, amount, student_id, staff_id,
        beneficiary, description, entry_date, status, reversed_entry_id, reversal_reason, created_by
      ) VALUES (?, 'reversal', ?, ?, ?, ?, ?, ?, ?, date('now'), 'approved', ?, ?, ?)`
    )
      .bind(
        orig.academic_year_id,
        counterDirection,
        `عكس عملية: ${orig.category}`,
        orig.amount,
        orig.student_id,
        orig.staff_id,
        orig.beneficiary,
        `عكس قيد رقم #${orig.id} - السبب: ${reason}`,
        orig.id,
        reason,
        user!.id
      )
      .run();

    await writeAuditLog(env.DB, {
      userId: user!.id,
      userName: user!.fullName,
      userRole: user!.role,
      action: 'REVERSE_FINANCIAL_ENTRY',
      entityType: 'financial_ledger',
      entityId: orig.id,
      previousValue: orig,
      newValue: { reversalId: revRes.meta.last_row_id, reason },
    });

    return jsonResponse({ ok: true, reversalId: revRes.meta.last_row_id });
  }

  // 5. Staff Payroll
  if (path === '/api/finance/salaries' && method === 'GET') {
    const err = requireAnyPermission(user, ['finance.manage', 'finance.view_reports']);
    if (err) return err;

    const yearId = Number(url.searchParams.get('academicYearId') || 1);
    const month = url.searchParams.get('month');

    let sql = `
      SELECT sr.id, sr.staff_id as staffId, sp.full_name as staffName, sp.job_title as jobTitle,
             sr.academic_year_id as academicYearId, sr.salary_month as salaryMonth,
             sr.due_amount as dueAmount, sr.paid_amount as paidAmount,
             (sr.due_amount - sr.paid_amount) as remainingAmount, sr.notes
      FROM salary_records sr
      JOIN staff_profiles sp ON sp.id = sr.staff_id
      WHERE sr.academic_year_id = ?
    `;
    const bindings: unknown[] = [yearId];
    if (month) {
      sql += ` AND sr.salary_month = ?`;
      bindings.push(month);
    }
    sql += ` ORDER BY sr.salary_month DESC, sp.full_name ASC`;
    const rows = await env.DB.prepare(sql).bind(...bindings).all();
    return jsonResponse({ salaries: rows.results });
  }

  if (path === '/api/finance/salaries/generate' && method === 'POST') {
    const err = requirePermission(user, 'finance.manage');
    if (err) return err;

    const body = (await request.json().catch(() => null)) as {
      academicYearId?: number;
      salaryMonth?: string;
    } | null;

    if (!body?.academicYearId || !body?.salaryMonth) {
      return errorResponse('السنة والشهر مطلوبان', 'Academic year and month required', 400);
    }

    const activeStaff = await env.DB.prepare(
      `SELECT id, base_salary FROM staff_profiles WHERE status != 'inactive'`
    ).all<{ id: number; base_salary: number }>();

    for (const st of activeStaff.results) {
      await env.DB.prepare(
        `INSERT OR IGNORE INTO salary_records (staff_id, academic_year_id, salary_month, due_amount, paid_amount)
         VALUES (?, ?, ?, ?, 0)`
      )
        .bind(st.id, body.academicYearId, body.salaryMonth, st.base_salary)
        .run();
    }

    return jsonResponse({ ok: true, count: activeStaff.results.length });
  }

  const salaryPayMatch = path.match(/^\/api\/finance\/salaries\/(\d+)\/pay$/);
  if (salaryPayMatch && method === 'POST') {
    const err = requirePermission(user, 'finance.manage');
    if (err) return err;

    const salaryId = Number(salaryPayMatch[1]);
    const body = (await request.json().catch(() => null)) as { amount?: number; notes?: string } | null;
    if (!body?.amount || body.amount <= 0) {
      return errorResponse('مبلغ الصرف غير صالح', 'Valid payout amount required', 400);
    }

    const sr = await env.DB.prepare(
      `SELECT sr.*, sp.full_name as staffName
       FROM salary_records sr JOIN staff_profiles sp ON sp.id = sr.staff_id WHERE sr.id = ?`
    )
      .bind(salaryId)
      .first<{
        id: number;
        staff_id: number;
        academic_year_id: number;
        salary_month: string;
        due_amount: number;
        paid_amount: number;
        staffName: string;
      }>();

    if (!sr) return errorResponse('سجل الراتب غير موجود', 'Salary record not found', 404);
    const remaining = sr.due_amount - sr.paid_amount;
    if (body.amount > remaining) {
      return errorResponse('المبلغ يتجاوز المستحق المتبقي للراتب', 'Amount exceeds remaining salary due', 400);
    }

    await env.DB.prepare(`UPDATE salary_records SET paid_amount = paid_amount + ?, notes = COALESCE(?, notes) WHERE id = ?`)
      .bind(body.amount, body.notes ?? null, salaryId)
      .run();

    await env.DB.prepare(
      `INSERT INTO financial_ledger (
        academic_year_id, entry_type, direction, category, amount, staff_id,
        beneficiary, description, entry_date, status, created_by
      ) VALUES (?, 'salary_payment', 'out', 'رواتب الكادر', ?, ?, ?, ?, date('now'), 'approved', ?)`
    )
      .bind(
        sr.academic_year_id,
        body.amount,
        sr.staff_id,
        sr.staffName,
        `صرف راتب شهر ${sr.salary_month} - ${sr.staffName}`,
        user!.id
      )
      .run();

    await writeAuditLog(env.DB, {
      userId: user!.id,
      userName: user!.fullName,
      userRole: user!.role,
      action: 'PAY_STAFF_SALARY',
      entityType: 'salary_records',
      entityId: salaryId,
      newValue: { staffName: sr.staffName, amount: body.amount, month: sr.salary_month },
    });

    return jsonResponse({ ok: true });
  }

  // 6. Financial Summary & P&L Report
  if (path === '/api/finance/reports' && method === 'GET') {
    const err = requireAnyPermission(user, ['finance.manage', 'finance.view_reports']);
    if (err) return err;

    const yearId = Number(url.searchParams.get('academicYearId') || 1);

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
    )
      .bind(yearId)
      .first<{
        collectedTuition: number;
        otherRevenue: number;
        totalExpenses: number;
        totalSalariesPaid: number;
        totalCashIn: number;
        totalCashOut: number;
      }>();

    const tuitionTotals = await env.DB.prepare(
      `SELECT COALESCE(SUM(total_amount - discount_amount), 0) as totalExpectedNet
       FROM tuition_plans WHERE academic_year_id = ?`
    )
      .bind(yearId)
      .first<{ totalExpectedNet: number }>();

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
    )
      .bind(yearId)
      .all();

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
        cashboxBalance,
      },
      monthlySeries: monthlySeries.results,
    });
  }

  // 7. In-App & Web Push Overdue Tuition Reminders (Strictly internal, NO WhatsApp)
  if (path === '/api/finance/tuition-reminders' && method === 'POST') {
    const err = requirePermission(user, 'finance.manage');
    if (err) return err;

    const body = (await request.json().catch(() => null)) as {
      academicYearId?: number;
      studentIds?: number[];
    } | null;

    const yearId = Number(body?.academicYearId || 1);
    const filterIds = Array.isArray(body?.studentIds) && body.studentIds.length > 0 ? body.studentIds : null;

    let sql = `
      SELECT tp.student_id as studentId, s.full_name as studentName,
             (tp.total_amount - tp.discount_amount) as netAmount,
             COALESCE((
               SELECT SUM(fl.amount) FROM financial_ledger fl
               WHERE fl.student_id = tp.student_id AND fl.academic_year_id = tp.academic_year_id
                 AND fl.entry_type = 'tuition_payment' AND fl.status = 'approved'
             ), 0) as paidAmount
      FROM tuition_plans tp
      JOIN students s ON s.id = tp.student_id
      WHERE tp.academic_year_id = ? AND s.status = 'active'
    `;
    const bindings: unknown[] = [yearId];
    if (filterIds) {
      sql += ` AND tp.student_id IN (${filterIds.map(() => '?').join(',')})`;
      bindings.push(...filterIds);
    }

    const rows = await env.DB.prepare(sql).bind(...bindings).all<{
      studentId: number;
      studentName: string;
      netAmount: number;
      paidAmount: number;
    }>();

    const overdue = rows.results.filter((r) => r.netAmount - r.paidAmount > 0);
    let notifiedStudents = 0;

    for (const r of overdue) {
      const remaining = Math.max(0, r.netAmount - r.paidAmount);
      await notifyStudentAndParents(
        env,
        r.studentId,
        'finance',
        `تذكير بسداد القسط الدراسي · ${r.studentName}`,
        `المبلغ المتبقي من القسط الدراسي للسنة الحالية هو ${remaining.toLocaleString()} د.ع. يرجى مراجعة الحسابات لتسديد المستحق.`,
        'tuition_plan',
        r.studentId,
        ctx.execCtx
      );
      notifiedStudents++;
    }

    await writeAuditLog(env.DB, {
      userId: user!.id,
      userName: user!.fullName,
      userRole: user!.role,
      action: 'SEND_INAPP_TUITION_REMINDERS',
      entityType: 'tuition_plans',
      entityId: String(yearId),
      newValue: { notifiedStudents },
    });

    return jsonResponse({ ok: true, notifiedStudents });
  }

  return null;
}
