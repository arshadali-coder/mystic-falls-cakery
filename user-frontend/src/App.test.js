import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from './App';
import CartDrawer from './components/CartDrawer';
import AccountModal from './components/AccountModal';
import storeData from './data/storeData.json';
import * as api from './lib/api';
import * as razorpayLoader from './lib/razorpay';

jest.mock('./lib/api');
jest.mock('./lib/razorpay');

beforeEach(() => {
  jest.clearAllMocks();
  localStorage.clear();
  sessionStorage.clear();
  window.history.replaceState({}, '', '/');
  window.scrollTo = jest.fn();
  window.HTMLElement.prototype.scrollIntoView = jest.fn();
  window.matchMedia =
    window.matchMedia ||
    (() => ({
      matches: false,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }));
});

test('shows live search results and suggestions immediately while typing', () => {
  render(<App />);

  expect(screen.getByRole('searchbox', { name: 'Search menu' })).toBeInTheDocument();

  fireEvent.change(screen.getAllByRole('searchbox', { name: 'Search menu' })[0], {
    target: { value: 'brownie' },
  });

  // Current behavior: live search opens Search results immediately and shows suggestions
  expect(screen.getByRole('region', { name: 'Search suggestions' })).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Search results' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /search for “brownie”/i })).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: /search for “brownie”/i }));

  const resultsRegion = screen.getByRole('region', { name: 'Search results' });
  expect(within(resultsRegion).getAllByRole('button', { name: /brownie/i }).length).toBeGreaterThan(0);
  expect(screen.getByText(/^\d+ results?$/)).toBeInTheDocument();
});

test('opens the full login page with Google sign-in and a guest option', () => {
  render(<App />);

  fireEvent.click(screen.getAllByRole('button', { name: /^Account/i })[0]);
  expect(window.location.pathname).toBe('/login');
  expect(screen.getByRole('heading', { name: /welcome to the sweet side/i })).toBeInTheDocument();
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: /continue with google/i })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /continue as guest/i })).toBeInTheDocument();
  expect(screen.queryByText(/coming soon/i)).not.toBeInTheDocument();
});

test('AccountModal shows signed-in customer name, email, order history, and sign-out action', async () => {
  const onSignOut = jest.fn().mockResolvedValue({ error: null });
  api.fetchMyOrders.mockResolvedValue({
    orders: [
      {
        id: 'ord-1',
        orderNumber: 'MFC-20261229-XYZ123',
        orderStatus: 'placed',
        paymentStatus: 'cod_pending',
        total: 388,
        createdAt: '2026-12-29T10:00:00.000Z',
        items: [{ name: 'Plum Cake', qty: 1 }],
      },
    ],
  });

  render(
    <AccountModal
      user={{
        email: 'aarav@gmail.com',
        user_metadata: { full_name: 'Aarav Sharma' },
      }}
      accessToken="tok-123"
      isConfigured={true}
      authLoading={false}
      authError=""
      onSignIn={jest.fn()}
      onSignOut={onSignOut}
      onClose={jest.fn()}
    />
  );

  expect(screen.getByText('Aarav Sharma')).toBeInTheDocument();
  expect(screen.getByText('aarav@gmail.com')).toBeInTheDocument();
  expect(await screen.findByText('MFC-20261229-XYZ123')).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: /sign out/i }));
  await waitFor(() => {
    expect(onSignOut).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: /sign out/i })).toBeEnabled();
  });
});

test('CartDrawer keeps cart intact and shows error when backend order creation fails', async () => {
  const onClearCart = jest.fn();
  api.createOrder.mockRejectedValue(
    new Error('Unable to reach the ordering server right now. Your cart is safe.')
  );

  const sampleCart = [
    {
      key: 'item-1',
      itemId: storeData.items[0].id,
      name: storeData.items[0].name,
      image: storeData.items[0].image,
      unitPrice: 349,
      qty: 1,
      selectedVariants: {},
      addons: [],
      note: '',
    },
  ];

  render(
    <CartDrawer
      outlet={storeData.outlet}
      cart={sampleCart}
      onClose={jest.fn()}
      onUpdateQty={jest.fn()}
      onRemove={jest.fn()}
      onClearCart={onClearCart}
    />
  );

  fireEvent.click(screen.getByRole('button', { name: /proceed to checkout/i }));
  fireEvent.change(screen.getByLabelText(/full name/i), { target: { value: 'Aarav Sharma' } });
  fireEvent.change(screen.getByLabelText(/mobile number/i), { target: { value: '+91 9876543210' } });
  fireEvent.change(screen.getByLabelText(/delivery address/i), {
    target: { value: 'House 12, Delta 1, Greater Noida' },
  });
  fireEvent.click(screen.getByRole('button', { name: /cash on delivery/i }));
  fireEvent.click(screen.getByRole('button', { name: /place cod order/i }));

  expect(await screen.findByRole('alert')).toHaveTextContent(/unable to reach the ordering server/i);
  expect(onClearCart).not.toHaveBeenCalled();
});

