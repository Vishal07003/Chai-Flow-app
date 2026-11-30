import apiClient from './api';
import { UserProfile } from '../types/auth';

export const profileService = {
  /**
   * Save the logged-in user's profile (PATCH /accounts/profile/).
   * The server stores name, email and address. Phone is the login and is never
   * changed here; business name / photo are kept on the phone only.
   * Errors are thrown so a failed save is never shown as saved.
   */
  async updateProfile(
    profile: Partial<UserProfile>,
  ): Promise<Partial<UserProfile>> {
    const body: Record<string, string> = {};
    if (profile.fullName !== undefined) {
      const [first = '', ...rest] = profile.fullName.trim().split(/\s+/);
      body.first_name = first;
      body.last_name = rest.join(' ');
    }
    if (profile.email) body.email = profile.email; // server rejects an empty email
    if (profile.address !== undefined) body.address = profile.address;
    if (Object.keys(body).length === 0) return profile;

    const user = await apiClient.patch<any>('/accounts/profile/', body);
    return {
      ...profile,
      fullName:
        `${user?.first_name || ''} ${user?.last_name || ''}`.trim() ||
        profile.fullName,
      email: user?.email ?? profile.email,
      address: user?.profile?.address ?? profile.address,
    };
  },
};

export default profileService;
