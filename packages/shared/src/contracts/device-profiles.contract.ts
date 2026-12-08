/**
 * M6.9–M6.11 — Multi-Form-Factor Device Profile Contracts
 * Readiness schemas for Desktop, Android Landscape, Android TV, Smartwatch, and Smart Glasses.
 * Note: Physical hardware apps for TV/Watch/Glasses remain NOT IMPLEMENTED until target hardware/SDK modules are built.
 */

export type DeviceFormFactor =
  | 'desktop_cockpit'
  | 'android_landscape'
  | 'tv_10ft'
  | 'wear_round'
  | 'ar_hud';

export interface DeviceFormFactorProfile {
  formFactor: DeviceFormFactor;
  voiceFirst: boolean;
  maxResponseChars: number;
  supportsTouch: boolean;
  supportsOverlay: boolean;
  implementationStatus: 'implemented' | 'contract_only';
}

export const DEVICE_FORM_FACTOR_PROFILES: Record<DeviceFormFactor, DeviceFormFactorProfile> = {
  desktop_cockpit: {
    formFactor: 'desktop_cockpit',
    voiceFirst: false,
    maxResponseChars: 4000,
    supportsTouch: false,
    supportsOverlay: false,
    implementationStatus: 'implemented',
  },
  android_landscape: {
    formFactor: 'android_landscape',
    voiceFirst: true,
    maxResponseChars: 1600,
    supportsTouch: true,
    supportsOverlay: true,
    implementationStatus: 'implemented',
  },
  tv_10ft: {
    formFactor: 'tv_10ft',
    voiceFirst: true,
    maxResponseChars: 480,
    supportsTouch: false,
    supportsOverlay: false,
    implementationStatus: 'contract_only',
  },
  wear_round: {
    formFactor: 'wear_round',
    voiceFirst: true,
    maxResponseChars: 220,
    supportsTouch: true,
    supportsOverlay: false,
    implementationStatus: 'contract_only',
  },
  ar_hud: {
    formFactor: 'ar_hud',
    voiceFirst: true,
    maxResponseChars: 160,
    supportsTouch: false,
    supportsOverlay: true,
    implementationStatus: 'contract_only',
  },
};
