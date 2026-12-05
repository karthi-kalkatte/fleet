import { type Metadata } from 'next';
import PartnerBidsClient from './bids-client';

export const metadata: Metadata = { title: 'My Bids – FleetTrack Partner' };

export default function PartnerBidsPage() {
  return <PartnerBidsClient />;
}
