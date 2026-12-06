import { GamePhase } from '../types/kubik';

export type DeviceFormFactor = 'mobile' | 'tablet' | 'desktop';

export interface DeviceDetectionInput {
  width: number;
  height: number;
  maxTouchPoints?: number;
  userAgent?: string;
  isCoarsePointer?: boolean;
}

const MOBILE_PHONE_UA_RE =
  /iphone|ipod|windows phone|blackberry|iemobile|opera mini|mobile safari/i;
const TABLET_UA_RE = /ipad|tablet|playbook|silk/i;

/**
 * Classifies the active device into 'mobile' (smartphones), 'tablet', or 'desktop'
 * so mobile omits Face Turns while Tablet, PC, and Computer keep full Face Turn controls.
 */
export function detectDeviceFormFactor(input: DeviceDetectionInput): DeviceFormFactor {
  const width = Math.max(0, input.width || 0);
  const height = Math.max(0, input.height || 0);
  const minDim = Math.min(width, height);
  const maxDim = Math.max(width, height);
  const maxTouchPoints = input.maxTouchPoints ?? 0;
  const ua = (input.userAgent ?? '').trim();
  const isCoarse = Boolean(input.isCoarsePointer);

  const isAndroid = /android/i.test(ua);
  const isAndroidMobile = isAndroid && /mobile/i.test(ua);
  const isAndroidTablet = isAndroid && !/mobile/i.test(ua);
  const isIpad =
    TABLET_UA_RE.test(ua) || (/macintosh/i.test(ua) && maxTouchPoints > 1);

  if (
    minDim > 0 &&
    minDim < 560 &&
    (isCoarse || maxTouchPoints > 0 || isAndroid || MOBILE_PHONE_UA_RE.test(ua))
  ) {
    return 'mobile';
  }

  if (isIpad || isAndroidTablet) {
    return 'tablet';
  }

  if (isAndroidMobile || MOBILE_PHONE_UA_RE.test(ua)) {
    return 'mobile';
  }

  // Fallback purely from viewport + touch metrics when UA is neutral desktop Chromium (e.g. responsive mode)
  if (width > 0 && width < 768) {
    if (minDim < 560 || isCoarse || maxTouchPoints > 0) {
      return 'mobile';
    }
    // Narrow non-touch desktop/tablet viewport >= 560px with fine pointer
    return width < 640 ? 'mobile' : 'tablet';
  }

  if ((isCoarse || maxTouchPoints > 0) && maxDim <= 1366 && width >= 768) {
    return 'tablet';
  }

  return 'desktop';
}

export function shouldShowFaceTurnControls(formFactor: DeviceFormFactor): boolean {
  return formFactor === 'tablet' || formFactor === 'desktop';
}

export const INTRO_SESSION_KEY = 'kubik_intro_played_session_v1';

export function hasPlayedIntroThisSession(
  storage: Pick<Storage, 'getItem'> | null | undefined =
    typeof window !== 'undefined' ? window.sessionStorage : null
): boolean {
  try {
    return storage?.getItem(INTRO_SESSION_KEY) === '1';
  } catch {
    return false;
  }
}

export function markIntroPlayedThisSession(
  storage: Pick<Storage, 'setItem'> | null | undefined =
    typeof window !== 'undefined' ? window.sessionStorage : null
): void {
  try {
    storage?.setItem(INTRO_SESSION_KEY, '1');
  } catch {
    // ignore storage errors
  }
}

export function resolveInitialGamePhase(params: {
  autostart: boolean;
  hasProfile: boolean;
  introPlayedThisSession: boolean;
}): GamePhase {
  if (params.autostart) return 'playing';
  if (!params.hasProfile) return 'onboarding';
  if (params.introPlayedThisSession) return 'title';
  return 'intro';
}

export type MediaPermissionStatus = 'unknown' | 'granted' | 'denied';

export interface MediaPermissionRecord {
  initialPromptDone: boolean;
  cameraStatus: MediaPermissionStatus;
  micStatus: MediaPermissionStatus;
  requestedAt?: string;
}

export const MEDIA_PERMISSION_STORAGE_KEY = 'kubik_media_permission_v1';

const DEFAULT_MEDIA_PERMISSION_STATE: MediaPermissionRecord = {
  initialPromptDone: false,
  cameraStatus: 'unknown',
  micStatus: 'unknown',
};

export function getMediaPermissionState(
  storage: Pick<Storage, 'getItem'> | null | undefined =
    typeof window !== 'undefined' ? window.localStorage : null
): MediaPermissionRecord {
  try {
    const raw = storage?.getItem(MEDIA_PERMISSION_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_MEDIA_PERMISSION_STATE };
    const parsed = JSON.parse(raw) as Partial<MediaPermissionRecord>;
    return {
      initialPromptDone: Boolean(parsed.initialPromptDone),
      cameraStatus:
        parsed.cameraStatus === 'granted' || parsed.cameraStatus === 'denied'
          ? parsed.cameraStatus
          : 'unknown',
      micStatus:
        parsed.micStatus === 'granted' || parsed.micStatus === 'denied'
          ? parsed.micStatus
          : 'unknown',
      requestedAt: typeof parsed.requestedAt === 'string' ? parsed.requestedAt : undefined,
    };
  } catch {
    return { ...DEFAULT_MEDIA_PERMISSION_STATE };
  }
}

export function saveMediaPermissionState(
  patch: Partial<MediaPermissionRecord>,
  storage: Pick<Storage, 'getItem' | 'setItem'> | null | undefined =
    typeof window !== 'undefined' ? window.localStorage : null
): MediaPermissionRecord {
  const current = getMediaPermissionState(storage);
  const next: MediaPermissionRecord = {
    ...current,
    ...patch,
  };
  try {
    storage?.setItem(MEDIA_PERMISSION_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
}

export function shouldRequestInitialMediaPrompt(
  state: MediaPermissionRecord,
  autostart: boolean
): boolean {
  if (autostart) return false;
  return !state.initialPromptDone;
}

export function shouldAutoOpenMediaPrompt(status: MediaPermissionStatus): boolean {
  return status !== 'denied';
}
