import type { Metadata } from 'next';
import { LifePulseView } from '@/features/reminders/components/life-pulse-view';

export const metadata: Metadata = {
  title: 'Life Pulse',
};

export default function PulsePage() {
  return <LifePulseView />;
}
