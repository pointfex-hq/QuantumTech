import React, { useEffect } from 'react';
import { BrowserRouter } from 'react-router-dom';
import { ScrollToTop } from './components/ScrollToTop';
import { ThemeProvider } from './context/ThemeContext';
import { LanguageProvider } from './context/LanguageContext';
import { ToastProvider } from './context/ToastContext';
import { CartProvider } from './context/CartContext';
import { AdminAuthProvider } from './context/AdminAuthContext';
import { AppRoutes } from './routes';
import { connectBackend, reportBackendError } from './services/backend';
import { STORAGE_KEYS } from './utilities/storage';

const STORAGE_UPDATE_EVENTS: Record<string, string> = {
  [STORAGE_KEYS.CART]: 'quantum_cart_updated',
  [STORAGE_KEYS.ORDERS]: 'quantum_orders_updated',
  [STORAGE_KEYS.PRODUCTS]: 'quantum_products_updated',
  [STORAGE_KEYS.SEED_CATALOG_ACTIVE]: 'quantum_products_updated',
  [STORAGE_KEYS.CATEGORIES]: 'quantum_categories_updated',
  [STORAGE_KEYS.BRANDS]: 'quantum_brands_updated',
  [STORAGE_KEYS.REVIEWS]: 'quantum_reviews_updated',
  [STORAGE_KEYS.SETTINGS]: 'quantum_settings_updated',
  [STORAGE_KEYS.ADMIN_SESSION]: 'quantum_auth_updated',
  [STORAGE_KEYS.CAMPAIGNS]: 'quantum_campaigns_updated',
  [STORAGE_KEYS.POPUPS]: 'quantum_popups_updated',
  [STORAGE_KEYS.DISCOUNTS]: 'quantum_discounts_updated',
  [STORAGE_KEYS.COUPONS]: 'quantum_coupons_updated',
  [STORAGE_KEYS.COUPON_USAGES]: 'quantum_coupons_updated',
  [STORAGE_KEYS.CAMPAIGN_ANALYTICS]: 'quantum_analytics_updated',
  [STORAGE_KEYS.CAMPAIGN_ANALYTICS_SUMMARY]: 'quantum_analytics_updated',
  qt_admin_token: 'quantum_auth_updated',
  qt_customer_session: 'quantum_customer_auth_updated',
  qt_customer_token: 'quantum_customer_auth_updated',
};

export const App: React.FC = () => {
  useEffect(() => {
    let timer: number | undefined;
    let stopped = false;
    let retryDelay = 5000;
    let lastSyncAt = 0;
    let hasAttemptedInitialSync = false;
    let syncInFlight: Promise<boolean> | null = null;

    const syncBackend = (): Promise<boolean> => {
      if (syncInFlight) return syncInFlight;
      const request = connectBackend()
        .catch((error) => {
          reportBackendError(error);
          return false;
        })
        .finally(() => {
          lastSyncAt = Date.now();
          if (syncInFlight === request) syncInFlight = null;
        });
      syncInFlight = request;
      return request;
    };

    const scheduleRetry = () => {
      if (stopped || timer !== undefined) return;
      timer = window.setTimeout(() => {
        timer = undefined;
        void connect();
      }, retryDelay);
      retryDelay = Math.min(retryDelay * 2, 30000);
    };

    const connect = async () => {
      const connected = await syncBackend();
      if (connected && hasAttemptedInitialSync) {
        window.dispatchEvent(new Event('quantum_backend_sync_updated'));
      }
      hasAttemptedInitialSync = true;
      if (!connected) {
        scheduleRetry();
      } else if (connected) {
        retryDelay = 5000;
      }
    };

    const refreshWhenActive = () => {
      if (
        stopped
        || syncInFlight
        || document.visibilityState === 'hidden'
        || Date.now() - lastSyncAt < 15000
      ) return;
      void syncBackend().then((connected) => {
        if (connected) {
          window.dispatchEvent(new Event('quantum_backend_sync_updated'));
          retryDelay = 5000;
        } else {
          scheduleRetry();
        }
      });
    };

    const syncStorageChange = (event: StorageEvent) => {
      if (!event.key) return;
      const updateEvent = STORAGE_UPDATE_EVENTS[event.key];
      if (updateEvent) window.dispatchEvent(new Event(updateEvent));
    };

    window.addEventListener('storage', syncStorageChange);
    window.addEventListener('focus', refreshWhenActive);
    document.addEventListener('visibilitychange', refreshWhenActive);
    void connect();
    return () => {
      stopped = true;
      if (timer !== undefined) window.clearTimeout(timer);
      window.removeEventListener('storage', syncStorageChange);
      window.removeEventListener('focus', refreshWhenActive);
      document.removeEventListener('visibilitychange', refreshWhenActive);
    };
  }, []);

  return (
    <BrowserRouter>
      <ScrollToTop />
      <ThemeProvider>
        <LanguageProvider>
          <ToastProvider>
            <CartProvider>
              <AdminAuthProvider>
                <AppRoutes />
              </AdminAuthProvider>
            </CartProvider>
          </ToastProvider>
        </LanguageProvider>
      </ThemeProvider>
    </BrowserRouter>
  );
};

export default App;
