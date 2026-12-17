// Adds the Google Maps key for Android on top of app.json.
// The key comes from the EAS environment variable GOOGLE_MAPS_API_KEY
// (set with `eas env:create`), so it is never stored in this repo.
module.exports = ({ config }) => ({
  ...config,
  plugins: [
    ...(config.plugins ?? []).filter(
      (p) => (Array.isArray(p) ? p[0] : p) !== 'react-native-maps'
    ),
    [
      'react-native-maps',
      { androidGoogleMapsApiKey: process.env.GOOGLE_MAPS_API_KEY },
    ],
  ],
});
