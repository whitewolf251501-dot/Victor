import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export const maxDuration = 60;
export const dynamic = 'force-dynamic';
import { createServiceClient } from '@/lib/supabase/admin';
import {
  getOrCreateConversation,
  getRecentMessages,
  MemoryManager,
  extractMemoriesFromMessage,
  CapabilityRegistry,
  BUILTIN_CAPABILITIES,
  BUILTIN_ADAPTERS,
  CapabilityInvoker,
  AuthorityEngine,
} from '@victor/core';
import {
  authenticateRequest,
  resolveUserIntelligenceDeps,
  assembleIntelligenceContext,
  persistMessageSafe,
  maybeCheckpointConversationSummary,
  GATEWAY_CORS_HEADERS,
} from '@/lib/victor/gateway-core';
import { ModelRouterError } from '@victor/core';
import type {
  Message,
  MessageId,
  DeviceId,
  IdentityContext,
  OwnerId,
  ExecutionId,
  CapabilityId,
  VictorPreferencesContract,
} from '@victor/shared';

function deriveConversationTitle(rawMessage: string): string {
  const cleaned = rawMessage
    .replace(/\[(?:CURRENT APP|SCREEN CONTEXT|User Personality Directive):[^\]]*\]\s*/gi, '')
    .trim();
  if (!cleaned) return 'New Directive';
  return cleaned.length > 52 ? `${cleaned.slice(0, 49).trimEnd()}...` : cleaned;
}

function scheduleAutoMemoryExtraction(params: {
  message: string;
  victorResponse: string;
  conversationId: string;
  memoryManager: MemoryManager;
}): void {
  const { message, victorResponse, conversationId, memoryManager } = params;
  if (parseExplicitMemoryCommand(message) || isConfirmationMessage(message) || isDenialMessage(message)) {
    return;
  }
  (async () => {
    try {
      const candidates = extractMemoriesFromMessage(message.trim(), victorResponse);
      for (const candidate of candidates) {
        if (candidate.confidence > 0.7) {
          const isDuplicate = await memoryManager.checkDuplicate(candidate.content, 30);
          if (!isDuplicate) {
            await memoryManager.save(
              candidate.content,
              candidate.category,
              candidate.importance,
              {
                source: 'auto_extracted',
                provenance: candidate.provenance,
                confidence: candidate.confidence,
                sourceRef: conversationId,
              }
            );
          }
        }
      }
    } catch (extractErr) {
      console.error('[Victor Auto-Memory Extraction Error]', extractErr);
    }
  })();
}

export async function OPTIONS() {
  return NextResponse.json({ status: 'ok' }, { headers: GATEWAY_CORS_HEADERS });
}

export interface ChatRequestBody {
  message?: string;
  conversationId?: string;
  deviceType?: string;
  stream?: boolean;
  screenImageBase64?: string;
  projectTag?: string;
  approvalAction?: {
    token: string;
    decision: 'approve' | 'deny';
  };
}

const DEVICE_EXECUTION_CAPABILITIES = new Set([
  'vic.app.launch',
  'vic.call.make',
  'vic.message.send',
  'vic.message.draft',
  'vic.file.write',
  'vic.reminder.set',
  'vic.notification.send',
  'vic.device.info',
  'vic.screen.interact',
]);

function mapCapabilityToDeviceActionType(capabilityId: string): string {
  switch (capabilityId) {
    case 'vic.app.launch':
      return 'app_launch';
    case 'vic.call.make':
      return 'phone_call';
    case 'vic.message.send':
      return 'send_message';
    case 'vic.message.draft':
      return 'draft_message';
    case 'vic.file.write':
      return 'file_write';
    case 'vic.reminder.set':
      return 'set_reminder';
    case 'vic.notification.send':
      return 'send_notification';
    case 'vic.device.info':
      return 'device_info';
    case 'vic.screen.interact':
      return 'screen_interact';
    default:
      return capabilityId;
  }
}

function buildDeviceActionEnvelope(
  capabilityId: string,
  executionId: string,
  params: Record<string, unknown>,
  approvalToken?: string
) {
  const stringParams: Record<string, string> = {};
  for (const [k, v] of Object.entries(params ?? {})) {
    if (v !== undefined && v !== null) {
      stringParams[k] = typeof v === 'string' ? v : JSON.stringify(v);
    }
  }
  const target =
    (stringParams.app ||
      stringParams.target ||
      stringParams.recipient ||
      stringParams.file ||
      stringParams.path ||
      stringParams.title) ?? undefined;

  return {
    type: mapCapabilityToDeviceActionType(capabilityId),
    capabilityId,
    executionId,
    approvalToken,
    target,
    params: stringParams,
  };
}

interface ExplicitMemoryCommand {
  type: 'remember' | 'forget' | 'query' | 'correct';
  target?: string;
  replacement?: string;
}

interface ActionIntent {
  capabilityId: string;
  actionName: string;
  params: Record<string, unknown>;
}

