import { type Metadata } from 'next';
import PartnerRoutesClient from './routes-client';

export const metadata: Metadata = { title: 'Available Routes – FleetTrack Partner' };

export default function PartnerRoutesPage() {
  return <PartnerRoutesClient />;
}
