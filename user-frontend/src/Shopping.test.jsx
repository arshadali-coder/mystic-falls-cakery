import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from './App';
import ProductPage from './components/ProductPage';
import CartDrawer from './components/CartDrawer';
import storeData from './data/storeData.json';
import * as api from './lib/api';
import { loadRazorpayScript } from './lib/razorpay';

jest.mock('./lib/api');
jest.mock('./lib/razorpay');

beforeEach(() => {
  jest.resetAllMocks();
  localStorage.clear();
  sessionStorage.clear();
  window.history.replaceState({}, '', '/');
  window.scrollTo = jest.fn();
  window.HTMLElement.prototype.scrollIntoView = jest.fn();
  window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
});

const fillDelivery = () => {
  fireEvent.change(screen.getByLabelText(/full name/i), { target: { value: 'Test Customer' } });
  fireEvent.change(screen.getByLabelText(/mobile number/i), { target: { value: '9999999999' } });
  fireEvent.change(screen.getByLabelText(/delivery address/i), { target: { value: 'Test house, Delta 1, Greater Noida' } });
};

test('even a standard product opens its own page before adding to the cart', () => {
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: `Choose ${storeData.items[1].name}` }));
  expect(window.location.pathname).toBe(`/products/${storeData.items[1].id}`);
  expect(screen.getByRole('button', { name: 'Add to Cart' })).toBeInTheDocument();
  expect(JSON.parse(localStorage.getItem('mfc_cart_v1'))).toEqual([]);
});

test('size and nested flavour selections produce the selected price and order options', () => {
  const onAddToCart = jest.fn();
  render(<ProductPage item={{ id: 'cake', name: 'Celebration Cake', basePrice: 200, groups: [{ id: 'size', name: 'Size', options: [{ id: 'half', name: 'Half kg', groups: [{ id: 'flavour', name: 'Flavour', options: [{ id: 'chocolate', name: 'Chocolate', price: 200 }, { id: 'vanilla', name: 'Vanilla', price: 250 }] }] }] }] }} modifierGroups={{}} outlet={storeData.outlet} onAddToCart={onAddToCart} />);
  fireEvent.click(screen.getByRole('radio', { name: /vanilla/i }));
  fireEvent.click(screen.getByRole('button', { name: 'Increase quantity' }));
  fireEvent.click(screen.getByRole('button', { name: 'Add to Cart' }));
  expect(onAddToCart).toHaveBeenCalledWith(expect.objectContaining({ unitPrice: 250, qty: 2, selectedVariants: { size: 'half', flavour: 'vanilla' } }));
});

test('product cards open a URL with variant choices, cart addition and navigable checkout', () => {
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: 'View Plum Cake' }));
  expect(window.location.pathname).toBe(`/products/${storeData.items[0].id}`);
  expect(screen.getByRole('heading', { level: 1, name: 'Plum Cake' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('radio', { name: /400 g/i }));
  fireEvent.change(screen.getByLabelText(/message on cake/i), { target: { value: 'Happy Birthday!' } });
  fireEvent.click(screen.getByRole('button', { name: 'Add to Cart' }));
  expect(window.location.pathname).toBe('/cart');
  expect(screen.getByText('Quantity: 400 g')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /proceed to checkout/i }));
  expect(window.location.pathname).toBe('/login');
  fireEvent.click(screen.getByRole('button', { name: /continue as guest/i }));
  expect(window.location.pathname).toBe('/checkout');
  expect(screen.getByRole('heading', { name: 'Order summary' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /edit items/i }));
  expect(window.location.pathname).toBe('/cart');
  const saved = JSON.parse(localStorage.getItem('mfc_cart_v1'))[0];
  expect(saved.unitPrice).toBe(599);
  expect(saved.note).toBe('Happy Birthday!');
  expect(Object.values(saved.selectedVariants)).toEqual(['ctl_832848996_v_1']);
});

test('Buy Now survives reload and completing its order preserves the existing cart', async () => {
  const existing = [{ key: 'old', itemId: 'other', name: 'Saved cake', qty: 2, unitPrice: 200 }];
  localStorage.setItem('mfc_cart_v1', JSON.stringify(existing));
  window.history.replaceState({}, '', `/products/${storeData.items[1].id}`);
  const first = render(<App />);
  fireEvent.click(screen.getByRole('button', { name: /buy now/i }));
  expect(window.location.pathname).toBe('/login');
  fireEvent.click(screen.getByRole('button', { name: /continue as guest/i }));
  expect(window.location.pathname + window.location.search).toBe('/checkout?buy=1');
  first.unmount();
  render(<App />);
  expect(screen.getByText(storeData.items[1].name)).toBeInTheDocument();
  expect(screen.queryByText('Saved cake')).not.toBeInTheDocument();
  api.createOrder.mockResolvedValue({ order: { id: 'test-order', orderNumber: 'MFC-TEST-ONLY', total: 388, paymentMethod: 'cod', customer: { name: 'Test Customer' } } });
  fillDelivery();
  fireEvent.click(screen.getByRole('button', { name: /cash on delivery/i }));
  fireEvent.click(screen.getByRole('button', { name: /place cod order/i }));
  expect(await screen.findByText('MFC-TEST-ONLY')).toBeInTheDocument();
  expect(api.createOrder.mock.calls[0][0].items).toHaveLength(1);
  expect(api.createOrder.mock.calls[0][0].items[0].itemId).toBe(storeData.items[1].id);
  expect(JSON.parse(localStorage.getItem('mfc_cart_v1'))).toEqual(existing);
  expect(JSON.parse(sessionStorage.getItem('mfc_buy_now'))).toEqual([]);
});

