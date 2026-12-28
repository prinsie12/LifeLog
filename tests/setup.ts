import '@testing-library/jest-dom/vitest';
import { vi } from 'vitest';

// Next.js enforces `server-only` at bundle time via the `react-server` export condition.
// Mock it in Vitest so server-side modules can be unit-tested directly.
vi.mock('server-only', () => ({}));
