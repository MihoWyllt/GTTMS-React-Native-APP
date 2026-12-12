import { supabase } from './supabase';

export async function testSupabaseConnection() {
  try {
    const { data, error } = await supabase
      .from('account')
      .select('account_id')
      .limit(1);

    if (error) {
      console.log('SUPABASE ERROR:', error.message);
      return false;
    }

    console.log('SUPABASE CONNECTED!');
    console.log('Database query successful.');
    return true;
  } catch (error) {
    console.log('SUPABASE CONNECTION ERROR:', error.message);
    return false;
  }
}
