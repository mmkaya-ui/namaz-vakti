import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.namazvezikir.android',
  appName: 'Namaz ve Zikir',
  webDir: 'dist',
  // Harita sunucusu (OpenStreetMap) uygulamaların kendini tanıtmasını ister.
  appendUserAgent: 'NamazVeZikir (https://namazvezikir.app)',
  server: {
    androidScheme: 'https'
  }
};

export default config;
