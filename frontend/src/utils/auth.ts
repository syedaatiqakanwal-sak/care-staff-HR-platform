import { jwtDecode } from 'jwt-decode';

interface DecodedToken {
    exp: number;
    sub: string;
    email: string;
    role: string;
}

export const isAuthenticated = (): boolean => {
    const token = localStorage.getItem('token');

    // Check existence
    if (!token) return false;

    try {
        // Decode token
        const decoded = jwtDecode<DecodedToken>(token);
        const currentTime = Date.now() / 1000;

        // Check expiry
        if (decoded.exp < currentTime) {
            logout(); // Auto-logout if expired
            return false;
        }

        return true;
    } catch (error) {
        // If decoding fails, token is invalid
        logout();
        return false;
    }
};

/** Email from the login response. Not written to storage; a reload clears it. */
let sessionEmail = '';

export const logout = () => {
    sessionEmail = '';
    localStorage.removeItem('token');
    localStorage.removeItem('role');
    localStorage.removeItem('readOnly');
    localStorage.removeItem('userName');
    localStorage.removeItem('userId');
    sessionStorage.removeItem('dbs_notification_shown');
};

export function getSessionEmail(): string {
    if (sessionEmail) return sessionEmail;
    const token = localStorage.getItem('token');
    if (!token) return '';
    try {
        const decoded = jwtDecode<DecodedToken>(token);
        return typeof decoded.email === 'string' ? decoded.email : '';
    } catch {
        return '';
    }
}

export const getToken = () => localStorage.getItem('token');

export const setSessionFromLogin = (data: {
    access_token: string;
    user: { id: string; role: string; name?: string; readOnly?: boolean; email?: string };
}) => {
    localStorage.setItem('token', data.access_token);
    localStorage.setItem('role', data.user.role);
    localStorage.setItem('readOnly', String(Boolean(data.user.readOnly)));
    if (data.user.name) localStorage.setItem('userName', data.user.name);
    localStorage.setItem('userId', data.user.id);
    sessionEmail = typeof data.user.email === 'string' ? data.user.email : '';
};
