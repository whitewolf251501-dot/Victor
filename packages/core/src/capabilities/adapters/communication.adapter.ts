import type { CapabilityAdapter } from '../adapter-interface';
import type { CapabilityId } from '@victor/shared';
import { ProductivityManager } from '../../productivity/productivity-manager';
import type { SupabaseClient } from '@supabase/supabase-js';

function getContextSupabase(context: Record<string, unknown> | undefined): {
  supabase?: SupabaseClient;
  ownerId?: string;
} {
  const ctx = (context?.metadata ?? context) as Record<string, unknown> | undefined;
  return {
    supabase: ctx?.supabase as SupabaseClient | undefined,
    ownerId: typeof ctx?.ownerId === 'string' ? ctx.ownerId : undefined,
  };
}

export const emailDraftAdapter: CapabilityAdapter = {
  capabilityId: 'vic.email.draft' as CapabilityId,
  version: '1.0.0',
  execute: async (params, context) => {
    const to = String(params.to ?? '').trim();
    const subject = String(params.subject ?? '').trim();
    const body = String(params.body ?? '').trim();
    if (!to || !subject || !body) {
      throw new Error('Email draft requires to, subject, and body.');
    }

    const { supabase, ownerId } = getContextSupabase(context as Record<string, unknown> | undefined);
    let storedId: string | undefined;
    if (supabase && ownerId) {
      const pm = new ProductivityManager(supabase, ownerId);
      const saved = await pm.createItem({
        kind: 'note',
        title: `Email Draft -> ${to}: ${subject}`,
        notes: body,
        projectTag: 'email-draft',
      });
      storedId = saved.id;
    }

    return {
      data: {
        drafted: true,
        sent: false,
        draftId: storedId ?? `draft_${Date.now()}`,
        to,
        subject,
        bodyPreview: body.slice(0, 140),
      },
      evidence: {
        verified: true,
        verificationLevel: 'deterministic',
        verifier: 'EmailDraftAdapter',
      },
    };
  },
  checkHealth: async () => ({ status: 'healthy', latencyMs: 5 }),
};

export const emailSendAdapter: CapabilityAdapter = {
  capabilityId: 'vic.email.send' as CapabilityId,
  version: '1.0.0',
  execute: async (params) => {
    const to = String(params.to ?? '').trim();
    const subject = String(params.subject ?? '').trim();
    const body = String(params.body ?? '').trim();
    if (!to || !subject || !body) {
      throw new Error('Email send requires to, subject, and body.');
    }

    const resendKey = process.env.RESEND_API_KEY?.trim();
    const webhookUrl = process.env.EMAIL_WEBHOOK_URL?.trim();

    if (resendKey) {
      const from = process.env.EMAIL_FROM_ADDRESS?.trim() || 'Victor Noctis <onboarding@resend.dev>';
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${resendKey}`,
        },
        body: JSON.stringify({ from, to: [to], subject, text: body }),
      });
      if (!res.ok) {
        const err = await res.text().catch(() => '');
        throw new Error(`Resend API error (${res.status}): ${err}`);
      }
      const resData = (await res.json()) as { id?: string };
      return {
        data: { sent: true, provider: 'resend', messageId: resData.id, to, subject },
        evidence: {
          verified: true,
          verificationLevel: 'external_receipt',
          verifier: 'ResendEmailAPI',
          receipt: {
            provider: 'resend',
            messageId: resData.id ?? null,
            to,
            status: res.status,
          },
        },
      };
    }

    if (webhookUrl) {
      const res = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ to, subject, body }),
      });
      if (!res.ok) {
        throw new Error(`Email webhook failed with HTTP ${res.status}`);
      }
      return {
        data: { sent: true, provider: 'webhook', to, subject },
        evidence: {
          verified: true,
          verificationLevel: 'external_receipt',
          verifier: 'EmailWebhook',
          receipt: {
            provider: 'webhook',
            to,
            status: res.status,
          },
        },
      };
    }

    throw new Error(
      'EMAIL_PROVIDER_UNCONFIGURED: Configure RESEND_API_KEY or EMAIL_WEBHOOK_URL before sending external emails.'
    );
  },
  checkHealth: async () => ({
    status: process.env.RESEND_API_KEY || process.env.EMAIL_WEBHOOK_URL ? 'healthy' : 'degraded',
    latencyMs: 5,
    reason:
      process.env.RESEND_API_KEY || process.env.EMAIL_WEBHOOK_URL
        ? undefined
        : 'RESEND_API_KEY / EMAIL_WEBHOOK_URL not configured',
  }),
};

export const messageDraftAdapter: CapabilityAdapter = {
  capabilityId: 'vic.message.draft' as CapabilityId,
  version: '1.0.0',
  execute: async (params, context) => {
    const recipient = String(params.recipient ?? params.to ?? '').trim();
    const text = String(params.text ?? params.message ?? params.body ?? '').trim();
    const channel = String(params.channel ?? 'sms').trim();
    if (!recipient || !text) {
      throw new Error('Message draft requires recipient and text.');
    }

    const { supabase, ownerId } = getContextSupabase(context as Record<string, unknown> | undefined);
    let storedId: string | undefined;
    if (supabase && ownerId) {
      const pm = new ProductivityManager(supabase, ownerId);
      const saved = await pm.createItem({
        kind: 'note',
        title: `Message Draft (${channel}) -> ${recipient}`,
        notes: text,
        projectTag: 'message-draft',
      });
      storedId = saved.id;
    }

    return {
      data: { drafted: true, sent: false, draftId: storedId ?? `msg_draft_${Date.now()}`, recipient, channel, text },
      evidence: {
        verified: true,
        verificationLevel: 'deterministic',
        verifier: 'MessageDraftAdapter',
      },
    };
  },
  checkHealth: async () => ({ status: 'healthy', latencyMs: 5 }),
};
