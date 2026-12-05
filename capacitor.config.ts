import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  server: {
    url: 'https://sero-chat-b983e.web.app',
    cleartext: true
  },
  appId: 'com.sero.messenger',
  appName: 'sero',
  webDir: 'www'
};

export default config;
