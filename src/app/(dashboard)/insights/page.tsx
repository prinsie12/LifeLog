import type { Metadata } from 'next';
import { LifeInsightsView } from '@/features/insights/components/life-insights-view';

export const metadata: Metadata = {
  title: 'Life Insights',
};

export default function InsightsPage() {
  return <LifeInsightsView />;
}
