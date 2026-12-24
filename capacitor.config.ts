import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.prokopych.islandfactory3d',
  appName: 'Island Factory 3D',
  webDir: 'dist',
  android: {
    backgroundColor: '#2570a8',
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: true,
  },
};

export default config;
