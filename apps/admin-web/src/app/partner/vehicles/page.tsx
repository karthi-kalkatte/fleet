import { type Metadata } from 'next';
import PartnerVehiclesClient from './vehicles-client';

export const metadata: Metadata = { title: 'Available Vehicles – FleetTrack Partner' };

export default function PartnerVehiclesPage() {
  return <PartnerVehiclesClient />;
}