test('CartDrawer confirms COD order with server order number and clears cart only on success', async () => {
  const onClearCart = jest.fn();
  api.createOrder.mockResolvedValue({
    order: {
      id: 'uuid-1',
      orderNumber: 'MFC-20261229-REAL01',
      total: 388,
      paymentMethod: 'cod',
      customer: {
        name: 'Aarav Sharma',
        phone: '+919876543210',
        address: 'House 12, Delta 1, Greater Noida',
      },
    },
  });

  const sampleCart = [
    {
      key: 'item-1',
      itemId: storeData.items[0].id,
      name: storeData.items[0].name,
      image: storeData.items[0].image,
      unitPrice: 349,
      qty: 1,
      selectedVariants: {},
      addons: [],
      note: '',
    },
  ];

  render(
    <CartDrawer
      outlet={storeData.outlet}
      cart={sampleCart}
      onClose={jest.fn()}
      onUpdateQty={jest.fn()}
      onRemove={jest.fn()}
      onClearCart={onClearCart}
    />
  );

  fireEvent.click(screen.getByRole('button', { name: /proceed to checkout/i }));
  fireEvent.change(screen.getByLabelText(/full name/i), { target: { value: 'Aarav Sharma' } });
  fireEvent.change(screen.getByLabelText(/mobile number/i), { target: { value: '+91 9876543210' } });
  fireEvent.change(screen.getByLabelText(/delivery address/i), {
    target: { value: 'House 12, Delta 1, Greater Noida' },
  });
  fireEvent.click(screen.getByRole('button', { name: /cash on delivery/i }));
  fireEvent.click(screen.getByRole('button', { name: /place cod order/i }));

  expect(await screen.findByText('MFC-20261229-REAL01')).toBeInTheDocument();
  expect(onClearCart).toHaveBeenCalledTimes(1);
});

test('CartDrawer keeps cart intact when Razorpay payment verification fails', async () => {
  const onClearCart = jest.fn();
  api.createOrder.mockResolvedValue({
    order: {
      id: 'uuid-rzp',
      orderNumber: 'MFC-20261229-RZP001',
      total: 388,
      customer: { name: 'Riya', phone: '9876543210' },
    },
    razorpay: {
      keyId: 'rzp_test_123',
      orderId: 'order_rzp_123',
      amount: 38800,
      currency: 'INR',
    },
  });
  api.verifyPayment.mockRejectedValue(new Error('Payment signature verification failed.'));
  razorpayLoader.loadRazorpayScript.mockResolvedValue(true);

  window.Razorpay = function MockRazorpay(opts) {
    this.on = () => {};
    this.open = () => {
      opts.handler({
        razorpay_order_id: 'order_rzp_123',
        razorpay_payment_id: 'pay_rzp_123',
        razorpay_signature: 'bad_sig',
      });
    };
  };

  const sampleCart = [
    {
      key: 'item-1',
      itemId: storeData.items[0].id,
      name: storeData.items[0].name,
      image: storeData.items[0].image,
      unitPrice: 349,
      qty: 1,
      selectedVariants: {},
      addons: [],
      note: '',
    },
  ];

  render(
    <CartDrawer
      outlet={storeData.outlet}
      cart={sampleCart}
      onClose={jest.fn()}
      onUpdateQty={jest.fn()}
      onRemove={jest.fn()}
      onClearCart={onClearCart}
    />
  );

  fireEvent.click(screen.getByRole('button', { name: /proceed to checkout/i }));
  fireEvent.change(screen.getByLabelText(/full name/i), { target: { value: 'Riya' } });
  fireEvent.change(screen.getByLabelText(/mobile number/i), { target: { value: '9876543210' } });
  fireEvent.change(screen.getByLabelText(/delivery address/i), {
    target: { value: 'Flat 202, Beta 2, Greater Noida' },
  });
  fireEvent.click(screen.getByRole('button', { name: /pay ₹388 with razorpay/i }));

  await waitFor(() => {
    expect(screen.getByRole('alert')).toHaveTextContent(/signature verification failed/i);
  });
  expect(onClearCart).not.toHaveBeenCalled();
});
