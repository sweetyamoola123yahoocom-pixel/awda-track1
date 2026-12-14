import { supabase } from './supabase';

export type SpotType = 'camp' | 'shore' | 'reported';
export type Habitat = 'camp' | 'shore';

export type Spot = {
  id: string;
  lat: number;
  lng: number;
  type: SpotType;
  habitat: Habitat;
  status: 'active' | 'cleaned' | 'rejected';
  is_bonus: boolean;
  name_en: string | null;
  name_ar: string | null;
  owner_id: string | null;
  created_by: string | null;
};

/**
 * Asks the server for this player's spots near (lat, lng).
 * The server tops up to 5–8 personal spots if needed and also returns
 * public spots (Al Dhafra bonus spots and verified reports from other players).
 */
export async function loadSpotsNear(lat: number, lng: number): Promise<Spot[]> {
  const { data, error } = await supabase.rpc('ensure_my_spots', { p_lat: lat, p_lng: lng });
  if (error) throw error;
  return (data ?? []) as Spot[];
}
