import type { WorkerEnv } from '../types';

export interface WhatsAppResetDeliveryResult {
  configured: boolean;
  status: 'sent_api' | 'manual_required';
  detail: string;
}

/**
 * Strictly scoped WhatsApp delivery for one-time password reset tokens ONLY.
 * Never claims live delivery unless WHATSAPP_CLOUD_API_TOKEN & WHATSAPP_PHONE_NUMBER_ID
 * are configured and Meta Graph API returns 2xx.
 */
export async function sendPasswordResetViaWhatsApp(
  env: WorkerEnv,
  recipientPhone: string,
  oneTimePin: string,
  schoolName: string
): Promise<WhatsAppResetDeliveryResult> {
  const token = env.WHATSAPP_CLOUD_API_TOKEN?.trim();
  const phoneId = env.WHATSAPP_PHONE_NUMBER_ID?.trim();

  if (!token || !phoneId) {
    return {
      configured: false,
      status: 'manual_required',
      detail:
        'واجهة WhatsApp Cloud API غير مربوطة بعد في متغيرات البيئة؛ تم إنشاء الرمز المؤقت بأمان ويمكن للإدارة إرساله يدوياً لصاحب الحساب عبر واتساب.',
    };
  }

  // Normalize Iraqi phone to international format (e.g. 0770... -> 964770...)
  const cleaned = recipientPhone.replace(/\D/g, '');
  const e164 = cleaned.startsWith('0') ? `964${cleaned.slice(1)}` : cleaned;

  try {
    const res = await fetch(`https://graph.facebook.com/v20.0/${encodeURIComponent(phoneId)}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: e164,
        type: 'text',
        text: {
          body: `${schoolName} - نسيج مدارس\nرمز استعادة كلمة المرور المؤقت (لمرة واحدة): ${oneTimePin}\nيرجى تسجيل الدخول وتعيين كلمة مرور جديدة فوراً.`,
        },
      }),
    });

    if (!res.ok) {
      return {
        configured: true,
        status: 'manual_required',
        detail: `تعذر الإرسال التلقائي عبر WhatsApp API (HTTP ${res.status})؛ يرجى إرسال الرمز يدوياً.`,
      };
    }

    return {
      configured: true,
      status: 'sent_api',
      detail: 'تم إرسال الرمز المؤقت بنجاح عبر واجهة WhatsApp Business الرسمية.',
    };
  } catch {
    return {
      configured: true,
      status: 'manual_required',
      detail: 'فشل الاتصال بخادم WhatsApp API؛ يرجى إرسال الرمز يدوياً.',
    };
  }
}
