import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import { vi } from 'vitest';
import Cart from '@/pages/Cart';

const { mockUseCart, mockUseAuth } = vi.hoisted(() => ({
  mockUseCart: vi.fn(),
  mockUseAuth: vi.fn(),
}));

vi.mock('@/lib/cartContext', () => ({
  useCart: mockUseCart,
}));

vi.mock('@/lib/AuthContext', () => ({
  useAuth: mockUseAuth,
}));

vi.mock('@/components/ui/use-toast', () => ({
  useToast: () => ({ toast: vi.fn() }),
}));

vi.mock('@/api/apiClient', () => ({
  apiClient: {
    entities: {
      User: {
        addresses: {
          list: vi.fn(async () => []),
          create: vi.fn(),
        },
      },
      Coupon: {
        validate: vi.fn(),
      },
      Order: {
        create: vi.fn(),
      },
    },
  },
}));

describe('Cart & Checkout UX', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseAuth.mockReturnValue({ user: null });
  });

  it('renders COD limitation, exact stock availability, estimated delivery, and blocks over-stock checkout', async () => {
    mockUseCart.mockReturnValue({
      items: [
        {
          id: 1,
          lineId: 1,
          name: 'Italian Leather Journal',
          category: 'Notebooks',
          price: 1200,
          qty: 5,
          stock: 3,
          bulk_min_qty: 1,
          image_url: '',
        },
      ],
      removeItem: vi.fn(),
      updateQty: vi.fn(),
      subtotal: 6000,
      mode: 'retail',
      clearCart: vi.fn(),
      itemPrice: (item) => item.price,
    });

    render(
      <HelmetProvider>
        <MemoryRouter initialEntries={['/cart']}>
          <Cart />
        </MemoryRouter>
      </HelmetProvider>
    );

    await waitFor(() => {
      expect(screen.getByText('Italian Leather Journal')).toBeInTheDocument();
    });

    expect(screen.getByText(/3 in stock/i)).toBeInTheDocument();
    expect(screen.getByText(/Only 3 units currently available in stock/i)).toBeInTheDocument();
    expect(screen.getByText(/Cash on Delivery \(Only Available Method\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Estimated Delivery/i)).toBeInTheDocument();

    const submitButton = screen.getByRole('button', { name: /Complete Order/i });
    expect(submitButton).toBeDisabled();
  });
});
