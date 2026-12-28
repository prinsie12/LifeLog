import type { Metadata } from 'next';
import { MemoryVaultView } from '@/features/memories/components/memory-vault-view';

export const metadata: Metadata = {
  title: 'Memory Vault',
};

export default function VaultPage() {
  return <MemoryVaultView />;
}
