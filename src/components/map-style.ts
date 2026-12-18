import type { MapStyleElement } from 'react-native-maps';

// Stylised desert "game map" look for Google Maps (Android only).
// Apple Maps on iPhone can't be restyled in Expo Go, so iOS keeps its muted standard map.
//
// To tweak the look, change the colours in MAP_PALETTE below — every rule reads from it.
// Keep the water a little lighter/bluer than the personal-zone teal (#0F5257) so zone
// circles along the coast still stand out.

export const MAP_PALETTE = {
  ground: '#E9CF9E', // sand: default land
  desert: '#EDD6A8', // open natural land, slightly lighter for gentle variation
  building: '#DDC089', // built-up areas and building footprints, subtle
  buildingEdge: '#CDAE76',
  park: '#BFC490', // soft muted green
  water: '#2F7480', // deep teal sea and lakes
  road: '#F8ECD2', // local streets
  roadArterial: '#FAF0DA',
  highway: '#F6DFB2', // major roads, warm light
  highwayEdge: '#DDBB80',
  roadLabel: '#7A6240', // only major road names are shown
  roadLabelHalo: '#F6E7C6',
};

// Set to false to hide even the major road names.
const SHOW_MAJOR_ROAD_NAMES = true;

const p = MAP_PALETTE;

export const desertMapStyle: MapStyleElement[] = [
  // Base: everything sand, no labels or icons at all.
  { elementType: 'geometry', stylers: [{ color: p.ground }] },
  { elementType: 'labels', stylers: [{ visibility: 'off' }] },
  { elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },

  // Hide businesses, POIs, transit and admin borders.
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
  { featureType: 'administrative', stylers: [{ visibility: 'off' }] },

  // Land.
  { featureType: 'landscape.natural', elementType: 'geometry', stylers: [{ color: p.desert }] },
  // landscape.man_made covers built-up areas and building footprints (incl. 3D buildings).
  { featureType: 'landscape.man_made', elementType: 'geometry.fill', stylers: [{ color: p.building }] },
  { featureType: 'landscape.man_made', elementType: 'geometry.stroke', stylers: [{ color: p.buildingEdge }] },

  // Parks come back as plain green shapes (no names, no icons).
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ visibility: 'on' }, { color: p.park }] },

  // Water.
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: p.water }] },

  // Roads.
  { featureType: 'road', elementType: 'geometry.fill', stylers: [{ color: p.road }] },
  { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ visibility: 'off' }] },
  { featureType: 'road.arterial', elementType: 'geometry.fill', stylers: [{ color: p.roadArterial }] },
  { featureType: 'road.highway', elementType: 'geometry.fill', stylers: [{ color: p.highway }] },
  { featureType: 'road.highway', elementType: 'geometry.stroke', stylers: [{ visibility: 'on' }, { color: p.highwayEdge }] },

  // Optionally bring back major road names only.
  ...(SHOW_MAJOR_ROAD_NAMES
    ? [
        { featureType: 'road.highway', elementType: 'labels.text', stylers: [{ visibility: 'on' }] },
        { featureType: 'road.highway', elementType: 'labels.text.fill', stylers: [{ color: p.roadLabel }] },
        { featureType: 'road.highway', elementType: 'labels.text.stroke', stylers: [{ color: p.roadLabelHalo }, { weight: 3 }] },
        { featureType: 'road.highway', elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
      ]
    : []),
];
