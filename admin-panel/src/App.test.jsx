import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockGetSession = vi.fn();
const mockOnAuthStateChange = vi.fn();
const mockSignInWithOAuth = vi.fn();
const mockSignOut = vi.fn();

const mockFetchAdminOrders = vi.fn();
const mockUpdateAdminOrderStatus = vi.fn();

vi.mock('./lib/supabase', () => ({
  isSupabaseConfigured: true,
  supabase: {
    auth: {
      getSession: (...args) => mockGetSession(...args),
      onAuthStateChange: (...args) => mockOnAuthStateChange(...args),
      signInWithOAuth: (...args) => mockSignInWithOAuth(...args),
      signOut: (...args) => mockSignOut(...args),
    },
  },
}));

vi.mock('./lib/api', () => ({
  fetchAdminOrders: (...args) => mockFetchAdminOrders(...args),
  updateAdminOrderStatus: (...args) => mockUpdateAdminOrderStatus(...args),
}));

import App from './App';

const SAMPLE_ORDER = {
  id: '11111111-1111-4111-8111-111111111111',
  orderNumber: 'MFC-20261229-ABC123',
  customer: {
    name: 'Ananya Singh',
    phone: '+919876543210',
    email: 'ananya@example.com',
    address: 'House 7, Delta 1, Greater Noida 201310',
  },
  items: [
    {
      itemId: 'ctl_1',
      name: 'Chocolate Truffle Cake',
      qty: 1,
      lineTotal: 599,
      variantSummary: 'Size: 500g · Flavours: Truffle',
      addons: [{ id: 'a1', name: 'Birthday Topper', price: 99 }],
      note: 'Happy Birthday!',
    },
  ],
  subtotal: 698,
  deliveryFee: 0,
  total: 698,
  paymentMethod: 'online',
  paymentStatus: 'paid',
  orderStatus: 'placed',
  allowedTransitions: ['confirmed', 'cancelled'],
  razorpayOrderId: 'order_test_1',
  razorpayPaymentId: 'pay_test_1',
  createdAt: '2026-12-29T10:00:00.000Z',
  updatedAt: '2026-12-29T10:05:00.000Z',
};

describe('Admin panel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockOnAuthStateChange.mockReturnValue({
      data: { subscription: { unsubscribe: vi.fn() } },
    });
  });

  it('shows staff Google sign-in screen when unauthenticated', async () => {
    mockGetSession.mockResolvedValue({ data: { session: null }, error: null });
    render(<App />);

    expect(await screen.findByRole('heading', { name: /staff sign in/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /sign in with google/i })).toBeEnabled();
  });

  it('shows unauthorized state when backend rejects staff email with 403', async () => {
    mockGetSession.mockResolvedValue({
      data: {
        session: {
          access_token: 'tok-user',
          user: { email: 'notadmin@gmail.com' },
        },
      },
      error: null,
    });
    const err = new Error('Your account is not authorized to access the admin dashboard.');
    err.status = 403;
    mockFetchAdminOrders.mockRejectedValue(err);

    render(<App />);

    const alert = await screen.findByRole('alert');
    expect(within(alert).getByRole('heading', { name: /unauthorized account/i })).toBeInTheDocument();
    expect(within(alert).getByText(/notadmin@gmail\.com/i)).toBeInTheDocument();
  });

  it('renders orders with variants/add-ons and updates fulfillment status', async () => {
    mockGetSession.mockResolvedValue({
      data: {
        session: {
          access_token: 'tok-admin',
          user: { email: 'owner@mysticfalls.in' },
        },
      },
      error: null,
    });
    mockFetchAdminOrders.mockResolvedValue({ orders: [SAMPLE_ORDER] });
    mockUpdateAdminOrderStatus.mockResolvedValue({
      order: {
        ...SAMPLE_ORDER,
        orderStatus: 'confirmed',
        allowedTransitions: ['preparing', 'cancelled'],
      },
    });

    render(<App />);

    expect(await screen.findByText('MFC-20261229-ABC123')).toBeInTheDocument();
    expect(screen.getByText(/Chocolate Truffle Cake/)).toBeInTheDocument();
    expect(screen.getByText(/Birthday Topper/)).toBeInTheDocument();
    expect(screen.getByText('order_test_1', { exact: false })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /confirm order/i }));

    await waitFor(() => {
      expect(mockUpdateAdminOrderStatus).toHaveBeenCalledWith(
        'tok-admin',
        SAMPLE_ORDER.id,
        'confirmed'
      );
    });
    expect(await screen.findByRole('button', { name: /start preparing/i })).toBeInTheDocument();
  });

  it('shows empty state when no orders match', async () => {
    mockGetSession.mockResolvedValue({
      data: {
        session: {
          access_token: 'tok-admin',
          user: { email: 'owner@mysticfalls.in' },
        },
      },
      error: null,
    });
    mockFetchAdminOrders.mockResolvedValue({ orders: [] });

    render(<App />);
    expect(await screen.findByRole('heading', { name: /no orders found/i })).toBeInTheDocument();
  });
});
