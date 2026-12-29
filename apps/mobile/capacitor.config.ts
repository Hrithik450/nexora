import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.lms.mobile',
  appName: 'Nexora',
  webDir: 'dist',
  server: {
    androidScheme: 'http',
  },
  android: {
    backgroundColor: '#ffffff',
    captureInput: true,
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 0,
      launchAutoHide: true,
      backgroundColor: '#ffffff',
    },
    StatusBar: {
      style: 'LIGHT',
      backgroundColor: '#ffffff',
    },
  },
};

export default config;
