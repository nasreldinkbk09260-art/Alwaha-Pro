import { createClient } from 'npm:@supabase/supabase-js@2.116.0';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: corsHeaders });

const TEST_MEDIA_OBJECTS = [
  "0294e707-23a7-432b-b6a4-a3974f0722d1/products/9151ec12-9f90-4d20-9cc8-37ed27621cc8.jpg",
  "16f1efcd-4d24-4bda-a6ea-1586fe36a30b/products/794d9372-1f7e-4912-a094-756b9e4ed67a.jpg",
  "61f76c4c-1ddc-4627-966e-30573ff594c3/reels/459bdcbe-e40d-4bf1-937a-15f7c0bee8b6.mp4",
  "65a272fc-4c34-4658-be60-e72229e802a3/avatars/6062cb06-9ac9-453d-8115-6a75eb204eac.jpg",
  "65a272fc-4c34-4658-be60-e72229e802a3/avatars/b3a1d7f4-a953-4bd6-b687-eec40b81e9af.jpg",
  "97e19be3-5fe4-4388-953c-cceadaadf52b/products/ab28bb39-c819-45ff-bad9-b4c9b1d47ff9.jpg",
  "97e19be3-5fe4-4388-953c-cceadaadf52b/products/fe49d57d-53ac-455f-afa3-e7c3574eaa3c.jpg",
  "ab919b98-2fa7-41dc-afb0-ae5aecaf0c22/avatars/91b8a12d-5984-4523-b82c-44aaa551fcba.jpg",
  "ab919b98-2fa7-41dc-afb0-ae5aecaf0c22/avatars/a8e03a92-d9ea-414b-a5bf-a911eaf40136.jpg",
  "ab919b98-2fa7-41dc-afb0-ae5aecaf0c22/posts/0a161ee9-27e6-4b2f-a4e4-b8aa4cd11f2d.jpg",
  "ab919b98-2fa7-41dc-afb0-ae5aecaf0c22/products/84335437-d9fd-4481-8f57-18cc4d18b2ae.jpg",
  "bf50b2a7-6960-425f-83c3-f746b360a100/avatars/6955e40a-a248-426f-8276-4266b134834a.jpg",
  "cbb082e5-c921-4753-844d-aaff30837b58/products/5b00e8ab-24d0-413a-ae6b-ae4199a52923.jpg",
  "cbb082e5-c921-4753-844d-aaff30837b58/products/9af1be8d-ed59-4a5e-88d2-0e1230a3e02d.jpg",
  "cbb082e5-c921-4753-844d-aaff30837b58/products/f6b6da2d-4fb0-4c23-ac38-5c90379614e3.jpg",
  "f9fe4f8d-2f35-481c-8e2d-6489a176a4b6/posts/27696d0b-6f23-4b7d-84ba-d06d4af5e259.jpg",
  "fdeae4c4-5f31-4c0b-8c46-d8f21b63a89a/avatars/1eece8ae-e315-4505-93e9-4cfb2944060b.jpg",
  "fdeae4c4-5f31-4c0b-8c46-d8f21b63a89a/avatars/27d5054e-9ed3-458e-a6d2-8adc0f9ce8bf.jpg"
] as const;
const TEST_MEDIA_PURGE_CONFIRMATION = 'PURGE_TEST_MEDIA_20261114';

type AdminAction = 'summary' | 'list_users' | 'list_verification_requests' | 'review_verification' | 'list_content_reports' | 'review_content_report' | 'list_support_tickets' | 'review_support_ticket' | 'list_audit_logs' | 'purge_test_media' | 'get_management_config' | 'save_management_config' | 'list_user_moderation' | 'warn_user' | 'ban_user' | 'unban_user' | 'list_development_tasks' | 'create_development_task' | 'update_development_task' | 'set_admin_staff_role';
const allowedActions = new Set<AdminAction>([
  'summary', 'list_users', 'list_verification_requests', 'review_verification', 'list_content_reports', 'review_content_report', 'list_support_tickets', 'review_support_ticket', 'list_audit_logs', 'purge_test_media', 'get_management_config', 'save_management_config', 'list_user_moderation', 'warn_user', 'ban_user', 'unban_user', 'list_development_tasks', 'create_development_task', 'update_development_task', 'set_admin_staff_role',
]);
const ROLE_ACTIONS: Record<string, Set<AdminAction>> = {
  owner: allowedActions,
  developer: new Set<AdminAction>(['summary','list_users','list_development_tasks','create_development_task','update_development_task','list_audit_logs']),
  support: new Set<AdminAction>(['summary','list_users','list_support_tickets','create_development_task','list_development_tasks','list_audit_logs']),
  moderator: new Set<AdminAction>(['summary','list_users','list_content_reports','review_content_report','list_user_moderation','warn_user','ban_user','unban_user','list_audit_logs']),
};

function asObject(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}
function boundedInteger(value: unknown, fallback: number, min: number, max: number): number {
  const n = Number(value);
  return Number.isInteger(n) ? Math.max(min, Math.min(max, n)) : fallback;
}
function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (ch) => '\\' + ch);
}

const DEFAULT_MANAGEMENT_CONFIG = {
  version: 1,
  currency: 'EGP',
  free: {
    daily_direct_messages: 100,
    weekly_direct_messages: 500,
    daily_market_messages: 50,
    weekly_market_messages: 250,
    local_market_radius_km: 15,
  },
  plans: [
    { id: 'plus', name: 'Plus', enabled: false, monthly_price_egp: 0, daily_direct_messages: 1000, weekly_direct_messages: 5000, daily_market_messages: 500, weekly_market_messages: 2500 },
    { id: 'premium', name: 'Premium', enabled: false, monthly_price_egp: 0, daily_direct_messages: 5000, weekly_direct_messages: 25000, daily_market_messages: 2000, weekly_market_messages: 10000 },
  ],
  payment_methods: [
    { type: 'instapay', label: 'InstaPay', account_reference: '', instructions: '', enabled: false },
    { type: 'vodafone_cash', label: 'Vodafone Cash', account_reference: '', instructions: '', enabled: false },
    { type: 'bank_transfer', label: 'تحويل بنكي', account_reference: '', instructions: '', enabled: false },
    { type: 'manual', label: 'طريقة دفع يدوية أخرى', account_reference: '', instructions: '', enabled: false },
  ],
};