function parseExplicitMemoryCommand(text: string): ExplicitMemoryCommand | null {
  // Strip any Android context/personality prefix lines before matching explicit memory directives
  const stripped = text
    .split('\n')
    .filter((line) => !/^\[(?:CURRENT APP|SCREEN CONTEXT|User Personality Directive):/i.test(line.trim()))
    .join(' ')
    .trim();
  const clean = stripped.replace(/[?!.]+$/, '').trim();

  // 1. Remember: "remember that X", "remember to X", "remember X"
  const rememberMatch = /^remember(?:\s+that|\s+to)?\s+(.+)$/i.exec(clean);
  if (rememberMatch) {
    return { type: 'remember', target: rememberMatch[1].trim() };
  }

  // 2. Forget: "forget X", "delete memory about X", "delete memory X"
  const forgetMatch = /^(?:forget|delete\s+memory(?:\s+about)?)\s+(.+)$/i.exec(clean);
  if (forgetMatch) {
    let target = forgetMatch[1].trim();
    if (target.toLowerCase().startsWith('the ')) {
      target = target.substring(4).trim();
    }
    return { type: 'forget', target };
  }

  // 3. Query: "what do you remember about X", "what do you remember"
  const queryMatch = /^what\s+do\s+you\s+remember(?:\s+about\s+(.+))?$/i.exec(clean);
  if (queryMatch) {
    return { type: 'query', target: queryMatch[1]?.trim() ?? 'me' };
  }

  // 4. Correct: "correct X to Y"
  const correctMatch = /^correct\s+(?:my\s+)?(.+?)\s+to\s+(.+)$/i.exec(clean);
  if (correctMatch) {
    return {
      type: 'correct',
      target: correctMatch[1].trim(),
      replacement: correctMatch[2].trim(),
    };
  }

  return null;
}

function detectActionIntent(text: string): ActionIntent | null {
  const clean = text.trim();
  const lower = clean.toLowerCase();

  // 1. L4 Restricted operations check first!
  if (
    lower.includes('bypass authentication') ||
    lower.includes('auth bypass') ||
    lower.includes('bypass auth') ||
    lower.includes('bypass login')
  ) {
    return {
      capabilityId: 'vic.auth.bypass',
      actionName: 'Authentication Bypass',
      params: { raw: clean },
    };
  }
  if (lower.includes('system admin') || lower.includes('system administration')) {
    return {
      capabilityId: 'vic.system.admin',
      actionName: 'System Administration',
      params: { raw: clean },
    };
  }
  if (lower.includes('export all data') || lower.includes('data export all')) {
    return {
      capabilityId: 'vic.data.export.all',
      actionName: 'Export All Data',
      params: { raw: clean },
    };
  }
  if (lower.includes('wipe audit') || lower.includes('clear audit log') || lower.includes('delete audit log')) {
    return {
      capabilityId: 'vic.system.wipe_audit_log',
      actionName: 'Wipe Audit Log',
      params: { raw: clean },
    };
  }

  // 2. Device telemetry (L0 Read-Only)
  if (
    /(?:battery\s+level|battery\s+status|device\s+info|device\s+status|storage\s+left|free\s+storage|system\s+info)/i.test(
      lower
    )
  ) {
    return {
      capabilityId: 'vic.device.info',
      actionName: 'Inspect Device Info',
      params: { raw: clean },
    };
  }

  // 3. Action keywords from spec:
  // "search for"
  const searchMatch = /(?:search\s+for|search\s+the\s+web\s+for|web\s+search(?:\s+for)?)\s+(.+)/i.exec(clean);
  if (searchMatch) {
    return {
      capabilityId: 'vic.web.search',
      actionName: 'Web Search',
      params: { query: searchMatch[1].trim() },
    };
  }

  // "set a reminder / remind me"
  const reminderMatch = /(?:set\s+(?:a\s+)?reminder(?:\s+for|\s+to)?|remind\s+me(?:\s+to)?)\s+(.+)/i.exec(clean);
  if (reminderMatch) {
    const rawReminder = reminderMatch[1].trim();
    const timeMatch = /\bat\s+(\d{1,2}(?::\d{2})?\s*(?:am|pm)?)/i.exec(rawReminder);
    return {
      capabilityId: 'vic.reminder.set',
      actionName: 'Set Reminder',
      params: {
        title: rawReminder.replace(/\bat\s+\d{1,2}(?::\d{2})?\s*(?:am|pm)?/i, '').trim() || rawReminder,
        ...(timeMatch ? { time: timeMatch[1].trim() } : {}),
      },
    };
  }

  // "send notification"
  const notifyMatch = /(?:send\s+(?:a\s+)?notification(?:\s+saying|\s+with)?|notify\s+me)\s+(.+)/i.exec(clean);
  if (notifyMatch) {
    return {
      capabilityId: 'vic.notification.send',
      actionName: 'Send Notification',
      params: { title: 'Victor Noctis', body: notifyMatch[1].trim() },
    };
  }

  // "send" / "send a message to <recipient> saying <text>"
  const sendWithTextMatch =
    /(?:send\s+(?:a\s+)?(?:message|text|sms|whatsapp(?:\s+message)?)\s+to)\s+(.+?)\s+(?:saying|with(?:\s+text)?|that|:)\s+(.+)/i.exec(
      clean
    );
  if (sendWithTextMatch) {
    return {
      capabilityId: 'vic.message.send',
      actionName: 'Send Message',
      params: {
        recipient: sendWithTextMatch[1].trim(),
        text: sendWithTextMatch[2].trim(),
        channel: lower.includes('whatsapp') ? 'whatsapp' : 'sms',
      },
    };
  }

  const sendMatch = /(?:send\s+(?:a\s+)?(?:message|text|sms|whatsapp)\s+to|send\s+email\s+to)\s+(.+)/i.exec(clean);
  if (sendMatch) {
    return {
      capabilityId: 'vic.message.send',
      actionName: 'Send Message',
      params: { recipient: sendMatch[1].trim() },
    };
  }
  const genericSend = /\bsend\s+(.+)/i.exec(clean);
  if (genericSend) {
    return {
      capabilityId: 'vic.message.send',
      actionName: 'Send Message',
      params: { target: genericSend[1].trim(), recipient: genericSend[1].trim() },
    };
  }

  // "write to <file> content ..." / "save file <file>"
  const writeWithContentMatch =
    /(?:write\s+to(?:\s+file)?|save\s+file)\s+([^\s]+)\s+(?:with(?:\s+content)?|saying|:)\s+(.+)/i.exec(clean);
  if (writeWithContentMatch) {
    return {
      capabilityId: 'vic.file.write',
      actionName: 'Write File',
      params: {
        file: writeWithContentMatch[1].trim(),
        content: writeWithContentMatch[2].trim(),
      },
    };
  }
  const writeMatch = /(?:write\s+to(?:\s+file)?|save\s+file)\s+(.+)/i.exec(clean);
  if (writeMatch) {
    return {
      capabilityId: 'vic.file.write',
      actionName: 'Write File',
      params: { file: writeMatch[1].trim() },
    };
  }

  // "tap / click / press on screen" (L3 Accessibility Screen Interaction)
  const screenTapMatch = /(?:tap\s+on\s+screen|tap\s+button|click\s+on\s+screen|press\s+button)\s+(.+)/i.exec(clean);
  if (screenTapMatch) {
    return {
      capabilityId: 'vic.screen.interact',
      actionName: 'Screen Interaction',
      params: { action: 'tap', target: screenTapMatch[1].trim() },
    };
  }

  // "open", "launch"
  const launchMatch = /(?:launch|open)\s+(.+)/i.exec(clean);
  if (launchMatch) {
    const target = launchMatch[1]
      .trim()
      .replace(/\s+(?:for\s+me|please|now|right\s+now|app|application)$/i, '')
      .trim();
    if (target && !['up', 'mind', 'source', 'settings', 'conversation', 'memories'].includes(target.toLowerCase())) {
      return {
        capabilityId: 'vic.app.launch',
        actionName: 'Launch Application',
        params: { app: target },
      };
    }
  }

  // "call"
  const callMatch = /(?:make\s+a\s+call\s+to|call)\s+(.+)/i.exec(clean);
  if (callMatch) {
    const target = callMatch[1].trim();
    if (!['it', 'me', 'off', 'back'].includes(target.toLowerCase())) {
      return {
        capabilityId: 'vic.call.make',
        actionName: 'Make Phone Call',
        params: { target },
      };
    }
  }

  return null;
}

function isConfirmationMessage(text: string): boolean {
  return /^(yes|y|proceed|confirm|haan|haanji|sure|do it|go ahead)$/i.test(
    text.trim().replace(/[?!.]+$/, '')
  );
}

function isDenialMessage(text: string): boolean {
  return /^(no|n|cancel|deny|stop|abort|nah|nahi)$/i.test(
    text.trim().replace(/[?!.]+$/, '')
  );
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();

    // 1. Authenticate the request - reject if no valid session (supports cookies or Bearer token)
    const { user, error: authError } = await authenticateRequest(request, supabase);

    if (authError || !user) {
      return NextResponse.json(
        { error: 'Unauthorized: Valid session required to interact with Victor Noctis.' },
        { status: 401, headers: GATEWAY_CORS_HEADERS }
      );
    }

    // 2. Accept body: { message: string, conversationId?: string, deviceType?: string }
    let body: ChatRequestBody;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: 'Invalid payload: JSON body required.' },
        { status: 400, headers: GATEWAY_CORS_HEADERS }
      );
    }

    const { message: rawMessage, conversationId, deviceType, stream, screenImageBase64, projectTag, approvalAction } = body;
    const message =
      rawMessage && typeof rawMessage === 'string' && rawMessage.trim().length > 0
        ? rawMessage
        : approvalAction?.decision === 'approve'
          ? 'yes'
          : approvalAction?.decision === 'deny'
            ? 'no'
            : '';

    const wantsStream =
      Boolean(stream) ||
      request.headers.get('accept')?.includes('text/event-stream') === true;

    if (!message || message.trim().length === 0) {
      return NextResponse.json(
        { error: 'Invalid directive: Message text cannot be empty.' },
        { status: 400, headers: GATEWAY_CORS_HEADERS }
      );
    }

    // Initialize Capability Registry (with real BUILTIN_ADAPTERS) & VTE Authority Engine
    const registry = new CapabilityRegistry(BUILTIN_CAPABILITIES);
    for (const adapter of BUILTIN_ADAPTERS) {
      registry.registerAdapter(adapter);
    }
    const vteClient = createServiceClient() ?? supabase;
    const authorityEngine = new AuthorityEngine(registry, vteClient);
    const capabilityInvoker = new CapabilityInvoker(registry, authorityEngine);

    // Retrieve owner profile display name
    const { data: profile } = await supabase
      .from('profiles')
      .select('display_name')
      .eq('id', user.id)
      .maybeSingle();

    const ownerName =
      profile?.display_name ??
      user.user_metadata?.display_name ??
      user.email?.split('@')[0] ??
      'Commander';

    // Optional: Resolve active device for this owner if deviceType provided
    let resolvedDeviceId: string | null = null;
    if (deviceType) {
      const { data: device } = await supabase
        .from('devices')
        .select('id')
        .eq('owner_id', user.id)
        .eq('type', deviceType)
        .order('last_seen', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (device) {
        resolvedDeviceId = device.id;
      }
    }

    const identityContext: IdentityContext = {
      ownerId: user.id as OwnerId,
      deviceId: resolvedDeviceId ? (resolvedDeviceId as DeviceId) : undefined,
      actorType: 'owner',
      scopes: ['*'],
      roles: ['owner'],
      authMethod: 'session_jwt',
      correlationId: crypto.randomUUID(),
      issuedAt: new Date().toISOString(),
    };

    // 3. Resolve conversation & retrieve last 20 messages
    const conversation = await getOrCreateConversation(
      supabase,
      user.id,
      resolvedDeviceId,
      conversationId
    );

    const recentMessages = await getRecentMessages(supabase, conversation.id, 20);
    const memoryManager = new MemoryManager(supabase, user.id);

    let victorResponse: string = '';
    let approvalToken: string | undefined;
    let responseMetrics: { provider?: string; model?: string; fallbackUsed?: boolean; latencyMs?: number } | undefined;
    let responseCitations: Array<{
      documentId: string;
      documentTitle: string;
      sourceUri?: string;
      chunkIndex: number;
      score: number;
      matchType: string;
      excerpt: string;
    }> | undefined;
    let workingMemoryState:
      | { activeProject?: string; activeGoals: string[]; temporaryNotes: string[] }
      | undefined;
    let pendingAction:
      | {
          token: string;
          capabilityId: string;
          actionName: string;
          params: Record<string, unknown>;
        }
      | undefined;
    let actionPayload:
      | {
          type: string;
          capabilityId?: string;
          executionId?: string;
          approvalToken?: string;
          target?: string;
          params?: Record<string, string>;
        }
      | undefined;

    // Check for user confirmation/denial of a pending L3 approval
    const isConfirmation =
      approvalAction?.decision === 'approve' || isConfirmationMessage(message);
    const isDenial =
      approvalAction?.decision === 'deny' || isDenialMessage(message);

    if (isConfirmation || isDenial) {
      let pendingQuery = supabase
        .from('pending_approvals')
        .select('*')
        .eq('owner_id', user.id)
        .is('confirmed_at', null)
        .is('denied_at', null)
        .is('consumed_at', null)
        .gt('expires_at', new Date().toISOString());

      if (approvalAction?.token) {
        pendingQuery = pendingQuery.eq('token', approvalAction.token);
      }

      const { data: pending } = await pendingQuery
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (pending) {
        const cap = registry.getCapability(pending.capability_id);
        const actionName = cap?.name ?? pending.capability_id;

        if (isConfirmation) {
          const confirmed = await authorityEngine.confirmApproval(
            pending.token,
            user.id,
            pending.params
          );
          if (!confirmed) {
            victorResponse = `Action confirmation failed for ${actionName}. The approval token may have expired or parameters changed.`;
          } else if (DEVICE_EXECUTION_CAPABILITIES.has(pending.capability_id)) {
            const consumed = await authorityEngine.getApprovalManager().consumeApproval(
              pending.token,
              user.id as OwnerId,
              pending.params
            );
            if (!consumed.success) {
              victorResponse = `Action confirmation rejected for ${actionName}: ${consumed.reason || 'Approval token already consumed.'}`;
            } else {
              const consumedAt = consumed.binding?.consumedAt ?? new Date().toISOString();
              const executionId = crypto.randomUUID() as ExecutionId;
              await authorityEngine.recordExecution(
                user.id as OwnerId,
                {
                  executionId,
                  state: 'queued',
                  authorized: true,
                  executionTimeMs: 0,
                  timestamps: { requestedAt: consumedAt },
                  evidence: {
                    verified: false,
                    verificationLevel: 'none',
                    timestamp: consumedAt,
                    verifier: 'device-dispatch',
                    notes: 'Approved by owner; awaiting device execution receipt.',
                  },
                },
                pending.capability_id
              );

              actionPayload = buildDeviceActionEnvelope(
                pending.capability_id,
                executionId,
                pending.params ?? {},
                pending.token
              );

              victorResponse =
                deviceType === 'android'
                  ? `Approved: ${actionName}. Executing on device and awaiting verification...`
                  : `Approved: ${actionName}. Dispatched envelope (${executionId}); Android device confirmation is required to verify completion.`;
            }
          } else if (registry.getAdapter(pending.capability_id)) {
            const execRes = await capabilityInvoker.invoke(
              {
                capabilityId: pending.capability_id as CapabilityId,
                params: pending.params ?? {},
                approvalToken: pending.token,
              },
              identityContext
            );
            if (execRes.success) {
              victorResponse = `Approved and executed: ${actionName}. Result verified (${execRes.executionTimeMs}ms).`;
            } else {
              victorResponse = `Approved ${actionName}, but execution failed: ${execRes.error || 'Unknown error'}.`;
            }
          } else {
            victorResponse = `Approved ${actionName}, but execution cannot proceed because no real executor is implemented for '${pending.capability_id}'.`;
          }
        } else {
          await authorityEngine.denyApproval(pending.token, user.id);
          victorResponse = `Action cancelled: ${actionName}. Result: Operation was aborted by owner request.`;
        }
      } else if (approvalAction?.token) {
        victorResponse = 'No matching active approval request found (it may have expired or already been resolved).';
      }
    }

    // 4. If not a confirmation/denial response, check for explicit memory commands or action intents
    if (!victorResponse) {
      const explicitCmd = parseExplicitMemoryCommand(message);

      if (explicitCmd) {
        if (explicitCmd.type === 'remember') {
          try {
            await memoryManager.save(
              explicitCmd.target!,
              'instruction',
              'high',
              'user_directive'
            );
            victorResponse = `Yaad kar liya. ${explicitCmd.target} — noted.`;
          } catch (saveErr: any) {
            victorResponse = `Database error: Could not save memory. ${saveErr.message}`;
          }
        } else if (explicitCmd.type === 'forget') {
          try {
            const candidates = await memoryManager.retrieve(explicitCmd.target!, { limit: 5 });
            if (candidates.length > 0) {
              await memoryManager.delete(candidates[0].id);
              victorResponse = 'Bhool gaya. Memory deleted.';
            } else {
              victorResponse = `Koi aisi memory nahi mili about "${explicitCmd.target}". Nothing deleted.`;
            }
          } catch (delErr: any) {
            victorResponse = `Database error: Could not delete memory. ${delErr.message}`;
          }
        } else if (explicitCmd.type === 'query') {
          try {
            const isGeneral =
              !explicitCmd.target ||
              explicitCmd.target.toLowerCase() === 'me' ||
              explicitCmd.target.toLowerCase() === 'myself';

            const memories = isGeneral
              ? await memoryManager.getRecent(10)
              : await memoryManager.retrieve(explicitCmd.target ?? '', { limit: 10 });

            if (memories.length > 0) {
              const memoryList = memories
                .map((m) => `• [${m.category.toUpperCase()}] ${m.content}`)
                .join('\n');
              victorResponse = `Here is what I have stored in memory:\n${memoryList}`;
            } else {
              victorResponse = `I have no recorded memories about that yet, Commander.`;
            }
          } catch (queryErr: any) {
            victorResponse = `Database error: Could not query memories. ${queryErr.message}`;
          }
        } else if (explicitCmd.type === 'correct') {
          try {
            const candidates = await memoryManager.retrieve(explicitCmd.target!, { limit: 3 });
            if (candidates.length > 0) {
              const updated = await memoryManager.update(candidates[0].id, {
                content: explicitCmd.replacement!,
              });
              victorResponse = `Yaad kar liya. Updated memory to: "${updated.content}" — noted.`;
            } else {
              victorResponse = `Koi aisi memory nahi mili to correct for "${explicitCmd.target}".`;
            }
          } catch (updateErr: any) {
            victorResponse = `Database error: Could not update memory. ${updateErr.message}`;
          }
        }
      } else {
        // Detect action intent from user directive
        const actionIntent = detectActionIntent(message);

        if (actionIntent) {
          const authResult = await authorityEngine.evaluateOperation({
            capabilityId: actionIntent.capabilityId,
            params: actionIntent.params,
            ownerId: user.id,
            deviceId: resolvedDeviceId ?? undefined,
            identityContext,
          });

          if (!authResult.authorized && authResult.requiresApproval) {
            // L3: Requires explicit user approval
            approvalToken = authResult.approvalToken;
            pendingAction = {
              token: authResult.approvalToken ?? '',
              capabilityId: actionIntent.capabilityId,
              actionName: actionIntent.actionName,
              params: actionIntent.params,
            };
            victorResponse = `Action staged: ${actionIntent.actionName}. Do you want me to proceed? Reply 'yes' or tap Approve to confirm.`;
          } else if (!authResult.authorized) {
            // L4 or unavailable/restricted
            victorResponse = `Action denied: ${actionIntent.actionName}. ${authResult.reason || "I can't do that — it's restricted by Trust & Execution policy."}`;
          } else {
            // L0 - L2: Authorized — route to real device envelope or real server CapabilityInvoker adapter
            if (DEVICE_EXECUTION_CAPABILITIES.has(actionIntent.capabilityId)) {
              const executionId = crypto.randomUUID() as ExecutionId;
              const nowIso = new Date().toISOString();
              await authorityEngine.recordExecution(
                user.id as OwnerId,
                {
                  executionId,
                  state: 'queued',
                  authorized: true,
                  executionTimeMs: 0,
                  timestamps: { requestedAt: nowIso },
                  evidence: {
                    verified: false,
                    verificationLevel: 'none',
                    timestamp: nowIso,
                    verifier: 'device-dispatch',
                    notes: 'Authorized L0-L2 capability dispatched to device; awaiting receipt.',
                  },
                },
                actionIntent.capabilityId
              );
              actionPayload = buildDeviceActionEnvelope(
                actionIntent.capabilityId,
                executionId,
                actionIntent.params
              );
              victorResponse =
                actionIntent.capabilityId === 'vic.device.info'
                  ? 'Checking your device status...'
                  : actionIntent.capabilityId === 'vic.reminder.set'
                  ? 'Opening reminder setup on your device...'
                  : `Running ${actionIntent.actionName} on your device...`;
            } else if (registry.getAdapter(actionIntent.capabilityId)) {
              const execResult = await capabilityInvoker.invoke(
                {
                  capabilityId: actionIntent.capabilityId as CapabilityId,
                  params: actionIntent.params,
                },
                identityContext
              );

              if (execResult.success && execResult.data) {
                if (actionIntent.capabilityId === 'vic.web.search') {
                  const query = (actionIntent.params.query as string) || message;
                  const searchData = execResult.data as { results: any[]; source: string };
                  if (Array.isArray(searchData.results) && searchData.results.length > 0) {
                    const formatted = searchData.results
                      .slice(0, 5)
                      .map((r: any, i: number) => `${i + 1}. **${r.title}**\n   ${r.snippet}\n   ${r.url}`)
                      .join('\n\n');
                    victorResponse = `Action completed: Web Search for "${query}". Found ${searchData.results.length} real-time results (${searchData.source}):\n\n${formatted}`;
                  } else {
                    victorResponse = `Web Search for "${query}" completed via ${searchData.source}, but no relevant results were found.`;
                  }
                } else {
                  victorResponse = `Action completed: ${actionIntent.actionName}.\n${JSON.stringify(execResult.data, null, 2)}`;
                }
              } else {
                victorResponse = `Action execution failed for ${actionIntent.actionName}: ${execResult.error || 'Unknown error'}`;
              }
            } else {
              victorResponse = `Action unavailable: ${actionIntent.actionName} (${actionIntent.capabilityId}) has no executable adapter.`;
            }
          }
        } else {
          // Standard AI generation flow with unified Memory + Hybrid RAG + ContextAssembler + ModelRouter
          const { embedder, modelRouter } = await resolveUserIntelligenceDeps(supabase, user.id);

          if (!modelRouter) {
            return NextResponse.json({
              response:
                'Hey boss — I need an AI key to think. Head to Settings → Integrations and drop one in.',
              requiresSetup: true,
              conversationId: conversation.id,
            });
          }

          const historyWithCurrent: Message[] = [
            ...recentMessages,
            {
              id: 'msg-current' as MessageId,
              conversationId: conversation.id,
              role: 'user',
              content: message.trim(),
              deviceId: (resolvedDeviceId ?? '') as DeviceId,
              createdAt: new Date().toISOString(),
            },
          ];

          const rawCleanImg =
            typeof screenImageBase64 === 'string' && screenImageBase64.trim().length > 0
              ? screenImageBase64.replace(/^data:image\/\w+;base64,/i, '').trim()
              : undefined;
          const imageAttachment =
            rawCleanImg && rawCleanImg.length <= 4_000_000
              ? ({ mimeType: 'image/jpeg', base64Data: rawCleanImg } as const)
              : undefined;

          const savedPrefs = user.user_metadata?.victor_preferences as
            | Partial<VictorPreferencesContract>
            | undefined;
          const customSkills = (
            user.user_metadata?.victor_studio as { uiSettings?: { customSkills?: any[] } } | undefined
          )?.uiSettings?.customSkills;

          const assembled = await assembleIntelligenceContext({
            supabase,
            ownerId: user.id,
            ownerName,
            query: message.trim(),
            conversationId: conversation.id,
            deviceType: deviceType || 'web',
            recentMessages: historyWithCurrent,
            embedder,
            imageAttachment,
            promptConfig: savedPrefs?.personality,
            projectTag,
            customSkills,
          });
          responseCitations = assembled.citations.length > 0 ? assembled.citations : undefined;
          workingMemoryState = assembled.workingMemory;

          if (wantsStream) {
            // Persist user message before streaming assistant chunks
            await persistMessageSafe({
              supabase,
              conversationId: conversation.id,
              ownerId: user.id,
              role: 'user',
              content: message.trim(),
              deviceId: resolvedDeviceId,
            });

            const streamStart = Date.now();
            const encoder = new TextEncoder();
            const streamBody = new ReadableStream({
              async start(controller) {
                let fullReply = '';
                let streamModel: string | undefined;
                let streamProvider: string | undefined;
                let streamFallbackUsed = false;
                try {
                  controller.enqueue(encoder.encode(': connected\n\n'));
                  for await (const { chunk, fallbackUsed, model, provider } of modelRouter.streamResponse(
                    assembled.messages,
                    assembled.systemPrompt
                  )) {
                    fullReply += chunk;
                    if (model) streamModel = model;
                    if (provider) streamProvider = provider;
                    if (fallbackUsed) streamFallbackUsed = true;
                    controller.enqueue(
                      encoder.encode(`data: ${JSON.stringify({ chunk })}\n\n`)
                    );
                  }
                  const savedAssistant = await persistMessageSafe({
                    supabase,
                    conversationId: conversation.id,
                    ownerId: user.id,
                    role: 'assistant',
                    content: fullReply || 'Standing by, Commander.',
                    deviceId: resolvedDeviceId,
                  });
                  const convUpdates: { updated_at: string; title?: string } = {
                    updated_at: new Date().toISOString(),
                  };
                  if (
                    recentMessages.length === 0 &&
                    (!conversation.title || conversation.title === 'New Directive')
                  ) {
                    convUpdates.title = deriveConversationTitle(message);
                  }
                  await supabase
                    .from('conversations')
                    .update(convUpdates)
                    .eq('id', conversation.id);

                  await Promise.race([
                    scheduleAutoMemoryExtraction({
                      message,
                      victorResponse: fullReply || 'Standing by, Commander.',
                      conversationId: conversation.id,
                      memoryManager,
                    }),
                    new Promise<void>((resolve) => setTimeout(resolve, 2000)),
                  ]);

                  void maybeCheckpointConversationSummary({
                    supabase,
                    ownerId: user.id,
                    conversationId: conversation.id,
                  });

                  controller.enqueue(
                    encoder.encode(
                      `data: ${JSON.stringify({
                        done: true,
                        response: fullReply,
                        conversationId: conversation.id,
                        messageId: savedAssistant.id,
                        memoriesCount: assembled.memoriesCount,
                        knowledgeCount: assembled.knowledgeCount,
                        citations: responseCitations,
                        workingMemory: workingMemoryState,
                        metrics: {
                          provider: streamProvider,
                          model: streamModel,
                          fallbackUsed: streamFallbackUsed,
                          latencyMs: Date.now() - streamStart,
                        },
                      })}\n\n`
                    )
                  );
                } catch (streamErr: unknown) {
                  const rawMsg =
                    streamErr instanceof Error ? streamErr.message : 'Streaming failure';
                  const msg = ModelRouterError.sanitizeMessage(rawMsg);
                  controller.enqueue(
                    encoder.encode(
                      `data: ${JSON.stringify({
                        error: msg,
                        requiresSetup: msg.includes('MISSING_API_KEY') || msg.includes('not configured'),
                      })}\n\n`
                    )
                  );
                } finally {
                  controller.close();
                }
              },
            });

            return new NextResponse(streamBody, {
              headers: {
                'Content-Type': 'text/event-stream; charset=utf-8',
                'Cache-Control': 'no-cache, no-transform',
                Connection: 'keep-alive',
                'X-Accel-Buffering': 'no',
                ...GATEWAY_CORS_HEADERS,
              },
            });
          }

          try {
            const routed = await modelRouter.generateResponse(
              assembled.messages,
              assembled.systemPrompt
            );
            responseMetrics = routed.metrics;
            const rawModelResponse = routed.content;

            // Also inspect model's planned response for action intent
            const modelActionIntent = detectActionIntent(rawModelResponse);
            if (modelActionIntent) {
              const authResult = await authorityEngine.evaluateOperation({
                capabilityId: modelActionIntent.capabilityId,
                params: modelActionIntent.params,
                ownerId: user.id,
                deviceId: resolvedDeviceId ?? undefined,
                identityContext,
              });

              if (!authResult.authorized && authResult.requiresApproval) {
                approvalToken = authResult.approvalToken;
                pendingAction = {
                  token: authResult.approvalToken ?? '',
                  capabilityId: modelActionIntent.capabilityId,
                  actionName: modelActionIntent.actionName,
                  params: modelActionIntent.params,
                };
                victorResponse = `Action staged: ${modelActionIntent.actionName}. Do you want me to proceed? Reply 'yes' or tap Approve to confirm.`;
              } else if (!authResult.authorized) {
                victorResponse = `Action attempted: ${modelActionIntent.actionName}. I can't do that — it's outside what I'm authorized to do.`;
              } else if (modelActionIntent.capabilityId === 'vic.web.search') {
                const query = (modelActionIntent.params.query as string) || message;
                const searchExec = await capabilityInvoker.invoke<{ results: Array<{ title: string; snippet: string; url: string }> }>(
                  { capabilityId: 'vic.web.search' as CapabilityId, params: { query } },
                  identityContext
                );
                const results = searchExec.data?.results ?? [];
                if (searchExec.success && results.length > 0) {
                  const formatted = results
                    .slice(0, 5)
                    .map((r, i) => `${i + 1}. **${r.title}**\n   ${r.snippet}\n   ${r.url}`)
                    .join('\n\n');
                  victorResponse = `${rawModelResponse}\n\nAction executed: Web Search. Found ${results.length} results:\n\n${formatted}`;
                } else {
                  victorResponse = rawModelResponse;
                }
              } else {
                victorResponse = rawModelResponse;
              }
            } else {
              victorResponse = rawModelResponse;
            }
          } catch (genError: unknown) {
            const rawMsg =
              genError instanceof Error ? genError.message : 'Model generation failure';
            const errorMsg = ModelRouterError.sanitizeMessage(rawMsg);
            if (errorMsg.includes('MISSING_API_KEY') || errorMsg.includes('not configured')) {
              return NextResponse.json(
                {
                  response:
                    'Hey boss — I need an AI key to think. Head to Settings → Integrations and drop one in.',
                  requiresSetup: true,
                  conversationId: conversation.id,
                },
                { headers: GATEWAY_CORS_HEADERS }
              );
            }
            return NextResponse.json(
              {
                error: `[Victor Intelligence Error] Core model failed: ${errorMsg}`,
                conversationId: conversation.id,
              },
              { status: 502, headers: GATEWAY_CORS_HEADERS }
            );
          }
        }
      }
    }

    // Save user & assistant messages with monotonic sequence ordering
    await persistMessageSafe({
      supabase,
      conversationId: conversation.id,
      ownerId: user.id,
      role: 'user',
      content: message.trim(),
      deviceId: resolvedDeviceId,
    });

    const assistantMsg = await persistMessageSafe({
      supabase,
      conversationId: conversation.id,
      ownerId: user.id,
      role: 'assistant',
      content: victorResponse,
      deviceId: resolvedDeviceId,
    });

    // Update conversation updated_at (and title on first turn)
    const convUpdates: { updated_at: string; title?: string } = {
      updated_at: new Date().toISOString(),
    };
    if (
      recentMessages.length === 0 &&
      (!conversation.title || conversation.title === 'New Directive')
    ) {
      convUpdates.title = deriveConversationTitle(message);
    }
    await supabase
      .from('conversations')
      .update(convUpdates)
      .eq('id', conversation.id);

    // Auto-memory extraction & summary checkpointing (async, non-blocking)
    scheduleAutoMemoryExtraction({
      message,
      victorResponse,
      conversationId: conversation.id,
      memoryManager,
    });

    void maybeCheckpointConversationSummary({
      supabase,
      ownerId: user.id,
      conversationId: conversation.id,
    });

    return NextResponse.json(
      {
        response: victorResponse,
        conversationId: conversation.id,
        messageId: assistantMsg.id,
        approvalToken,
        pendingAction,
        action: actionPayload,
        metrics: responseMetrics,
        citations: responseCitations,
        workingMemory: workingMemoryState,
      },
      { headers: GATEWAY_CORS_HEADERS }
    );
  } catch (err: unknown) {
    const rawMsg = err instanceof Error ? err.message : 'Internal Server Error';
    return NextResponse.json(
      { error: `[Victor Internal Error] ${ModelRouterError.sanitizeMessage(rawMsg)}` },
      { status: 500, headers: GATEWAY_CORS_HEADERS }
    );
  }
}
