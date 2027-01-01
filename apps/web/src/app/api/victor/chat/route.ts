import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export const maxDuration = 60;
export const dynamic = 'force-dynamic';
import { createServiceClient } from '@/lib/supabase/admin';
import {
  getOrCreateConversation,
  getRecentMessages,
  MemoryManager,
  ProductivityManager,
  extractMemoriesFromMessage,
  CapabilityRegistry,
  BUILTIN_CAPABILITIES,
  BUILTIN_ADAPTERS,
  CapabilityInvoker,
  AuthorityEngine,
} from '@victor/core';
import { loadStudioState } from '@/lib/victor/studio-store';
import { DEVICE_EXECUTION_CAPABILITIES } from '@/lib/victor/device-capabilities';
import {
  authenticateRequest,
  resolveUserIntelligenceDeps,
  assembleIntelligenceContext,
  persistMessageSafe,
  maybeCheckpointConversationSummary,
  buildGatewayCorsHeaders,
  enforceRouteRateLimit,
  isCorsOriginAllowed,
  isSimpleGreetingOrSmallTalk,
} from '@/lib/victor/gateway-core';
import {
  runToolOrchestratedChat,
  type OrchestratedOutcomeType,
  type ToolExecutionTrace,
} from '@/lib/victor/tool-orchestrator';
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
}): Promise<void> {
  const { message, victorResponse, conversationId, memoryManager } = params;
  if (parseExplicitMemoryCommand(message) || isConfirmationMessage(message) || isDenialMessage(message)) {
    return Promise.resolve();
  }
  return (async () => {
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

export async function OPTIONS(request: NextRequest) {
  const origin = request.headers.get('origin');
  let requestOrigin: string | null = null;
  try {
    requestOrigin = new URL(request.url).origin;
  } catch {
    requestOrigin = null;
  }
  if (origin && !isCorsOriginAllowed(origin, requestOrigin)) {
    return NextResponse.json({ error: 'Origin not allowed' }, { status: 403 });
  }
  return NextResponse.json({ status: 'ok' }, { headers: buildGatewayCorsHeaders(request) });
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
    case 'vic.alarm.set':
      return 'set_alarm';
    case 'vic.timer.set':
      return 'set_timer';
    case 'vic.flashlight.toggle':
      return 'toggle_flashlight';
    case 'vic.volume.set':
      return 'set_volume';
    case 'vic.media.control':
      return 'media_control';
    case 'vic.media.play_search':
      return 'media_play_search';
    case 'vic.maps.navigate':
      return 'maps_navigate';
    case 'vic.settings.open':
      return 'open_settings';
    case 'vic.dnd.set':
      return 'set_dnd';
    case 'vic.brightness.set':
      return 'set_brightness';
    case 'vic.alarm.manage':
      return 'alarm_manage';
    case 'vic.whatsapp.send':
      return 'whatsapp_send';
    case 'vic.notifications.read':
      return 'notifications_read';
    case 'vic.notifications.reply':
      return 'notifications_reply';
    case 'vic.sms.read':
      return 'sms_read';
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
    (stringParams.appName ||
      stringParams.app ||
      stringParams.target ||
      stringParams.recipient ||
      stringParams.destination ||
      stringParams.setting ||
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

  // 4. Correct / Update: "correct X to Y", "update my X memory to Y", "change my X memory to Y"
  const updateMemMatch =
    /^(?:update|change|edit|modify)\s+(?:my\s+)?(.+?)\s+memor(?:y|ies)\s+(?:to|with)\s+(.+)$/i.exec(clean) ??
    /^(?:update|change|edit|modify)\s+memor(?:y|ies)\s+(?:about|for)\s+(.+?)\s+(?:to|with)\s+(.+)$/i.exec(clean) ??
    /^correct\s+(?:my\s+)?(.+?)\s+to\s+(.+)$/i.exec(clean);
  if (updateMemMatch) {
    return {
      type: 'correct',
      target: updateMemMatch[1].trim(),
      replacement: updateMemMatch[2].trim(),
    };
  }

  return null;
}

function parseRelativeSchedule(raw: string): { cleanTitle: string; dueAt?: string; minutesFromNow?: number } {
  const relMatch = /\bin\s+(\d+)\s*(minutes?|mins?|hours?|hrs?|seconds?|secs?)\b(?:\s+from\s+now)?/i.exec(raw);
  const forRelMatch = /\bfor\s+(\d+)\s*(minutes?|mins?|hours?|hrs?|seconds?|secs?)\s+from\s+now\b/i.exec(raw);
  const m = relMatch ?? forRelMatch;
  let dueAt: string | undefined;
  let minutesFromNow: number | undefined;
  let cleanTitle = raw;

  if (m) {
    const qty = Number(m[1]);
    const unit = m[2].toLowerCase();
    const ms = unit.startsWith('h') ? qty * 3_600_000 : unit.startsWith('s') ? qty * 1000 : qty * 60_000;
    dueAt = new Date(Date.now() + ms).toISOString();
    minutesFromNow = Math.max(1, Math.round(ms / 60_000));
    cleanTitle = raw
      .replace(m[0], '')
      .replace(/^\s*(?:to|for|that)\s+/i, '')
      .replace(/\s+(?:to|for)\s*$/i, '')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  const timeMatch = /\bat\s+(\d{1,2}(?::\d{2})?\s*(?:am|pm)?)/i.exec(cleanTitle);
  if (!dueAt && timeMatch) {
    const stripped = cleanTitle.replace(timeMatch[0], '').replace(/^\s*(?:to|for)\s+/i, '').trim();
    if (stripped) cleanTitle = stripped;
  }

  return { cleanTitle: cleanTitle || raw, dueAt, minutesFromNow };
}

function stripDirectivePrefix(text: string): string {
  return text
    .trim()
    .replace(/^(?:hey\s+victor[,:\s]+|victor[,:\s]+|please\s+|can\s+you\s+|could\s+you\s+|would\s+you\s+)/i, '')
    .trim();
}

function detectActionIntent(text: string): ActionIntent | null {
  const clean = stripDirectivePrefix(text);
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

  // Never treat document/knowledge questions as device launch/action commands
  const looksLikeDocumentQuestion =
    /^(?:from|in|according\s+to|based\s+on)\s+(?:the\s+)?[\w.\-\s]+(?:brief|document|pdf|csv|xlsx|docx|file|report)\b/i.test(clean);
  if (looksLikeDocumentQuestion) {
    return null;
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

  // 3. Explicit timer commands (separate from alarms)
  const timerMatch = /^(?:set\s+(?:a\s+)?timer(?:\s+(?:for|of))?|start\s+(?:a\s+)?timer(?:\s+(?:for|of))?)\s+(.+)/i.exec(clean);
  if (timerMatch) {
    const rawTimer = timerMatch[1].trim().replace(/[?!.]+$/, '');
    const parsed = parseRelativeSchedule(rawTimer);
    return {
      capabilityId: 'vic.timer.set',
      actionName: 'Set Timer',
      params: {
        duration: rawTimer,
        title: parsed.cleanTitle || 'Victor Timer',
        ...(parsed.minutesFromNow ? { minutesFromNow: parsed.minutesFromNow } : {}),
      },
    };
  }

  // 3b. Explicit alarm commands (must precede app launch!)
  const alarmMatch = /^(?:set\s+(?:an?\s+)?alarm(?:\s+(?:for|at))?)\s+(.+)/i.exec(clean);
  if (alarmMatch) {
    const rawAlarm = alarmMatch[1].trim().replace(/[?!.]+$/, '');
    const parsed = parseRelativeSchedule(rawAlarm);
    return {
      capabilityId: 'vic.alarm.set',
      actionName: 'Set Alarm',
      params: {
        title: parsed.cleanTitle || 'Victor Alarm',
        raw: rawAlarm,
        ...(parsed.dueAt ? { dueAt: parsed.dueAt } : {}),
        ...(parsed.minutesFromNow ? { minutesFromNow: parsed.minutesFromNow } : {}),
      },
    };
  }

  // 3c. Flashlight / torch commands
  const flashMatch = /^(?:turn\s+(on|off)|switch\s+(on|off)|toggle)\s+(?:the\s+)?(?:flashlight|torch|flash)(?:\s+(on|off))?$/i.exec(clean)
    || /^(?:flashlight|torch)\s+(on|off)$/i.exec(clean);
  if (flashMatch) {
    const state = (flashMatch[1] || flashMatch[2] || flashMatch[3] || 'on').toLowerCase();
    return {
      capabilityId: 'vic.flashlight.toggle',
      actionName: 'Toggle Flashlight',
      params: { state },
    };
  }

  // 3d. Volume control commands
  const volSetMatch = /^(?:set\s+)?(media|ring|ringer|alarm|notification|call)?\s*volume\s+(?:to\s+)?(\d{1,3})\s*%?$/i.exec(clean);
  if (volSetMatch) {
    return {
      capabilityId: 'vic.volume.set',
      actionName: 'Set Volume',
      params: {
        stream: (volSetMatch[1] || 'media').toLowerCase(),
        percent: Number(volSetMatch[2]),
      },
    };
  }
  const volModeMatch = /^(mute|unmute|volume\s+up|volume\s+down|increase\s+volume|decrease\s+volume|max\s+volume)$/i.exec(clean);
  if (volModeMatch) {
    const m = volModeMatch[1].toLowerCase();
    const mode = m.includes('mute') && !m.includes('unmute') ? 'mute'
      : m.includes('up') || m.includes('increase') || m.includes('unmute') ? 'up'
      : m.includes('max') ? 'max'
      : 'down';
    return {
      capabilityId: 'vic.volume.set',
      actionName: 'Set Volume',
      params: { stream: 'media', mode },
    };
  }

  // 3e. Media playback commands
  const mediaMatch = /^(pause|resume|play|skip|next\s+track|next\s+song|previous\s+track|previous\s+song|stop\s+music)(?:\s+(?:the\s+)?(?:music|song|video|media))?$/i.exec(clean);
  if (mediaMatch) {
    const raw = mediaMatch[1].toLowerCase();
    const command = raw.includes('pause') ? 'pause'
      : raw.includes('skip') || raw.includes('next') ? 'next'
      : raw.includes('prev') ? 'previous'
      : raw.includes('stop') ? 'stop'
      : 'play';
    return {
      capabilityId: 'vic.media.control',
      actionName: 'Media Control',
      params: { command },
    };
  }

  // 3f. Maps / navigation commands
  const navMatch = /^(?:navigate\s+to|directions\s+to|take\s+me\s+to)\s+(.+)/i.exec(clean);
  if (navMatch) {
    return {
      capabilityId: 'vic.maps.navigate',
      actionName: 'Maps Navigation',
      params: { destination: navMatch[1].trim(), mode: 'navigate' },
    };
  }

  // 3g. Android Settings Panel shortcuts (Wi-Fi, Bluetooth, Internet, Display, Volume, Battery)
  const settingsPanelMatch = /^(?:open|turn\s+(?:on|off)|toggle)\s+(?:the\s+)?(wi-?fi|bluetooth|mobile\s+data|internet|airplane\s+mode|display|brightness|battery)(?:\s+settings?)?$/i.exec(clean);
  if (settingsPanelMatch) {
    const raw = settingsPanelMatch[1].toLowerCase();
    const setting = raw.includes('wi') ? 'wifi'
      : raw.includes('blue') ? 'bluetooth'
      : raw.includes('data') || raw.includes('internet') ? 'internet'
      : raw.includes('air') ? 'airplane'
      : raw.includes('bright') || raw.includes('display') ? 'display'
      : 'battery';
    return {
      capabilityId: 'vic.settings.open',
      actionName: 'Open Settings Panel',
      params: { setting },
    };
  }

  // 3h. DND / Vibrate / Normal mode commands
  const dndMatch = /^(?:turn\s+(on|off)|enable|disable)\s+(?:do\s+not\s+disturb|dnd)$/i.exec(clean)
    || /^(?:set\s+(?:phone\s+)?(?:mode\s+)?(?:to\s+)?)(vibrate|normal|ring|dnd|silent)$/i.exec(clean);
  if (dndMatch) {
    const raw = (dndMatch[1] || '').toLowerCase();
    const mode = raw === 'silent' ? 'on' : raw === 'vibrate' || raw === 'normal' || raw === 'ring' ? raw : raw === 'off' ? 'off' : 'on';
    return {
      capabilityId: 'vic.dnd.set',
      actionName: 'Set DND / Ringer Mode',
      params: { mode },
    };
  }

  // 3i. Screen brightness commands
  const brightMatch = /^(?:set\s+)?brightness\s+(?:to\s+)?(\d{1,3})\s*%?$/i.exec(clean);
  if (brightMatch) {
    return {
      capabilityId: 'vic.brightness.set',
      actionName: 'Set Screen Brightness',
      params: { percent: Number(brightMatch[1]) },
    };
  }

  // 3j. Show alarms / timers / dismiss alarm
  if (/^(?:show|list|view|open)\s+(?:my\s+)?alarms?$/i.test(clean)) {
    return { capabilityId: 'vic.alarm.manage', actionName: 'Show Alarms', params: { operation: 'show' } };
  }
  if (/^(?:show|list|view|open)\s+(?:my\s+)?timers?$/i.test(clean)) {
    return { capabilityId: 'vic.alarm.manage', actionName: 'Show Timers', params: { operation: 'timers' } };
  }
  if (/^(?:dismiss|cancel|stop)\s+(?:my\s+)?alarm$/i.test(clean)) {
    return { capabilityId: 'vic.alarm.manage', actionName: 'Dismiss Alarm', params: { operation: 'dismiss' } };
  }

  // 3k. Play specific song/video by name
  const playSearchMatch = /^play\s+(.+?)(?:\s+on\s+(youtube|spotify|music))?$/i.exec(clean);
  if (playSearchMatch && !/^(?:music|song|video|media)$/i.test(playSearchMatch[1].trim())) {
    return {
      capabilityId: 'vic.media.play_search',
      actionName: 'Play Media by Search',
      params: {
        query: playSearchMatch[1].trim(),
        provider: (playSearchMatch[2] || '').toLowerCase(),
      },
    };
  }

  // 3l. Read notifications / SMS
  if (/^(?:read|show|check)\s+(?:my\s+)?(?:recent\s+)?notifications?$/i.test(clean)) {
    return { capabilityId: 'vic.notifications.read', actionName: 'Read Notifications', params: { limit: 5 } };
  }
  if (/^(?:read|show|check)\s+(?:my\s+)?(?:recent\s+)?(?:sms|texts|text\s+messages)$/i.test(clean)) {
    return { capabilityId: 'vic.sms.read', actionName: 'Read SMS Inbox', params: { limit: 5 } };
  }

  // 3m. Direct WhatsApp / Telegram deep-link send (L3 approval enforced)
  const waMatch = /^(?:send\s+(?:a\s+)?(whatsapp|telegram)(?:\s+message)?\s+to)\s+(.+?)\s+(?:saying|that|:)\s+(.+)/i.exec(clean);
  if (waMatch) {
    return {
      capabilityId: 'vic.whatsapp.send',
      actionName: 'Send WhatsApp/Telegram Message',
      params: {
        app: waMatch[1].toLowerCase(),
        recipient: waMatch[2].trim(),
        message: waMatch[3].trim(),
      },
    };
  }

  // 4. Action keywords anchored to directive start
  const searchMatch = /^(?:search\s+for|search\s+the\s+web\s+for|web\s+search(?:\s+for)?)\s+(.+)/i.exec(clean);
  if (searchMatch) {
    return {
      capabilityId: 'vic.web.search',
      actionName: 'Web Search',
      params: { query: searchMatch[1].trim() },
    };
  }

  const reminderMatch = /^(?:set\s+(?:a\s+)?reminder(?:\s+for|\s+to)?|remind\s+me(?:\s+to)?)\s+(.+)/i.exec(clean);
  if (reminderMatch) {
    const rawReminder = reminderMatch[1].trim().replace(/[.]+$/, '');
    const parsed = parseRelativeSchedule(rawReminder);
    const timeMatch = /\bat\s+(\d{1,2}(?::\d{2})?\s*(?:am|pm)?)/i.exec(rawReminder);
    return {
      capabilityId: 'vic.reminder.set',
      actionName: 'Set Reminder',
      params: {
        title: parsed.cleanTitle,
        ...(parsed.dueAt ? { dueAt: parsed.dueAt } : {}),
        ...(parsed.minutesFromNow ? { minutesFromNow: parsed.minutesFromNow } : {}),
        ...(timeMatch ? { time: timeMatch[1].trim() } : {}),
      },
    };
  }

  const notifyMatch = /^(?:send\s+(?:a\s+)?notification(?:\s+saying|\s+with)?|notify\s+me)\s+(.+)/i.exec(clean);
  if (notifyMatch) {
    return {
      capabilityId: 'vic.notification.send',
      actionName: 'Send Notification',
      params: { title: 'Victor Noctis', body: notifyMatch[1].trim() },
    };
  }

  const sendWithTextMatch =
    /^(?:send\s+(?:a\s+)?(?:message|text|sms|whatsapp(?:\s+message)?)\s+to)\s+(.+?)\s+(?:saying|with(?:\s+text)?|that|:)\s+(.+)/i.exec(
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

  const sendMatch = /^(?:send\s+(?:a\s+)?(?:message|text|sms|whatsapp(?:\s+message)?)\s+to|send\s+email\s+to)\s+(.+)/i.exec(clean);
  if (sendMatch) {
    return {
      capabilityId: 'vic.message.send',
      actionName: 'Send Message',
      params: { recipient: sendMatch[1].trim() },
    };
  }

  const writeWithContentMatch =
    /^(?:write\s+to(?:\s+file)?|save\s+file)\s+([^\s]+)\s+(?:with(?:\s+content)?|saying|:)\s+(.+)/i.exec(clean);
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
  const writeMatch = /^(?:write\s+to(?:\s+file)?|save\s+file)\s+(.+)/i.exec(clean);
  if (writeMatch) {
    return {
      capabilityId: 'vic.file.write',
      actionName: 'Write File',
      params: { file: writeMatch[1].trim() },
    };
  }

  const screenTapMatch = /^(?:tap\s+on\s+screen|tap\s+button|click\s+on\s+screen|press\s+button)\s+(.+)/i.exec(clean);
  if (screenTapMatch) {
    return {
      capabilityId: 'vic.screen.interact',
      actionName: 'Screen Interaction',
      params: { action: 'tap', target: screenTapMatch[1].trim() },
    };
  }

  // Strictly anchor "open" / "launch" to start of directive so "launch window" never triggers app launch
  const launchMatch = /^(?:launch|open)\s+(?:the\s+)?(.+)/i.exec(clean);
  if (launchMatch) {
    const target = launchMatch[1]
      .trim()
      .replace(/[?!.]+$/, '')
      .replace(/\s+(?:for\s+me|please|now|right\s+now|app|application)$/i, '')
      .trim();
    const blockedTargets = new Set([
      'up', 'mind', 'source', 'settings', 'conversation', 'memories', 'window', 'date',
    ]);
    if (target && target.length <= 40 && !blockedTargets.has(target.toLowerCase())) {
      return {
        capabilityId: 'vic.app.launch',
        actionName: 'Launch Application',
        params: { app: target },
      };
    }
  }

  const callMatch = /^(?:make\s+a\s+call\s+to|call)\s+(.+)/i.exec(clean);
  if (callMatch) {
    const target = callMatch[1].trim().replace(/[?!.]+$/, '');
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
  const corsHeaders = buildGatewayCorsHeaders(request);
  try {
    const supabase = await createClient();

    // 1. Authenticate the request - reject if no valid session (supports cookies or Bearer token)
    const { user, error: authError } = await authenticateRequest(request, supabase);

    if (authError || !user) {
      return NextResponse.json(
        { error: 'Unauthorized: Valid session required to interact with Victor Noctis.' },
        { status: 401, headers: corsHeaders }
      );
    }

    const rateLimited = enforceRouteRateLimit(request, {
      userId: user.id,
      routeKey: 'victor:chat',
      maxRequests: 30,
      windowMs: 60_000,
      headers: corsHeaders,
    });
    if (rateLimited) return rateLimited;

    // 2. Accept body: { message: string, conversationId?: string, deviceType?: string }
    let body: ChatRequestBody;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: 'Invalid payload: JSON body required.' },
        { status: 400, headers: corsHeaders }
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
        { status: 400, headers: corsHeaders }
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

    // Retrieve owner profile display name & optional active device in parallel
    const [{ data: profile }, deviceRes] = await Promise.all([
      supabase
        .from('profiles')
        .select('display_name')
        .eq('id', user.id)
        .maybeSingle(),
      deviceType
        ? supabase
            .from('devices')
            .select('id')
            .eq('owner_id', user.id)
            .eq('type', deviceType)
            .order('last_seen', { ascending: false })
            .limit(1)
            .maybeSingle()
        : Promise.resolve({ data: null }),
    ]);

    const rawDisplayName =
      profile?.display_name ??
      user.user_metadata?.display_name ??
      null;
    const ownerName =
      typeof rawDisplayName === 'string' &&
      rawDisplayName.trim().length > 0 &&
      rawDisplayName.trim().toLowerCase() !== 'victor'
        ? rawDisplayName.trim()
        : 'Shlok';

    const resolvedDeviceId: string | null = deviceRes?.data?.id ?? null;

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
    let outcomeType: OrchestratedOutcomeType | undefined;
    let toolExecutions: ToolExecutionTrace[] | undefined;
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
              const targetMem = candidates[0];
              const evalRes = await authorityEngine.evaluateOperation({
                capabilityId: 'vic.memory.delete',
                params: { id: targetMem.id, preview: targetMem.content.slice(0, 140) },
                ownerId: user.id,
                identityContext,
              });
              if (!evalRes.authorized && evalRes.requiresApproval && evalRes.approvalToken) {
                pendingAction = {
                  token: evalRes.approvalToken,
                  capabilityId: 'vic.memory.delete',
                  actionName: 'Delete Memory',
                  params: { id: targetMem.id, preview: targetMem.content.slice(0, 140) },
                };
                victorResponse = `Confirm deletion of this memory? "${targetMem.content.slice(0, 140)}" — Approve or deny to continue.`;
              } else {
                victorResponse = evalRes.reason || 'Memory deletion requires owner approval and could not be staged.';
              }
            } else {
              victorResponse = `Koi aisi memory nahi mili about "${explicitCmd.target}". Nothing deleted.`;
            }
          } catch (delErr: any) {
            victorResponse = `Database error: Could not stage memory deletion. ${delErr.message}`;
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
              victorResponse = `I have no recorded memories about that yet, ${ownerName}.`;
            }
          } catch (queryErr: any) {
            victorResponse = `Database error: Could not query memories. ${queryErr.message}`;
          }
        } else if (explicitCmd.type === 'correct') {
          try {
            let candidates = await memoryManager.retrieve(explicitCmd.target!, { limit: 10 });
            if (candidates.length === 0) {
              const allRecent = await memoryManager.getRecent(50);
              const targetLower = explicitCmd.target!.toLowerCase();
              const targetWords = targetLower.split(/\s+/).filter((w) => w.length >= 3);
              candidates = allRecent.filter((m) => {
                const c = m.content.toLowerCase();
                return c.includes(targetLower) || targetWords.some((w) => c.includes(w));
              });
            }
            if (candidates.length > 0) {
              const targetMem = candidates[0];
              let nextContent = explicitCmd.replacement!;
              // If the replacement is a short value (e.g. "11:00 AM") and existing memory has a clock time, preserve surrounding facts
              const timePattern = /\b\d{1,2}(?::\d{2})?\s*(?:am|pm)\b/i;
              if (timePattern.test(targetMem.content) && timePattern.test(explicitCmd.replacement!) && explicitCmd.replacement!.length <= 16) {
                nextContent = targetMem.content.replace(timePattern, explicitCmd.replacement!.trim());
              }
              const updated = await memoryManager.update(targetMem.id, {
                content: nextContent,
              });
              // Update any exact duplicate rows for the same previous content so cross-session recall is consistent
              const duplicates = candidates.slice(1).filter(
                (m) => m.content.trim().toLowerCase() === targetMem.content.trim().toLowerCase()
              );
              for (const dup of duplicates) {
                await memoryManager.update(dup.id, { content: nextContent });
              }
              // Verify persisted value with an independent DB read
              const { data: verifiedRow, error: verifyErr } = await supabase
                .from('memories')
                .select('id, content')
                .eq('id', updated.id)
                .eq('owner_id', user.id)
                .single();
              if (verifyErr || !verifiedRow || verifiedRow.content !== nextContent) {
                victorResponse = `Database verification failed: memory update could not be confirmed.`;
              } else {
                victorResponse = `Memory updated and verified: "${verifiedRow.content}"`;
              }
            } else {
              victorResponse = `I couldn't find any existing memory matching "${explicitCmd.target}". Nothing was updated.`;
            }
          } catch (updateErr: any) {
            victorResponse = `Database error: Could not update memory. ${updateErr.message}`;
          }
        }
      } else {
        // Resolve intelligence deps & studio state in parallel
        const [{ embedder, modelRouter }, studioState] = await Promise.all([
          resolveUserIntelligenceDeps(supabase, user.id),
          loadStudioState(supabase, user),
        ]);

        if (!modelRouter) {
          const fallbackIntent = detectActionIntent(message);
          if (!fallbackIntent) {
            return NextResponse.json({
              response:
                'Hey boss — I need an AI key to think. Head to Settings → Integrations and drop one in.',
              requiresSetup: true,
              conversationId: conversation.id,
            });
          }

          const authResult = await authorityEngine.evaluateOperation({
            capabilityId: fallbackIntent.capabilityId,
            params: fallbackIntent.params,
            ownerId: user.id,
            deviceId: resolvedDeviceId ?? undefined,
            identityContext,
          });

          if (!authResult.authorized && authResult.requiresApproval) {
            approvalToken = authResult.approvalToken;
            pendingAction = {
              token: authResult.approvalToken ?? '',
              capabilityId: fallbackIntent.capabilityId,
              actionName: fallbackIntent.actionName,
              params: fallbackIntent.params,
            };
            victorResponse = `Action staged: ${fallbackIntent.actionName}. Do you want me to proceed? Reply 'yes' or tap Approve to confirm.`;
          } else if (!authResult.authorized) {
            victorResponse = `Action denied: ${fallbackIntent.actionName}. ${authResult.reason || "I can't do that — it's restricted by Trust & Execution policy."}`;
          } else if (DEVICE_EXECUTION_CAPABILITIES.has(fallbackIntent.capabilityId)) {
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
              fallbackIntent.capabilityId
            );
            actionPayload = buildDeviceActionEnvelope(
              fallbackIntent.capabilityId,
              executionId,
              fallbackIntent.params
            );
            victorResponse = `Running ${fallbackIntent.actionName} on your device...`;
          } else if (registry.getAdapter(fallbackIntent.capabilityId)) {
            const execResult = await capabilityInvoker.invoke(
              {
                capabilityId: fallbackIntent.capabilityId as CapabilityId,
                params: fallbackIntent.params,
              },
              identityContext
            );
            victorResponse = execResult.success
              ? `Action completed: ${fallbackIntent.actionName}.\n${JSON.stringify(execResult.data, null, 2)}`
              : `Action execution failed for ${fallbackIntent.actionName}: ${execResult.error || 'Unknown error'}`;
          } else {
            victorResponse = `Action unavailable: ${fallbackIntent.actionName} (${fallbackIntent.capabilityId}) has no executable adapter.`;
          }
        } else {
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

          const mimeMatch =
            typeof screenImageBase64 === 'string'
              ? /^data:(image\/(?:png|jpeg|jpg|webp));base64,/i.exec(screenImageBase64.trim())
              : null;
          const detectedMime: 'image/jpeg' | 'image/png' =
            mimeMatch?.[1]?.toLowerCase() === 'image/png' ? 'image/png' : 'image/jpeg';
          const rawCleanImg =
            typeof screenImageBase64 === 'string' && screenImageBase64.trim().length > 0
              ? screenImageBase64.replace(/^data:image\/\w+;base64,/i, '').trim()
              : undefined;
          const imageAttachment =
            rawCleanImg && rawCleanImg.length <= 4_000_000
              ? ({ mimeType: detectedMime, base64Data: rawCleanImg } as const)
              : undefined;

          const savedPrefs = user.user_metadata?.victor_preferences as
            | Partial<VictorPreferencesContract>
            | undefined;
          const customSkills = (
            studioState?.uiSettings as { customSkills?: any[] } | undefined
          )?.customSkills;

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
          // Ensure Victor always knows the current calendar date/year (prevents stale search queries like "2024 trends").
          const now = new Date();
          const currentDateIso = now.toISOString().slice(0, 10);
          const currentYear = now.getUTCFullYear();
          const dateContextLine = `\n\nCurrent date: ${currentDateIso} (year ${currentYear}). Always use ${currentYear} for current/latest web searches and time-sensitive answers.`;
          if (!assembled.systemPrompt.includes(currentDateIso)) {
            assembled.systemPrompt = `${assembled.systemPrompt}${dateContextLine}`;
          }
          responseCitations = assembled.citations.length > 0 ? assembled.citations : undefined;
          workingMemoryState = assembled.workingMemory;

          const productivityManager = new ProductivityManager(supabase, user.id);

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
                  const useFastCasual =
                    !imageAttachment && isSimpleGreetingOrSmallTalk(message.trim());
                  let orchestrated: Awaited<ReturnType<typeof runToolOrchestratedChat>> | null = null;
                  let streamedIncrementally = false;
                  if (useFastCasual) {
                    const stream = modelRouter.streamResponse(
                      assembled.messages,
                      assembled.systemPrompt
                    );
                    for await (const frame of stream) {
                      if (frame.chunk) {
                        streamedIncrementally = true;
                        fullReply += frame.chunk;
                        controller.enqueue(
                          encoder.encode(`data: ${JSON.stringify({ chunk: frame.chunk })}\n\n`)
                        );
                      }
                      if (frame.model) streamModel = frame.model;
                      if (frame.provider) streamProvider = frame.provider;
                      if (frame.fallbackUsed) streamFallbackUsed = true;
                    }
                    if (!fullReply.trim()) {
                      fullReply = `Hey ${ownerName}, I'm here and ready.`;
                    }
                  } else {
                    orchestrated = await runToolOrchestratedChat({
                      modelRouter,
                      messages: assembled.messages,
                      systemPrompt: assembled.systemPrompt,
                      ownerId: user.id,
                      deviceId: resolvedDeviceId,
                      conversationId: conversation.id,
                      identityContext,
                      authorityEngine,
                      capabilityInvoker,
                      registry,
                      customSkills,
                      supabase,
                      memoryManager,
                      productivityManager,
                      signal: request.signal,
                    });

                    fullReply = orchestrated.response || `Standing by, ${ownerName}.`;
                    streamModel = orchestrated.metrics?.model;
                    streamProvider = orchestrated.metrics?.provider;
                    streamFallbackUsed = Boolean(orchestrated.metrics?.fallbackUsed);
                  }

                  if (fullReply && !streamedIncrementally) {
                    const sentences = fullReply.match(/[^.!?\n]+[.!?\n]*/g) ?? [fullReply];
                    for (const sentence of sentences) {
                      if (sentence) {
                        controller.enqueue(
                          encoder.encode(`data: ${JSON.stringify({ chunk: sentence })}\n\n`)
                        );
                      }
                    }
                  }
                  const savedAssistant = await persistMessageSafe({
                    supabase,
                    conversationId: conversation.id,
                    ownerId: user.id,
                    role: 'assistant',
                    content: fullReply,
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
                      victorResponse: fullReply,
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
                        outcomeType: orchestrated?.outcomeType ?? 'conversation',
                        toolExecutions: orchestrated?.toolExecutions,
                        approvalToken: orchestrated?.approvalToken,
                        pendingAction: orchestrated?.pendingAction,
                        action: orchestrated?.action,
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
                ...corsHeaders,
              },
            });
          }

          try {
            const orchestrated = await runToolOrchestratedChat({
              modelRouter,
              messages: assembled.messages,
              systemPrompt: assembled.systemPrompt,
              ownerId: user.id,
              deviceId: resolvedDeviceId,
              conversationId: conversation.id,
              identityContext,
              authorityEngine,
              capabilityInvoker,
              registry,
              customSkills,
              supabase,
              memoryManager,
              productivityManager,
              signal: request.signal,
            });
            responseMetrics = orchestrated.metrics;
            victorResponse = orchestrated.response;
            outcomeType = orchestrated.outcomeType;
            toolExecutions = orchestrated.toolExecutions;
            if (orchestrated.approvalToken) approvalToken = orchestrated.approvalToken;
            if (orchestrated.pendingAction) pendingAction = orchestrated.pendingAction;
            if (orchestrated.action) actionPayload = orchestrated.action;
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
                { headers: corsHeaders }
              );
            }
            return NextResponse.json(
              {
                error: `[Victor Intelligence Error] Core model failed: ${errorMsg}`,
                conversationId: conversation.id,
              },
              { status: 502, headers: corsHeaders }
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
        outcomeType,
        toolExecutions,
        conversationId: conversation.id,
        messageId: assistantMsg.id,
        approvalToken,
        pendingAction,
        action: actionPayload,
        metrics: responseMetrics,
        citations: responseCitations,
        workingMemory: workingMemoryState,
      },
      { headers: corsHeaders }
    );
  } catch (err: unknown) {
    const rawMsg = err instanceof Error ? err.message : 'Internal Server Error';
    return NextResponse.json(
      { error: `[Victor Internal Error] ${ModelRouterError.sanitizeMessage(rawMsg)}` },
      { status: 500, headers: corsHeaders }
    );
  }
}
