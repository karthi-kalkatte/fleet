import { type Metadata } from 'next';
import BidsClient from './bids-client';

export const metadata: Metadata = { title: 'Partner Bids – FleetTrack' };

export default function BidsPage() {
  return <BidsClient />;
}