function boundedConfigInteger(value: unknown, fallback: number, min: number, max: number): number {
  const n = Number(value);
  if (!Number.isInteger(n) || n < min || n > max) return fallback;
  return n;
}

function normalizeManagementConfig(input: unknown) {
  const source = asObject(input);
  if (source.currency !== undefined && source.currency !== 'EGP') throw new Error('العملة المدعومة حالياً هي الجنيه المصري EGP.');
  const freeSource = asObject(source.free);
  const free = {
    daily_direct_messages: boundedConfigInteger(freeSource.daily_direct_messages, DEFAULT_MANAGEMENT_CONFIG.free.daily_direct_messages, 0, 100_000),
    weekly_direct_messages: boundedConfigInteger(freeSource.weekly_direct_messages, DEFAULT_MANAGEMENT_CONFIG.free.weekly_direct_messages, 0, 500_000),
    daily_market_messages: boundedConfigInteger(freeSource.daily_market_messages, DEFAULT_MANAGEMENT_CONFIG.free.daily_market_messages, 0, 100_000),
    weekly_market_messages: boundedConfigInteger(freeSource.weekly_market_messages, DEFAULT_MANAGEMENT_CONFIG.free.weekly_market_messages, 0, 500_000),
    local_market_radius_km: boundedConfigInteger(freeSource.local_market_radius_km, DEFAULT_MANAGEMENT_CONFIG.free.local_market_radius_km, 1, 100),
  };
  if (free.weekly_direct_messages < free.daily_direct_messages || free.weekly_market_messages < free.daily_market_messages) {
    throw new Error('يجب أن يكون الحد الأسبوعي مساوياً للحد اليومي أو أكبر منه.');
  }
  const allowedPaymentTypes = new Set(['instapay', 'vodafone_cash', 'bank_transfer', 'manual']);
  const defaults = DEFAULT_MANAGEMENT_CONFIG.payment_methods;
  const rawPayments = Array.isArray(source.payment_methods) ? source.payment_methods.slice(0, 4) : defaults;
  const seenPaymentTypes = new Set<string>();
  const payment_methods = rawPayments.map((item, index) => {
    const row = asObject(item);
    const type = String(row.type || '');
    if (!allowedPaymentTypes.has(type) || seenPaymentTypes.has(type)) throw new Error('نوع أو تكرار وسيلة الدفع غير صالح.');
    seenPaymentTypes.add(type);
    return {
      type,
      label: String(row.label || defaults[index]?.label || 'وسيلة دفع').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 60),
      account_reference: String(row.account_reference || '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 120),
      instructions: String(row.instructions || '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 400),
      // Payment remains server-disabled until a verified provider is implemented.
      account_reference: '',
      instructions: '',
      enabled: false,
    };
  });
  const rawPlans = Array.isArray(source.plans) ? source.plans.slice(0, 2) : DEFAULT_MANAGEMENT_CONFIG.plans;
  const allowedPlanIds = new Set(['plus', 'premium']);
  const plans = rawPlans.map((item) => {
    const row = asObject(item);
    const id = String(row.id || '');
    if (!allowedPlanIds.has(id)) throw new Error('معرّف الخطة غير صالح.');
    return {
      id,
      name: String(row.name || id).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 40),
      // Paid subscriptions remain disabled until billing and payment verification are live.
      enabled: false,
      monthly_price_egp: boundedConfigInteger(row.monthly_price_egp, 0, 0, 100_000),
      daily_direct_messages: boundedConfigInteger(row.daily_direct_messages, 1000, 0, 100_000),
      weekly_direct_messages: boundedConfigInteger(row.weekly_direct_messages, 5000, 0, 500_000),
      daily_market_messages: boundedConfigInteger(row.daily_market_messages, 500, 0, 100_000),
      weekly_market_messages: boundedConfigInteger(row.weekly_market_messages, 2500, 0, 500_000),
    };
  });
  if (new Set(plans.map((plan) => plan.id)).size !== plans.length) throw new Error('لا يمكن تكرار الخطة نفسها.');
  if (plans.some(plan => plan.weekly_direct_messages < plan.daily_direct_messages || plan.weekly_market_messages < plan.daily_market_messages)) {
    throw new Error('يجب أن يكون الحد الأسبوعي للخطة مساوياً للحد اليومي أو أكبر منه.');
  }
  return { version: 1, currency: 'EGP', free, plans, payment_methods };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'طريقة الطلب غير مسموحة.' }, 405);

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !anonKey || !serviceKey) {
    console.error('admin-api server configuration is incomplete');
    return json({ error: 'خدمة الإدارة غير مهيأة على الخادم.' }, 500);
  }

  const authorization = req.headers.get('Authorization') || '';
  const tokenMatch = authorization.match(/^Bearer\s+(.+)$/i);
  if (!tokenMatch) return json({ error: 'يلزم تسجيل الدخول مجددًا.' }, 401);
  const token = tokenMatch[1].trim();

  const authClient = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: authData, error: authError } = await authClient.auth.getUser(token);
  const user = authData?.user;
  if (authError || !user) return json({ error: 'الجلسة غير صالحة؛ سجّل الدخول مجددًا.' }, 401);

  const server = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: profile, error: profileError } = await server
    .from('users').select('id,is_admin').eq('id', user.id).maybeSingle();
  if (profileError) {
    console.error('admin-api role lookup failed:', profileError.message);
    return json({ error: 'تعذر التحقق من صلاحية الإدارة.' }, 503);
  }
  if (!profile) return json({ error: 'الحساب الإداري غير معروف.' }, 403);

  let body: Record<string, unknown>;
  try {
    const declaredLength = Number(req.headers.get('content-length') || 0);
    if (declaredLength > 12_000) return json({ error: 'حجم الطلب أكبر من المسموح.' }, 413);
    body = asObject(await req.json());
  } catch {
    return json({ error: 'بيانات الطلب غير صالحة.' }, 400);
  }
  const action = String(body.action || '') as AdminAction;
  if (!allowedActions.has(action)) return json({ error: 'الإجراء غير مدعوم.' }, 400);
  const { data: staffRole, error: staffRoleError } = await server.from('admin_staff_roles')
    .select('role,status').eq('user_id', user.id).maybeSingle();
  if (staffRoleError) {
    console.error('admin-api staff role lookup failed:', staffRoleError.message);
    return json({ error: 'تعذر التحقق من دور الموظف الإداري.' }, 503);
  }
  const actorRole = String(staffRole?.role || '');
  if (staffRole?.status !== 'active' || !ROLE_ACTIONS[actorRole]?.has(action)) {
    return json({ error: 'هذا الإجراء غير متاح للدور الإداري الحالي.' }, 403);
  }
  if ((actorRole === 'owner' && profile.is_admin !== true) || (actorRole !== 'owner' && profile.is_admin === true)) {
    return json({ error: 'تعارض بين دور لوحة الإدارة وصلاحيات الحساب العامة.' }, 403);
  }
  if (action === 'purge_test_media' && body.confirmPurge !== TEST_MEDIA_PURGE_CONFIRMATION) {
    return json({ error: 'يلزم تأكيد صريح قبل حذف ملفات التجارب.' }, 400);
  }

  const offset = boundedInteger(body.offset, 0, 0, 100_000);
  const limit = boundedInteger(body.limit, 50, 1, 100);
  const query = String(body.query || '').trim().slice(0, 80);
  const requestStatus = String(body.status || 'pending');
  if (action === 'list_verification_requests' &&
      !['all', 'pending', 'approved', 'rejected'].includes(requestStatus)) {
    return json({ error: 'حالة الطلب غير صالحة.' }, 400);
  }
  if (action === 'list_content_reports' &&
      !['all', 'pending', 'under_review', 'actioned', 'dismissed'].includes(requestStatus)) {
    return json({ error: 'حالة البلاغ غير صالحة.' }, 400);
  }
  let reviewId = '';
  let reviewStatus = '';
  if (action === 'review_verification') {
    const rawId = String(body.id ?? '');
    if (!/^\d{1,18}$/.test(rawId) || !Number.isSafeInteger(Number(rawId)) || Number(rawId) < 1) {
      return json({ error: 'رقم طلب التوثيق غير صالح.' }, 400);
    }
    reviewId = rawId;
    reviewStatus = String(body.status || '');
    if (!['approved', 'rejected'].includes(reviewStatus)) {
      return json({ error: 'قرار التوثيق غير صالح.' }, 400);
    }
  }
  const supportStatus = String(body.status || 'all');
  if (action === 'list_support_tickets' && !['all','open','triaged','in_progress','resolved','closed'].includes(supportStatus)) return json({ error: 'حالة تذكرة الدعم غير صالحة.' }, 400);
  let supportTicketId = '', supportTicketStatus = '', supportTicketNote = '';
  if (action === 'review_support_ticket') {
    supportTicketId = String(body.id ?? '');
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(supportTicketId)) return json({ error: 'معرّف تذكرة الدعم غير صالح.' }, 400);
    supportTicketStatus = String(body.status || '');
    if (!['triaged','resolved','closed'].includes(supportTicketStatus)) return json({ error: 'حالة تذكرة الدعم غير صالحة.' }, 400);
    supportTicketNote = String(body.note || '').replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,1000);
  }
  let moderationUserId = '';
  let moderationReason = '';
  let moderationDuration = '';
  if (['list_user_moderation','warn_user','ban_user','unban_user'].includes(action)) {
    moderationUserId = String(body.userId ?? '');
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(moderationUserId)) return json({ error: 'معرّف الحساب غير صالح.' }, 400);
  }
  if (['warn_user','ban_user','unban_user'].includes(action)) {
    moderationReason = String(body.reason || '').replace(/[\x00-\x1F\x7F]/g,' ').trim().slice(0,1000);
    if (moderationReason.length < 10) return json({ error: 'اكتب سبباً واضحاً لا يقل عن 10 أحرف.' }, 400);
  }
  if (action === 'ban_user') {
    moderationDuration = String(body.duration || '');
    if (!['24h','168h','720h'].includes(moderationDuration)) return json({ error: 'مدة الحظر غير مدعومة.' }, 400);
  }
  let developmentTaskId = '';
  let developmentTaskStatus = '';
  let developmentTaskNote = '';
  let developmentTaskAssignee = '';
  let developmentTaskTitle = '';
  let developmentTaskDescription = '';
  let developmentTaskCategory = '';
  let developmentTaskPriority = 50;
  let developmentSourceTicketId = '';
  if (action === 'create_development_task') {
    developmentTaskTitle = String(body.title || '').replace(/[\x00-\x1F\x7F]/g,' ').trim().slice(0,160);
    developmentTaskDescription = String(body.description || '').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g,' ').trim().slice(0,5000);
    developmentTaskCategory = String(body.category || 'bug');
    developmentTaskPriority = boundedInteger(body.priority,50,0,100);
    developmentTaskAssignee = String(body.assignedTo || user.id);
    developmentSourceTicketId = String(body.sourceTicketId || '');
    if (developmentTaskTitle.length < 4 || developmentTaskDescription.length < 12) return json({ error: 'أدخل عنواناً ووصفاً واضحين للمهمة.' }, 400);
    if (!['bug','security','feature','ui','performance','other'].includes(developmentTaskCategory)) return json({ error: 'نوع مهمة التطوير غير صالح.' }, 400);
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(developmentTaskAssignee)) return json({ error: 'الموظف المكلف غير صالح.' }, 400);
    if (developmentSourceTicketId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(developmentSourceTicketId)) return json({ error: 'معرّف الشكوى المرتبطة غير صالح.' }, 400);
  }
  if (action === 'update_development_task') {
    developmentTaskId = String(body.id || '');
    developmentTaskStatus = String(body.status || '');
    developmentTaskNote = String(body.note || '').replace(/[\x00-\x1F\x7F]/g,' ').trim().slice(0,1200);
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(developmentTaskId)) return json({ error: 'معرّف مهمة التطوير غير صالح.' }, 400);
    if (!['approved','in_progress','ready_for_review','completed','rejected'].includes(developmentTaskStatus)) return json({ error: 'حالة مهمة التطوير غير صالحة.' }, 400);
  }
  let staffTargetUserId = '';
  let staffTargetRole = '';
  let staffTargetStatus = '';
  if (action === 'set_admin_staff_role') {
    staffTargetUserId = String(body.userId || '');
    staffTargetRole = String(body.role || '');
    staffTargetStatus = String(body.status || 'active');
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(staffTargetUserId)) return json({ error: 'معرّف الموظف غير صالح.' }, 400);
    if (!['developer','support','moderator'].includes(staffTargetRole) || !['active','inactive'].includes(staffTargetStatus)) return json({ error: 'دور الموظف أو حالته غير صالحين.' }, 400);
    if (staffTargetUserId === user.id) return json({ error: 'لا يمكن تغيير دور المالك من هذه الشاشة.' }, 400);
  }
  let reportId = '';
  let reportReviewStatus = '';
  if (action === 'review_content_report') {
    reportId = String(body.id ?? '');
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(reportId)) {
      return json({ error: 'معرّف البلاغ غير صالح.' }, 400);
    }
    reportReviewStatus = String(body.status || '');
    if (!['under_review', 'actioned', 'dismissed'].includes(reportReviewStatus)) {
      return json({ error: 'قرار مراجعة البلاغ غير صالح.' }, 400);
    }
  }

  let normalizedManagementConfig: ReturnType<typeof normalizeManagementConfig> | null = null;
  if (action === 'save_management_config') {
    try { normalizedManagementConfig = normalizeManagementConfig(body.config); }
    catch (error) { return json({ error: error instanceof Error ? error.message : 'إعدادات الإدارة غير صالحة.' }, 400); }
  }

  const auditDetails: Record<string, unknown> = {};
  if (action === 'list_users') Object.assign(auditDetails, { offset, limit, filtered: Boolean(query) });
  if (action === 'list_verification_requests') Object.assign(auditDetails, { status: requestStatus, offset, limit });
  if (action === 'list_audit_logs') Object.assign(auditDetails, { offset, limit });
  if (action === 'review_verification') Object.assign(auditDetails, { status: reviewStatus });
  if (action === 'list_content_reports') Object.assign(auditDetails, { status: requestStatus, offset, limit });
  if (action === 'review_content_report') Object.assign(auditDetails, { status: reportReviewStatus });
  if (action === 'list_support_tickets') Object.assign(auditDetails, { status: supportStatus, offset, limit });
  if (action === 'review_support_ticket') Object.assign(auditDetails, { status: supportTicketStatus, noteLength: supportTicketNote.length });
  if (['list_user_moderation','warn_user','ban_user','unban_user'].includes(action)) Object.assign(auditDetails, { targetUserId: moderationUserId, duration: moderationDuration || undefined, reasonLength: moderationReason.length });
  if (action === 'create_development_task') Object.assign(auditDetails, { sourceTicketId: developmentSourceTicketId || null, category: developmentTaskCategory, priority: developmentTaskPriority, targetBranch: 'work', integrationBranch: 'release', mainReleaseAuthorized: false });
  if (action === 'update_development_task') Object.assign(auditDetails, { status: developmentTaskStatus, noteLength: developmentTaskNote.length });
  if (action === 'set_admin_staff_role') Object.assign(auditDetails, { targetUserId: staffTargetUserId, role: staffTargetRole, status: staffTargetStatus });
  if (action === 'purge_test_media') Object.assign(auditDetails, {
    bucket: 'media', scope: 'fixed_test_only_orphaned_objects', requestedCount: TEST_MEDIA_OBJECTS.length,
  });
  if (action === 'save_management_config') Object.assign(auditDetails, { configVersion: 1, enabledPaymentMethods: normalizedManagementConfig?.payment_methods.filter(method => method.enabled).length ?? 0, planCount: normalizedManagementConfig?.plans.length ?? 0 });
  const { data: audit, error: auditInsertError } = await server.from('admin_action_logs').insert({
    actor_user_id: user.id,
    action,
    target_id: action === 'review_verification' ? reviewId : action === 'review_content_report' ? reportId : action === 'review_support_ticket' ? supportTicketId : ['list_user_moderation','warn_user','ban_user','unban_user'].includes(action) ? moderationUserId : action === 'update_development_task' ? developmentTaskId : action === 'set_admin_staff_role' ? staffTargetUserId : action === 'purge_test_media' ? 'media:test-assets-20261114' : null,
    outcome: 'pending',
    details: auditDetails,
  }).select('id').single();
  if (auditInsertError || !audit) {
    console.error('admin-api could not create audit record:', auditInsertError?.message);
    return json({ error: 'تعذر تسجيل العملية بأمان؛ لم يُنفذ الإجراء.' }, 503);
  }

  const finishAudit = async (outcome: 'success' | 'denied' | 'error', details = auditDetails) => {
    const { error } = await server.from('admin_action_logs')
      .update({ outcome, details }).eq('id', audit.id);
    if (error) console.error('admin-api audit finalization failed:', error.message);
    return !error;
  };

  try {
    let result: Record<string, unknown>;

    if (action === 'summary') {
      const [u, p, r, t] = await Promise.all([
        server.from('users').select('id', { count: 'exact', head: true }),
        server.from('verification_requests').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
        server.from('content_reports').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
        server.from('support_tickets').select('id', { count: 'exact', head: true }).in('status', ['open','triaged']),
      ]);
      if (u.error || p.error || r.error || t.error) throw new Error('summary_query_failed');
      result = { usersCount: u.count ?? 0, pendingCount: p.count ?? 0, pendingReportsCount: r.count ?? 0, pendingSupportTicketsCount: t.count ?? 0, actorRole };
    } else if (action === 'list_users') {
      const columns = 'id,first_name,last_name,identifier,username,is_verified,is_admin,created_at';
      let rows: Record<string, unknown>[] = [];
      let hasMore = false;
      if (!query) {
        const { data, error } = await server.from('users').select(columns)
          .order('created_at', { ascending: false }).range(offset, offset + limit);
        if (error) throw new Error('users_query_failed');
        const page = data || [];
        hasMore = page.length > limit;
        rows = page.slice(0, limit);
      } else {
        const pattern = '%' + escapeLike(query) + '%';
        const fields = ['first_name', 'last_name', 'identifier', 'username'];
        const matches = await Promise.all(fields.map((field) =>
          server.from('users').select(columns).ilike(field, pattern)
            .order('created_at', { ascending: false }).limit(Math.min(100, limit + offset + 1))
        ));
        if (matches.some((item) => item.error)) throw new Error('users_search_failed');
        const deduped = new Map<string, Record<string, unknown>>();
        for (const item of matches) for (const row of (item.data || [])) deduped.set(String(row.id), row);
        rows = [...deduped.values()].sort((a, b) =>
          String(b.created_at || '').localeCompare(String(a.created_at || ''))
        ).slice(offset, offset + limit);
      }
      const ids = rows.map((row) => String(row.id));
      let moderationRows: Record<string, unknown>[] = [];
      let staffRows: Record<string, unknown>[] = [];
      if (ids.length) {
        const [moderationResult, staffResult] = await Promise.all([
          server.from('admin_user_moderation_state').select('user_id,status,warnings_count,banned_until,last_reason,updated_at').in('user_id',ids),
          server.from('admin_staff_roles').select('user_id,role,status').in('user_id',ids),
        ]);
        if (moderationResult.error || staffResult.error) throw new Error('users_moderation_metadata_failed');
        moderationRows = moderationResult.data || [];
        staffRows = staffResult.data || [];
      }
      const moderationByUser = new Map(moderationRows.map((row) => [String(row.user_id),row]));
      const staffByUser = new Map(staffRows.map((row) => [String(row.user_id),row]));
      result = { users: rows.map((row) => ({ ...row, moderation: moderationByUser.get(String(row.id)) || null, staffRole: staffByUser.get(String(row.id)) || null })), offset, limit, hasMore };
    } else if (action === 'list_verification_requests') {
      let q = server.from('verification_requests')
        .select('id,user_id,reason,status,created_at,reviewed_at,reviewed_by,category,profile_url,extra_details')
        .order('created_at', { ascending: false });
      if (requestStatus !== 'all') q = q.eq('status', requestStatus);
      const { data, error } = await q.range(offset, offset + limit);
      if (error) throw new Error('verification_query_failed');
      const page = data || [];
      result = { requests: page.slice(0, limit), offset, limit, hasMore: page.length > limit };
    } else if (action === 'list_content_reports') {
      let q = server.from('content_reports')
        .select('id,reporter_id,target_type,target_id,target_user_id,reason,details,status,priority,reviewed_by,reviewed_at,created_at')
        .order('priority', { ascending: false }).order('created_at', { ascending: true });
      if (requestStatus !== 'all') q = q.eq('status', requestStatus);
      const { data, error } = await q.range(offset, offset + limit);
      if (error) throw new Error('content_reports_query_failed');
      const page = data || [];
      result = { reports: page.slice(0, limit), offset, limit, hasMore: page.length > limit };
    } else if (action === 'list_support_tickets') {
      let q = server.from('support_tickets').select('id,user_id,category,subject,description,app_version,platform,status,priority,triage_label,assigned_to,staff_note,created_at,updated_at').order('priority',{ascending:false}).order('created_at',{ascending:true});
      if (supportStatus !== 'all') q = q.eq('status',supportStatus);
      const {data,error}=await q.range(offset,offset+limit);
      if(error)throw new Error('support_ticket_query_failed');
      const page=data||[];
      const ticketIds=page.slice(0,limit).map((ticket)=>String(ticket.id));
      let taskRows: Record<string,unknown>[]=[];
      if(ticketIds.length){
        const taskResult=await server.from('admin_development_tasks').select('id,source_ticket_id,title,status,assigned_to,target_branch,integration_branch,created_at').in('source_ticket_id',ticketIds);
        if(taskResult.error)throw new Error('support_ticket_task_lookup_failed');
        taskRows=(taskResult.data||[]).filter((task)=>!['completed','rejected'].includes(String(task.status)));
      }
      const taskByTicket=new Map(taskRows.map((task)=>[String(task.source_ticket_id),task]));
      result={tickets:page.slice(0,limit).map((ticket)=>({...ticket,developmentTask:taskByTicket.get(String(ticket.id))||null})),offset,limit,hasMore:page.length>limit};
    } else if (action === 'review_support_ticket') {
      const {data,error}=await server.from('support_tickets').update({status:supportTicketStatus,assigned_to:user.id,staff_note:supportTicketNote||null,updated_at:new Date().toISOString()})
        .eq('id',supportTicketId).in('status',['open','triaged','in_progress','resolved']).select('id,status,assigned_to,staff_note,updated_at').maybeSingle();
      if(error)throw new Error('support_ticket_review_failed');
      if(!data){await finishAudit('denied',{...auditDetails,reason:'ticket_not_open_or_not_found'});return json({error:'تذكرة الدعم غير موجودة أو مغلقة؛ حدّث القائمة.'},409)}
      result={reviewedTicket:data};
    } else if (action === 'review_content_report') {
      const { data, error } = await server.from('content_reports')
        .update({ status: reportReviewStatus, reviewed_by: user.id, reviewed_at: new Date().toISOString() })
        .eq('id', reportId).in('status', ['pending', 'under_review'])
        .select('id,status,reviewed_by,reviewed_at').maybeSingle();
      if (error) throw new Error('content_report_review_failed');
      if (!data) {
        await finishAudit('denied', { ...auditDetails, reason: 'report_not_pending_or_not_found' });
        return json({ error: 'البلاغ غير موجود أو تمت مراجعته مسبقًا؛ حدّث القائمة.' }, 409);
      }
      result = { reviewedReport: data };
    } else if (action === 'list_user_moderation') {
      const [{data:state,error:stateError},{data:history,error:historyError}] = await Promise.all([
        server.from('admin_user_moderation_state').select('user_id,status,warnings_count,banned_until,last_reason,updated_at').eq('user_id',moderationUserId).maybeSingle(),
        server.from('admin_user_moderation_history').select('id,action,reason,ban_duration,banned_until,actor_user_id,created_at').eq('target_user_id',moderationUserId).order('created_at',{ascending:false}).limit(100),
      ]);
      if(stateError||historyError)throw new Error('user_moderation_history_failed');
      result={moderation:state||{user_id:moderationUserId,status:'active',warnings_count:0,banned_until:null},history:history||[]};
    } else if (action === 'warn_user' || action === 'ban_user' || action === 'unban_user') {
      const {data:target,error:targetError}=await server.from('users').select('id,is_admin,first_name,last_name').eq('id',moderationUserId).maybeSingle();
      if(targetError)throw new Error('moderation_target_lookup_failed');
      if(!target){await finishAudit('denied',{...auditDetails,reason:'target_not_found'});return json({error:'الحساب غير موجود.'},404)}
      if(target.is_admin===true || moderationUserId===user.id){await finishAudit('denied',{...auditDetails,reason:'admin_or_self_protected'});return json({error:'لا يمكن تحذير أو حظر حساب إداري أو حسابك الحالي.'},403)}
      let bannedUntil: string | null = null;
      if(action==='ban_user'){
        const banHours=moderationDuration==='24h'?24:moderationDuration==='168h'?168:720;
        bannedUntil=new Date(Date.now()+banHours*60*60*1000).toISOString();
        const {error}=await server.auth.admin.updateUserById(moderationUserId,{ban_duration:moderationDuration});
        if(error)throw new Error('auth_user_ban_failed');
      }else if(action==='unban_user'){
        const {error}=await server.auth.admin.updateUserById(moderationUserId,{ban_duration:'none'});
        if(error)throw new Error('auth_user_unban_failed');
      }
      const {data:existingState,error:stateReadError}=await server.from('admin_user_moderation_state').select('warnings_count,status,banned_until').eq('user_id',moderationUserId).maybeSingle();
      if(stateReadError)throw new Error('moderation_state_read_failed');
      const nextWarnings=(Number(existingState?.warnings_count)||0)+(action==='warn_user'?1:0);
      const priorBanActive=existingState?.status==='banned'&&existingState?.banned_until&&new Date(String(existingState.banned_until)).getTime()>Date.now();
      const nextState={user_id:moderationUserId,status:action==='ban_user'?'banned':action==='unban_user'?'active':priorBanActive?'banned':'active',warnings_count:nextWarnings,banned_until:action==='ban_user'?bannedUntil:action==='unban_user'?null:priorBanActive?existingState?.banned_until:null,last_reason:moderationReason,updated_by:user.id,updated_at:new Date().toISOString()};
      const {error:stateWriteError}=await server.from('admin_user_moderation_state').upsert(nextState,{onConflict:'user_id'});
      if(stateWriteError)throw new Error('moderation_state_write_failed');
      const {data:historyRow,error:historyError}=await server.from('admin_user_moderation_history').insert({target_user_id:moderationUserId,actor_user_id:user.id,action:action==='warn_user'?'warning':action==='ban_user'?'ban':'unban',reason:moderationReason,ban_duration:action==='ban_user'?moderationDuration:null,banned_until:bannedUntil}).select('id,action,created_at').single();
      if(historyError)throw new Error('moderation_history_write_failed');
      const notificationTitle=action==='warn_user'?'تنبيه من إدارة الواحة':action==='ban_user'?'إيقاف مؤقت للحساب':'تم رفع إيقاف الحساب';
      const notificationBody=action==='warn_user'?`تلقيت تنبيهاً من الإدارة: ${moderationReason}`:action==='ban_user'?`تم إيقاف حسابك مؤقتاً حتى ${bannedUntil}. السبب: ${moderationReason}`:`تم رفع إيقاف حسابك. السبب المسجل: ${moderationReason}`;
      const {error:notificationError}=await server.from('notifications').insert({recipient_id:moderationUserId,title:notificationTitle,body:notificationBody,type:'warning'});
      if(notificationError)console.error('moderation notification could not be queued:',notificationError.message);
      result={moderation:nextState,history:historyRow,notificationQueued:!notificationError,sessionRevocation:'Existing access tokens can remain valid until they expire; new refresh/sign-in attempts are blocked during the ban.'};
    } else if (action === 'list_development_tasks') {
      let q=server.from('admin_development_tasks').select('id,source_ticket_id,title,description,category,priority,status,assigned_to,created_by,approved_by,approved_at,owner_note,target_branch,integration_branch,main_release_authorized,created_at,updated_at').order('priority',{ascending:false}).order('created_at',{ascending:true});
      if(body.status && body.status!=='all')q=q.eq('status',String(body.status));
      const {data,error}=await q.range(offset,offset+limit);
      if(error)throw new Error('development_tasks_query_failed');
      const page=data||[];
      const userIds=[...new Set(page.flatMap((task)=>[task.assigned_to,task.created_by,task.approved_by].filter(Boolean).map(String)))];
      let people:Record<string,unknown>[]=[];
      if(userIds.length){const usersResult=await server.from('users').select('id,first_name,last_name,username').in('id',userIds);if(usersResult.error)throw new Error('development_task_people_failed');people=usersResult.data||[];}
      const peopleById=new Map(people.map((person)=>[String(person.id),person]));
      result={tasks:page.map((task)=>({...task,assignee:peopleById.get(String(task.assigned_to))||null,creator:peopleById.get(String(task.created_by))||null,approver:peopleById.get(String(task.approved_by))||null})),offset,limit,hasMore:page.length>limit};
    } else if (action === 'create_development_task') {
      const {data:assigneeRole,error:assigneeRoleError}=await server.from('admin_staff_roles').select('role,status').eq('user_id',developmentTaskAssignee).maybeSingle();
      if(assigneeRoleError)throw new Error('development_assignee_lookup_failed');
      if(!assigneeRole||assigneeRole.status!=='active'||!['owner','developer'].includes(String(assigneeRole.role)))return json({error:'اختر مطوراً نشطاً أو احتفظ بالمهمة لديك.'},400);
      if(developmentSourceTicketId){
        const {data:ticket,error:ticketError}=await server.from('support_tickets').select('id,status,staff_note').eq('id',developmentSourceTicketId).maybeSingle();
        if(ticketError)throw new Error('development_source_ticket_lookup_failed');
        if(!ticket||['closed','resolved'].includes(String(ticket.status)))return json({error:'الشكوى مغلقة أو غير موجودة؛ حدّث قائمة الدعم.'},409);
      }
      const approvedByOwner=actorRole==='owner';
      const {data:task,error:taskError}=await server.from('admin_development_tasks').insert({source_ticket_id:developmentSourceTicketId||null,title:developmentTaskTitle,description:developmentTaskDescription,category:developmentTaskCategory,priority:developmentTaskPriority,status:approvedByOwner?'approved':'proposed',assigned_to:developmentTaskAssignee,created_by:user.id,approved_by:approvedByOwner?user.id:null,approved_at:approvedByOwner?new Date().toISOString():null,target_branch:'work',integration_branch:'release',main_release_authorized:false}).select('*').single();
      if(taskError||!task)throw new Error('development_task_create_failed');
      if(developmentSourceTicketId && approvedByOwner){
        const {data:ticketUpdate,error:ticketUpdateError}=await server.from('support_tickets').update({status:'in_progress',assigned_to:developmentTaskAssignee,staff_note:`تم اعتماد مهمة تطوير ${task.id}. فرع العمل: work؛ فرع التجميع بعد النجاح: release. main ينتظر أمراً منفصلاً من المالك.`,updated_at:new Date().toISOString()}).eq('id',developmentSourceTicketId).in('status',['open','triaged','in_progress']).select('id,status').maybeSingle();
        if(ticketUpdateError||!ticketUpdate){await server.from('admin_development_tasks').delete().eq('id',task.id);throw new Error('development_task_ticket_link_failed');}
      }
      result={task,ownerApprovalRequired:!approvedByOwner,branchPlan:{work:'approved task destination',release:'integration after verified success',main:'blocked until separate owner release instruction'}};
    } else if (action === 'update_development_task') {
      const {data:task,error:taskReadError}=await server.from('admin_development_tasks').select('id,status,assigned_to,approved_by,source_ticket_id').eq('id',developmentTaskId).maybeSingle();
      if(taskReadError)throw new Error('development_task_lookup_failed');
      if(!task){await finishAudit('denied',{...auditDetails,reason:'task_not_found'});return json({error:'مهمة التطوير غير موجودة.'},404)}
      if(actorRole==='developer' && (String(task.assigned_to||'')!==user.id || !((task.status==='approved'&&developmentTaskStatus==='in_progress')||(task.status==='in_progress'&&developmentTaskStatus==='ready_for_review'))))return json({error:'المطور المكلف فقط يستطيع بدء المهمة أو تسليمها للمراجعة.'},403);
      if(actorRole!=='owner' && actorRole!=='developer')return json({error:'لا تملك صلاحية تحديث مهمة التطوير.'},403);
      if(actorRole==='owner'){
        const ownerTransitions:Record<string,string[]>={proposed:['approved','rejected'],approved:['in_progress'],in_progress:['ready_for_review'],ready_for_review:['completed','in_progress']};
        if(!(ownerTransitions[String(task.status)]||[]).includes(developmentTaskStatus))return json({error:'هذا الانتقال غير مسموح. لا يعتمد المالك الإكمال إلا بعد تسليم المطور للمراجعة.'},409);
      }
      const patch:Record<string,unknown>={status:developmentTaskStatus,updated_at:new Date().toISOString()};
      if(developmentTaskNote)patch.owner_note=developmentTaskNote;
      if(developmentTaskStatus==='approved'){patch.approved_by=user.id;patch.approved_at=new Date().toISOString();}
      const {data:updated,error:updateError}=await server.from('admin_development_tasks').update(patch).eq('id',developmentTaskId).select('*').maybeSingle();
      if(updateError)throw new Error('development_task_update_failed');
      if(!updated)return json({error:'تغيرت حالة المهمة من مستخدم آخر؛ حدّث القائمة.'},409);
      if(['approved','completed','in_progress'].includes(developmentTaskStatus)&&task.source_ticket_id){
        const ticketPatch=developmentTaskStatus==='completed'
          ?{status:'resolved',staff_note:'اكتملت مهمة التطوير '+developmentTaskId+' بعد مراجعة المالك.',updated_at:new Date().toISOString()}
          :{status:'in_progress',assigned_to:updated.assigned_to,staff_note:developmentTaskStatus==='approved'?'اعتمد المالك مهمة التطوير '+developmentTaskId+'.':'أعاد المالك المهمة '+developmentTaskId+' للمطور لاستكمال التعديلات.',updated_at:new Date().toISOString()};
        const {error:ticketError}=await server.from('support_tickets').update(ticketPatch).eq('id',task.source_ticket_id).in('status',['open','triaged','in_progress','resolved']).select('id').maybeSingle();
        if(ticketError){await server.from('admin_development_tasks').update({status:task.status,updated_at:new Date().toISOString()}).eq('id',developmentTaskId);throw new Error('development_task_ticket_sync_failed');}
      }
      result={task:updated};
    } else if (action === 'set_admin_staff_role') {
      const {data:target,error:targetError}=await server.from('users').select('id,is_admin').eq('id',staffTargetUserId).maybeSingle();
      if(targetError)throw new Error('staff_target_lookup_failed');
      if(!target)return json({error:'الحساب المطلوب غير موجود.'},404);
      const {data:existingRole,error:roleError}=await server.from('admin_staff_roles').select('role').eq('user_id',staffTargetUserId).maybeSingle();
      if(roleError)throw new Error('staff_role_lookup_failed');
      if(existingRole?.role==='owner')return json({error:'لا يمكن تغيير دور المالك الأساسي.'},403);
      const {error:roleWriteError}=await server.from('admin_staff_roles').upsert({user_id:staffTargetUserId,role:staffTargetRole,status:staffTargetStatus,assigned_by:user.id,updated_at:new Date().toISOString()},{onConflict:'user_id'});
      if(roleWriteError)throw new Error('staff_role_write_failed');
      result={staff:{user_id:staffTargetUserId,role:staffTargetRole,status:staffTargetStatus}};
    } else if (action === 'list_audit_logs') {
      const { data, error } = await server.from('admin_action_logs')
        .select('id,actor_user_id,action,target_id,outcome,details,created_at')
        .neq('id', audit.id).order('created_at', { ascending: false })
        .range(offset, offset + limit);
      if (error) throw new Error('audit_log_query_failed');
      const page = data || [];
      result = { entries: page.slice(0, limit), offset, limit, hasMore: page.length > limit };
    } else if (action === 'get_management_config') {
      const { data, error } = await server.from('app_settings').select('value').eq('key', 'management_config_v1').maybeSingle();
      if (error) throw new Error('management_config_read_failed');
      let config = DEFAULT_MANAGEMENT_CONFIG;
      if (data?.value) {
        try { config = normalizeManagementConfig(JSON.parse(data.value)); }
        catch (error) { console.error('Stored management config failed validation:', error instanceof Error ? error.message : 'invalid_config'); }
      }
      result = { config };
    } else if (action === 'save_management_config') {
      if (!normalizedManagementConfig) throw new Error('management_config_validation_missing');
      const { error } = await server.from('app_settings').upsert({
        key: 'management_config_v1',
        value: JSON.stringify(normalizedManagementConfig),
        updated_at: new Date().toISOString(),
      }, { onConflict: 'key' });
      if (error) throw new Error('management_config_write_failed');
      result = { config: normalizedManagementConfig, saved: true };
    } else if (action === 'purge_test_media') {
      const { data, error } = await server.storage.from('media').remove([...TEST_MEDIA_OBJECTS]);
      if (error) throw new Error('test_media_storage_remove_failed');
      result = { removedCount: (data || []).length, requestedCount: TEST_MEDIA_OBJECTS.length };
    } else {
      const { data, error } = await server.from('verification_requests')
        .update({ status: reviewStatus, reviewed_by: user.id })
        .eq('id', Number(reviewId)).eq('status', 'pending')
        .select('id,user_id,status,reviewed_at').maybeSingle();
      if (error) throw new Error('verification_update_failed');
      if (!data) {
        await finishAudit('denied', { ...auditDetails, reason: 'not_pending_or_not_found' });
        return json({ error: 'الطلب غير موجود أو تمت مراجعته مسبقًا؛ حدّث القائمة.' }, 409);
      }
      result = { reviewedRequest: data };
    }

    const completionDetails = action === 'purge_test_media'
      ? { ...auditDetails, removedCount: result.removedCount ?? 0 }
      : auditDetails;
    const auditOk = await finishAudit('success', completionDetails);
    if (!auditOk) {
      console.error('admin-api request completed, but audit finalization failed');
      return json({ ...result, warning: 'تمت العملية لكن تعذر تأكيد سجل التدقيق؛ راجع سجل الخادم.' }, 200);
    }
    return json(result);
  } catch (error) {
    console.error('admin-api operation failed:', action, error instanceof Error ? error.message : 'unknown');
    await finishAudit('error', { ...auditDetails, errorCode: 'operation_failed' });
    return json({ error: 'تعذر تنفيذ العملية الآن. حاول التحديث، وإذا استمر الخطأ افحص سجل الخادم.' }, 503);
  }
});
