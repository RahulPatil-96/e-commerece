import { render, screen, waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import OrdersManager from '@/components/admin/OrdersManager';

const { mockList, mockUpdate, mockUseAuth } = vi.hoisted(() => ({
  mockList: vi.fn(),
  mockUpdate: vi.fn(),
  mockUseAuth: vi.fn(),
}));

vi.mock('@/api/apiClient', () => ({
  apiClient: {
    entities: {
      Order: {
        list: mockList,
        update: mockUpdate,
      },
    },
  },
}));

vi.mock('@/lib/AuthContext', () => ({
  useAuth: mockUseAuth,
}));

vi.mock('@/components/ui/use-toast', () => ({
  useToast: () => ({ toast: vi.fn() }),
}));

describe('OrdersManager payment governance UI', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockList.mockResolvedValue([
      {
        id: 101,
        customer_name: 'Asha',
        email: 'asha@example.com',
        order_type: 'retail',
        status: 'processing',
        payment_status: 'paid',
        payment_method: 'cod',
        total: 1200,
        items: [],
      },
    ]);
  });

  it('shows Revert and Refund buttons for paid orders when user is super_admin', async () => {
    mockUseAuth.mockReturnValue({ user: { id: 1, role: 'super_admin' } });
    render(<OrdersManager />);

    await waitFor(() => {
      expect(screen.getByText('#101')).toBeInTheDocument();
    });

    expect(screen.getByRole('button', { name: /Revert/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Refund/i })).toBeInTheDocument();
  });

  it('hides Revert and Refund buttons from regular admin users', async () => {
    mockUseAuth.mockReturnValue({ user: { id: 2, role: 'admin' } });
    render(<OrdersManager />);

    await waitFor(() => {
      expect(screen.getByText('#101')).toBeInTheDocument();
    });

    expect(screen.queryByRole('button', { name: /Revert/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Refund/i })).not.toBeInTheDocument();
  });
});
