import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import App from './App';
import AccountPage from './components/AccountPage';
import { AuthProvider, useAuth } from './context/AuthContext';
import { supabase } from './lib/supabase';
import { loginReturnPath, safeShopReturn } from './lib/navigation';
import storeData from './data/storeData.json';

jest.mock('./lib/api');
jest.mock('./lib/supabase', () => ({ isSupabaseConfigured: true, supabase: { auth: {
  getSession: jest.fn(), onAuthStateChange: jest.fn(), signInWithOAuth: jest.fn(), signOut: jest.fn(),
} } }));

beforeEach(() => {
  jest.resetAllMocks();
  localStorage.clear();
  sessionStorage.clear();
  window.history.replaceState({}, '', '/');
  window.scrollTo = jest.fn();
  window.HTMLElement.prototype.scrollIntoView = jest.fn();
  window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  supabase.auth.getSession.mockResolvedValue({ data: { session: null } });
  supabase.auth.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: jest.fn() } } });
});

test('Google sign-in saves the checkout destination and uses the fixed login callback', async () => {
  supabase.auth.signInWithOAuth.mockResolvedValue({ data: { url: 'https://accounts.google.com/' } });
  function SignInButton() { const auth = useAuth(); return <button onClick={() => auth.signInWithGoogle('/checkout?buy=1')}>Sign in</button>; }
  render(<AuthProvider><SignInButton /></AuthProvider>);
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
  await waitFor(() => expect(supabase.auth.signInWithOAuth).toHaveBeenCalledWith({ provider: 'google', options: { redirectTo: `${window.location.origin}/login` } }));
  expect(sessionStorage.getItem('mfc_login_return')).toBe('/checkout?buy=1');
});

test('returning from Google restores Buy Now checkout without changing the saved cart', async () => {
  const savedCart = [{ key: 'old', itemId: 'old', name: 'Saved item', qty: 1, unitPrice: 200 }];
  localStorage.setItem('mfc_cart_v1', JSON.stringify(savedCart));
  sessionStorage.setItem('mfc_buy_now', JSON.stringify([{ key: 'direct', itemId: storeData.items[0].id, name: storeData.items[0].name, qty: 1, unitPrice: 349 }]));
  sessionStorage.setItem('mfc_login_return', '/checkout?buy=1');
  window.history.replaceState({}, '', '/login');
  supabase.auth.getSession.mockResolvedValue({ data: { session: { user: { id: 'test', email: 'test@example.com', user_metadata: { full_name: 'Test Customer' } }, access_token: 'test-token' } } });
  render(<App />);
  await waitFor(() => expect(window.location.pathname + window.location.search).toBe('/checkout?buy=1'));
  expect(screen.getByLabelText(/full name/i)).toHaveValue('Test Customer');
  expect(screen.getByText('Plum Cake')).toBeInTheDocument();
  expect(JSON.parse(localStorage.getItem('mfc_cart_v1'))).toEqual(savedCart);
  expect(sessionStorage.getItem('mfc_login_return')).toBeNull();
});

test('login errors are visible and leave guest checkout available', async () => {
  const onContinue = jest.fn();
  render(<AccountPage isConfigured onSignIn={jest.fn().mockRejectedValue(new Error('Connection interrupted. Please retry.'))} returnTo="/checkout" onContinue={onContinue} />);
  fireEvent.click(screen.getByRole('button', { name: /continue with google/i }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Connection interrupted');
  expect(screen.getByRole('button', { name: /continue with google/i })).toBeEnabled();
  fireEvent.click(screen.getByRole('button', { name: /continue as guest/i }));
  expect(onContinue).toHaveBeenCalledTimes(1);
});

test('login return paths stay within customer pages', () => {
  for (const value of ['https://example.com', '//example.com', '/admin', '/login?next=/login', 'javascript:alert(1)']) expect(safeShopReturn(value)).toBe('/account');
  expect(safeShopReturn('/cart')).toBe('/cart');
  expect(safeShopReturn('/products/ctl_123')).toBe('/products/ctl_123');
  sessionStorage.setItem('mfc_login_return', '/checkout?buy=1');
  expect(loginReturnPath('')).toBe('/checkout?buy=1');
  expect(loginReturnPath('next=%2Fcart')).toBe('/cart');
});
