/**
 * Canonical set of Android / client-dispatched device execution capabilities.
 * Single source of truth shared by /api/victor/chat, /api/victor/tools, and dispatch helpers.
 */
export const DEVICE_EXECUTION_CAPABILITIES: ReadonlySet<string> = new Set([
  'vic.app.launch',
  'vic.call.make',
  'vic.message.send',
  'vic.message.draft',
  'vic.file.write',
  'vic.reminder.set',
  'vic.alarm.set',
  'vic.timer.set',
  'vic.flashlight.toggle',
  'vic.volume.set',
  'vic.media.control',
  'vic.media.play_search',
  'vic.maps.navigate',
  'vic.settings.open',
  'vic.dnd.set',
  'vic.brightness.set',
  'vic.alarm.manage',
  'vic.whatsapp.send',
  'vic.notifications.read',
  'vic.notifications.reply',
  'vic.sms.read',
  'vic.notification.send',
  'vic.device.info',
  'vic.screen.interact',
]);
