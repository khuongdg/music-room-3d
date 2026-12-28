import type { VinylTrack } from '../types/room';
import { ROOM_MESH_NAMES } from '../constants/meshNames';

export const VINYL_TRACKS: VinylTrack[] = [
  {
    id: 'midnight-rain',
    slotMeshName: ROOM_MESH_NAMES.VINYL_SLOTS[0],
    title: 'Midnight Rain Café',
    artist: 'Lo-Fi Warmth Collective',
    albumColor: '#b55239',
    labelColor: '#f4a261',
    accentColor: '#e9c46a',
    bpm: 74,
    synthChords: [
      [220.0, 261.63, 329.63, 392.0], // Am7
      [174.61, 220.0, 261.63, 329.63], // Fmaj7
      [196.0, 246.94, 293.66, 349.23], // G7
      [164.81, 196.0, 246.94, 293.66], // Em7
    ],
  },
  {
    id: 'amber-sunset',
    slotMeshName: ROOM_MESH_NAMES.VINYL_SLOTS[1],
    title: 'Amber Sunset Boulevard',
    artist: 'Kyoto Analog Trio',
    albumColor: '#3d5a80',
    labelColor: '#ee6c4d',
    accentColor: '#98c1d9',
    bpm: 82,
    synthChords: [
      [261.63, 329.63, 392.0, 493.88], // Cmaj7
      [220.0, 261.63, 329.63, 392.0], // Am7
      [293.66, 349.23, 440.0, 523.25], // Dm7
      [196.0, 246.94, 293.66, 392.0], // G6
    ],
  },
  {
    id: 'velvet-jazz',
    slotMeshName: ROOM_MESH_NAMES.VINYL_SLOTS[2],
    title: 'Velvet Room Serenade',
    artist: 'Miles & Ember',
    albumColor: '#588157',
    labelColor: '#dda15e',
    accentColor: '#a3b18a',
    bpm: 68,
    synthChords: [
      [196.0, 246.94, 293.66, 369.99], // Gmaj7
      [164.81, 196.0, 246.94, 293.66], // Em7
      [220.0, 261.63, 329.63, 392.0], // Am7
      [146.83, 185.0, 220.0, 261.63], // D7
    ],
  },
  {
    id: 'starlight-tape',
    slotMeshName: ROOM_MESH_NAMES.VINYL_SLOTS[3],
    title: 'Starlight Cassette',
    artist: 'Nostalgia Press',
    albumColor: '#6d597a',
    labelColor: '#e56b6f',
    accentColor: '#eaac8b',
    bpm: 78,
    synthChords: [
      [174.61, 220.0, 261.63, 329.63], // Fmaj7
      [196.0, 246.94, 293.66, 349.23], // G7
      [164.81, 196.0, 246.94, 329.63], // Em7
      [220.0, 261.63, 329.63, 392.0], // Am7
    ],
  },
];

export const getTrackById = (
  id: string | null,
  customTracks?: Record<string, VinylTrack>
): VinylTrack | undefined => {
  if (!id) return undefined;
  if (customTracks && customTracks[id]) return customTracks[id];
  return VINYL_TRACKS.find((t) => t.id === id);
};
