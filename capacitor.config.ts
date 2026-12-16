import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.namazvezikir.android',
  appName: 'Namaz ve Zikir',
  webDir: 'dist',
  server: {
    androidScheme: 'https'
  }
};

export default config;
