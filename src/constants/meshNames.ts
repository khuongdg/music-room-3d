/**
 * Standard Blender mesh names expected inside /public/models/room.glb.
 * See docs/BLENDER_EXPORT_GUIDE.md for pivot/origin setup instructions.
 */
export const ROOM_MESH_NAMES = {
  FLOOR_WALKABLE: 'Floor_Walkable',
  TURNTABLE_BODY: 'Turntable_Body',
  TURNTABLE_LID: 'Turntable_Lid',
  TURNTABLE_PLATTER: 'Turntable_Platter',
  TURNTABLE_TONEARM: 'Turntable_Tonearm',
  TV_SCREEN: 'TV_Screen',
  SPEAKER_L: 'Speaker_L',
  SPEAKER_R: 'Speaker_R',
  SOFA_SEAT: 'Sofa_Seat',
  LAMP_SWITCH: 'Lamp_Switch',
  LAMP_SHADE: 'Lamp_Shade',
  STRING_LIGHTS: 'String_Lights',
  CLOCK_FACE: 'Clock_Face',
  CLOCK_HAND_HOUR: 'Clock_Hand_Hour',
  CLOCK_HAND_MINUTE: 'Clock_Hand_Minute',
  VINYL_SLOTS: [
    'Vinyl_Slot_01',
    'Vinyl_Slot_02',
    'Vinyl_Slot_03',
    'Vinyl_Slot_04',
  ] as const,
} as const;

export const ROOM_MODEL_URL = '/models/room.glb';
