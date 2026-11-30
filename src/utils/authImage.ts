import axios from 'axios';

/**
 * Fetch an authenticated image as a blob object URL.
 * Callers must URL.revokeObjectURL when the URL is no longer needed
 * (unmount or source change) — never on every render.
 */
export async function fetchAuthorizedImageObjectUrl(
    path: string,
    options?: { signal?: AbortSignal; token?: string | null },
): Promise<string | null> {
    const token = options?.token ?? localStorage.getItem('token');
    if (!token) return null;

    const response = await axios.get(path, {
        headers: {
            Authorization: `Bearer ${token}`,
            'Cache-Control': 'no-cache',
            Pragma: 'no-cache',
        },
        responseType: 'blob',
        signal: options?.signal,
    });

    const blob = response.data as Blob;
    if (!blob || blob.size === 0) return null;

    const looksLikeImage =
        !blob.type ||
        blob.type.startsWith('image/') ||
        blob.type === 'application/octet-stream';
    if (!looksLikeImage) return null;

    return URL.createObjectURL(blob);
}

export function profilePictureRequestPath(userId: string, storedPath: string): string {
    const version = storedPath.includes('/')
        ? storedPath.split('/').pop() || String(Date.now())
        : storedPath;
    return `/api/v1/staff/${userId}/profile-picture?v=${encodeURIComponent(version)}`;
}
