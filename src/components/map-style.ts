import type { MapStyleElement } from 'react-native-maps';

// Warm desert look for Google Maps (Android). Apple Maps on iPhone can't be restyled in Expo Go.
export const desertMapStyle: MapStyleElement[] = [
  { elementType: 'geometry', stylers: [{ color: '#efdcb4' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#5b4a2e' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#f6e7c6' }] },
  { featureType: 'administrative', elementType: 'geometry.stroke', stylers: [{ color: '#c9a56b' }] },
  { featureType: 'landscape.natural', elementType: 'geometry', stylers: [{ color: '#ead19f' }] },
  { featureType: 'landscape.man_made', elementType: 'geometry', stylers: [{ color: '#e6d2ad' }] },
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
  { featureType: 'poi.park', stylers: [{ visibility: 'on' }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: '#cfd8a4' }] },
  { featureType: 'poi.park', elementType: 'labels', stylers: [{ visibility: 'off' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#fbf1dc' }] },
  { featureType: 'road', elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#f5c38f' }] },
  { featureType: 'road.highway', elementType: 'geometry.stroke', stylers: [{ color: '#e09a5c' }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#7cc6c2' }] },
  { featureType: 'water', elementType: 'labels.text.fill', stylers: [{ color: '#0f5257' }] },
];
