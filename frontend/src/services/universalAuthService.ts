import { AdminSession, DeliveryArea } from '../types';
import { api } from './backend';
import { authService } from './authService';
import { CustomerSession, customerAuthService } from './customerAuthService';

interface UniversalLoginResponse {
  token: string;
  accountType: 'ADMIN' | 'CUSTOMER';
  id?: string | null;
  email: string;
  name: string;
  phone?: string | null;
  deliveryArea?: DeliveryArea | null;
  address?: string | null;
  role: string;
}

export type UniversalLoginResult =
  | { accountType: 'ADMIN'; session: AdminSession }
  | { accountType: 'CUSTOMER'; session: CustomerSession };

export const universalAuthService = {
  async login(email: string, password: string): Promise<UniversalLoginResult> {
    const response = await api<UniversalLoginResponse>('/api/auth/universal-login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });

    if (response.accountType === 'ADMIN') {
      customerAuthService.logout();
      const session = authService.acceptLogin(response);
      return { accountType: 'ADMIN', session };
    }

    if (response.accountType === 'CUSTOMER') {
      if (!response.id || !response.phone || !response.deliveryArea || response.address == null) {
        throw new Error('The server returned an incomplete customer session.');
      }
      authService.logout();
      const session = customerAuthService.acceptLogin({
        token: response.token,
        id: response.id,
        email: response.email,
        name: response.name,
        phone: response.phone,
        deliveryArea: response.deliveryArea,
        address: response.address,
        role: 'Customer',
      });
      return { accountType: 'CUSTOMER', session };
    }

    throw new Error('The server returned an unsupported account type.');
  },
};
