import { gttmsApi } from '../services/apiClient';

export async function testSupabaseConnection() {
  console.log('========== GTTMS COMPLETE DATABASE TEST ==========');

  const result = await gttmsApi.getRouteData(1);

  if (!result.connected) {
    console.log('DATABASE ERROR:', result.error);
    console.log('==================================================');
    return false;
  }

  const { route, pickupSpots, schedules, assignedTruck } = result.data;

  console.log('ROUTE:', route);
  console.log('PICKUP SPOTS:', pickupSpots);
  console.log('SCHEDULES:', schedules);
  console.log('ASSIGNED TRUCK:', assignedTruck);

  console.log('========== DATABASE SUMMARY ==========');
  console.log('Route:', route?.route_name);
  console.log('Pickup spots:', pickupSpots.length);
  console.log('Schedules:', schedules.length);
  console.log('Assigned truck:', assignedTruck?.truck?.plate_number ?? 'None');
  console.log('======================================');

  return true;
}
