import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  signInWithPopup,
  GoogleAuthProvider,
  onAuthStateChanged,
  User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import { CloudSavePayload } from '../types/kubik';

const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
provider.addScope('https://www.googleapis.com/auth/drive.readonly');
provider.addScope('https://www.googleapis.com/auth/drive.file');

let isSigningIn = false;
// Cache OAuth access token strictly in memory (never localStorage/sessionStorage)
let cachedAccessToken: string | null = null;

const DRIVE_BACKUP_FILENAME = 'kubik_cloud_progress.json';

export function initDriveAuth(
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: (user: User | null) => void
) {
  return onAuthStateChanged(auth, (user) => {
    if (user) {
      if (cachedAccessToken) {
        onAuthSuccess?.(user, cachedAccessToken);
      } else if (!isSigningIn) {
        onAuthFailure?.(user);
      }
    } else {
      cachedAccessToken = null;
      onAuthFailure?.(null);
    }
  });
}

export async function signInWithGoogleDrive(): Promise<{ user: User; accessToken: string }> {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Google Drive access token was not returned by sign-in.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
}

export async function signOutGoogleDrive(): Promise<void> {
  await auth.signOut();
  cachedAccessToken = null;
}

export function getCachedDriveToken(): string | null {
  return cachedAccessToken;
}

export async function findExistingDriveBackup(): Promise<{ id: string; modifiedTime?: string } | null> {
  if (!cachedAccessToken) throw new Error('Not signed in to Google Drive.');
  const q = encodeURIComponent(`name = '${DRIVE_BACKUP_FILENAME}' and trashed = false`);
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name,modifiedTime)`,
    {
      headers: { Authorization: `Bearer ${cachedAccessToken}` },
    }
  );
  if (!res.ok) {
    throw new Error(`Google Drive query failed (${res.status}).`);
  }
  const data = await res.json();
  if (Array.isArray(data.files) && data.files.length > 0) {
    return data.files[0];
  }
  return null;
}

export async function uploadProgressToDrive(
  payload: CloudSavePayload,
  existingFileId?: string
): Promise<{ fileId: string; updatedAt: string }> {
  if (!cachedAccessToken) throw new Error('Please sign in with Google first.');

  const boundary = 'kubik_multipart_boundary_' + Date.now();
  const metadata = { name: DRIVE_BACKUP_FILENAME, mimeType: 'application/json' };

  const body =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: application/json\r\n\r\n` +
    `${JSON.stringify(payload)}\r\n` +
    `--${boundary}--`;

  const url = existingFileId
    ? `https://www.googleapis.com/upload/drive/v3/files/${existingFileId}?uploadType=multipart`
    : `https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart`;

  const method = existingFileId ? 'PATCH' : 'POST';

  const res = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${cachedAccessToken}`,
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body,
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Drive upload failed (${res.status}): ${errText}`);
  }
  const result = await res.json();
  return { fileId: result.id, updatedAt: payload.updatedAt };
}

export async function downloadProgressFromDrive(): Promise<CloudSavePayload | null> {
  if (!cachedAccessToken) throw new Error('Please sign in with Google first.');
  const existing = await findExistingDriveBackup();
  if (!existing) return null;

  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${existing.id}?alt=media`,
    {
      headers: { Authorization: `Bearer ${cachedAccessToken}` },
    }
  );
  if (!res.ok) {
    throw new Error(`Drive download failed (${res.status}).`);
  }
  return (await res.json()) as CloudSavePayload;
}

export interface DriveReferenceFile {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  size?: string;
  webViewLink?: string;
}

export async function listDriveReferenceFiles(
  searchTerm: string = ''
): Promise<DriveReferenceFile[]> {
  if (!cachedAccessToken) throw new Error('Please sign in with Google first.');
  const cleanSearch = searchTerm.replace(/'/g, "\\'").trim();
  const typeFilter =
    `(mimeType = 'application/pdf' or mimeType = 'text/html' or mimeType = 'text/plain' or mimeType = 'application/vnd.google-apps.document' or mimeType = 'application/json' or name contains '.pdf' or name contains '.html' or name contains '.htm' or name contains '.txt' or name contains '.md' or name contains '.json')`;
  const qRaw = cleanSearch
    ? `trashed = false and ${typeFilter} and name contains '${cleanSearch}'`
    : `trashed = false and ${typeFilter}`;

  const q = encodeURIComponent(qRaw);
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&orderBy=modifiedTime%20desc&pageSize=30&fields=files(id,name,mimeType,modifiedTime,size,webViewLink)`,
    {
      headers: { Authorization: `Bearer ${cachedAccessToken}` },
    }
  );
  if (!res.ok) {
    throw new Error(`Google Drive file search failed (${res.status}).`);
  }
  const data = (await res.json()) as { files?: DriveReferenceFile[] };
  return Array.isArray(data.files) ? data.files : [];
}

export async function downloadDriveReferenceContent(
  file: DriveReferenceFile
): Promise<{ textContent?: string; objectUrl?: string }> {
  if (!cachedAccessToken) throw new Error('Please sign in with Google first.');

  if (file.mimeType === 'application/vnd.google-apps.document') {
    const res = await fetch(
      `https://www.googleapis.com/drive/v3/files/${file.id}/export?mimeType=text/plain`,
      {
        headers: { Authorization: `Bearer ${cachedAccessToken}` },
      }
    );
    if (!res.ok) {
      throw new Error(`Failed to export Google Doc (${res.status}).`);
    }
    const textContent = await res.text();
    return { textContent };
  }

  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${file.id}?alt=media`,
    {
      headers: { Authorization: `Bearer ${cachedAccessToken}` },
    }
  );
  if (!res.ok) {
    throw new Error(`Failed to open Drive file (${res.status}).`);
  }
  const isPdf =
    file.mimeType === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
  if (isPdf) {
    const blob = await res.blob();
    return { objectUrl: URL.createObjectURL(blob) };
  }
  const textContent = await res.text();
  return { textContent };
}
