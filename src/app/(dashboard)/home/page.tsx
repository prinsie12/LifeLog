import type { Metadata } from 'next';
import { HomeOverview } from '@/features/dashboard/components/home-overview';

export const metadata: Metadata = {
  title: 'Home',
};

export default function DashboardHomePage() {
  return <HomeOverview />;
}
