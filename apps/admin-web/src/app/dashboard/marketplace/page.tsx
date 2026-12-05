import { type Metadata } from 'next';
import MarketplaceClient from './marketplace-client';

export const metadata: Metadata = { title: 'Supplier Marketplace – FleetTrack' };

export default function MarketplacePage() {
  return <MarketplaceClient />;
}