test('browser history updates product pages and missing products show a recovery action', () => {
  render(<App />);
  act(() => {
    window.history.pushState({}, '', `/products/${storeData.items[1].id}`);
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
  expect(screen.getByRole('heading', { level: 1, name: storeData.items[1].name })).toBeInTheDocument();
  act(() => {
    window.history.pushState({}, '', '/products/missing');
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
  fireEvent.click(screen.getByRole('button', { name: /browse the menu/i }));
  expect(window.location.pathname).toBe('/');
});

test('switching variants removes add-ons from the previous branch and normalizes the order', () => {
  const item = { id: 'custom', name: 'Custom cake', basePrice: 100, groups: [{ id: 'size', name: 'Size', options: [
    { id: 'small', name: 'Small', price: 100, modifierGroupIds: ['extras'] },
    { id: 'large', name: 'Large', price: 200 },
  ] }] };
  const onBuyNow = jest.fn();
  render(<ProductPage item={item} outlet={storeData.outlet} modifierGroups={{ extras: { id: 'extras', name: 'Extras', min: 1, max: 1, items: [{ id: 'topper', name: 'Topper', price: 30 }] } }} onBuyNow={onBuyNow} />);
  expect(screen.getByRole('button', { name: /buy now/i })).toBeDisabled();
  fireEvent.click(screen.getByRole('checkbox', { name: /topper/i }));
  expect(screen.getByRole('button', { name: /buy now/i })).toBeEnabled();
  fireEvent.click(screen.getByRole('radio', { name: /large/i }));
  fireEvent.click(screen.getByRole('button', { name: /buy now/i }));
  expect(onBuyNow).toHaveBeenCalledWith(expect.objectContaining({ unitPrice: 200, addons: [], selectedVariants: { size: 'large' } }));
});

test('direct checkout blocks orders below the minimum and when the bakery is paused', () => {
  const props = { pageMode: true, initialStep: 'checkout', cart: [{ key: 'one', itemId: 'one', name: 'Cake', unitPrice: 20, qty: 1 }], onClose: jest.fn(), onUpdateQty: jest.fn(), onRemove: jest.fn(), onClearCart: jest.fn() };
  const view = render(<CartDrawer {...props} outlet={{ ...storeData.outlet, minOrderAmount: 50 }} />);
  expect(screen.getByRole('button', { name: /pay ₹/i })).toBeDisabled();
  view.rerender(<CartDrawer {...props} outlet={{ ...storeData.outlet, minOrderAmount: 0, acceptingOrders: false }} />);
  expect(screen.getByRole('button', { name: /pay ₹/i })).toBeDisabled();
  expect(api.createOrder).not.toHaveBeenCalled();
});

test('online checkout verifies payment before confirmation and keeps items after cancellation', async () => {
  const clear = jest.fn();
  let options;
  api.createOrder.mockResolvedValue({ order: { id: 'order-test', orderNumber: 'MFC-ONLINE', total: 388 }, razorpay: { keyId: 'test-key', orderId: 'gateway-order', amount: 38800 } });
  api.verifyPayment.mockResolvedValue({ order: { orderNumber: 'MFC-ONLINE', total: 388, paymentMethod: 'online' } });
  loadRazorpayScript.mockResolvedValue(true);
  window.Razorpay = function FakeGateway(opts) { options = opts; this.on = jest.fn(); this.open = jest.fn(); };
  render(<CartDrawer pageMode initialStep="checkout" outlet={storeData.outlet} cart={[{ key: 'one', itemId: 'one', name: 'Cake', unitPrice: 349, qty: 1 }]} onClose={jest.fn()} onClearCart={clear} />);
  fillDelivery();
  fireEvent.click(screen.getByRole('button', { name: /pay ₹388/i }));
  await waitFor(() => expect(options).toBeDefined());
  act(() => options.modal.ondismiss());
  expect(clear).not.toHaveBeenCalled();
  expect(screen.getByRole('alert')).toHaveTextContent(/cancelled/i);
  fireEvent.click(screen.getByRole('button', { name: /pay ₹388/i }));
  await waitFor(() => expect(api.createOrder).toHaveBeenCalledTimes(2));
  await act(async () => options.handler({ razorpay_order_id: 'gateway-order', razorpay_payment_id: 'payment-test', razorpay_signature: 'test-response' }));
  expect(api.verifyPayment).toHaveBeenCalledWith(expect.objectContaining({ orderId: 'order-test', razorpay_payment_id: 'payment-test' }), null);
  expect(clear).toHaveBeenCalledTimes(1);
  expect(within(screen.getByRole('region', { name: 'Your order' })).getByText('MFC-ONLINE')).toBeInTheDocument();
});
