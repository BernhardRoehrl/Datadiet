import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'dev.barelyinvested.datadiet',
  appName: 'DataDiet',
  webDir: 'dist',
  android: {
    backgroundColor: '#0C0E13',
  },
  plugins: {
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#0C0E13',
    },
  },
};

export default config;
