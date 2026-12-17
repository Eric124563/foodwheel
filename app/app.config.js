// 在 app.json 之上加 Android 地圖金鑰；金鑰放在 EAS 環境變數，不寫進 git
module.exports = ({ config }) => ({
  ...config,
  plugins: [
    ...config.plugins,
    ['react-native-maps', { androidGoogleMapsApiKey: process.env.GOOGLE_MAPS_ANDROID_API_KEY }],
  ],
});
