import { supabase } from '../lib/supabase';

export async function getSchedules() {
  const { data, error } = await supabase
    .from('schedule')
    .select(`
      schedule_id,
      day_of_week,
      start_time,
      end_time,
      collection_date,
      waste_type,
      status,
      route_id,
      truck_id
    `)
    .order('collection_date', { ascending: true });

  if (error) {
    console.log('SCHEDULE FETCH ERROR:', error.message);
    return { success: false, data: [] };
  }

  console.log('SCHEDULES FETCHED:', data.length);
  return { success: true, data };
}
