import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import AdminApp from './AdminApp';
import storeData from '../data/storeData.json';
import { adminRequest } from './api';

jest.mock('../lib/supabase', () => ({ supabase: null }));
jest.mock('./api', () => ({ ...jest.requireActual('./api'),adminRequest:jest.fn(),uid:jest.fn(() => 'new_test_id') }));
const makeSite = () => ({ revision:4,updatedAt:null,audit:[],catalog:{ ...JSON.parse(JSON.stringify(storeData)),outlet:{ ...storeData.outlet,acceptingOrders:true },categories:storeData.categories.map((c) => ({ ...c,state:'available' })),content:{} } });
let site;
beforeEach(() => {
  jest.clearAllMocks(); sessionStorage.clear(); localStorage.clear(); window.scrollTo = jest.fn();
  window.history.replaceState({},'','/admin/products');
  site = makeSite();
  adminRequest.mockImplementation(async (path,_token,options) => {
    if (path === '/auth/options') return { local:true,google:false };
    if (path === '/session') return { user:{ email:'admin',local:true } };
    if (path === '/integrations') return { database:'local',adminEmails:[] };
    if (path === '/site') return site;
    if (path === '/orders') return { orders:[] };
    if (path === '/auth/login') return { token:'local_test_session' };
    if (path === '/products' && options?.method === 'POST') return { ...site,revision:5,catalog:{ ...site.catalog,items:[{ ...options.body.data,id:'created-product' },...site.catalog.items] } };
    return {};
  });
});

test('admin login stores only a session token and opens the protected workspace', async () => {
  render(<AdminApp />);
  expect(await screen.findByLabelText('Password')).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Password'),{ target:{ value:'test-secret-not-stored' } });
  fireEvent.click(screen.getByRole('button',{ name:/sign in to admin/i }));
  expect(await screen.findByRole('button',{ name:/add product/i })).toBeInTheDocument();
  expect(sessionStorage.getItem('mfc_admin_session')).toBe('local_test_session');
  expect(JSON.stringify(sessionStorage)).not.toContain('test-secret-not-stored');
});

test('creates a draft product with selected category and optimistic revision', async () => {
  sessionStorage.setItem('mfc_admin_session','local_test_session');
  render(<AdminApp />);
  fireEvent.click(await screen.findByRole('button',{ name:/add product/i }));
  const dialog = screen.getByRole('dialog',{ name:'Add a product' });
  fireEvent.change(within(dialog).getByLabelText('Product name'),{ target:{ value:'New birthday cake' } });
  fireEvent.change(within(dialog).getByLabelText('Base price (₹)'),{ target:{ value:'450' } });
  fireEvent.click(within(dialog).getByRole('checkbox',{ name:'Regular Cakes' }));
  fireEvent.click(within(dialog).getByRole('button',{ name:'Create product' }));
  await waitFor(() => expect(adminRequest).toHaveBeenCalledWith('/products','local_test_session',expect.objectContaining({ method:'POST',body:expect.objectContaining({ revision:4,data:expect.objectContaining({ name:'New birthday cake',basePrice:450,state:'draft',categorySlugs:['regular-cakes'] }) }) })));
  expect(await screen.findByRole('status')).toHaveTextContent('Saved successfully');
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

test('keeps an unsaved product form when a concurrent update is rejected', async () => {
  sessionStorage.setItem('mfc_admin_session','local_test_session');
  const normal = adminRequest.getMockImplementation();
  adminRequest.mockImplementation((path,...args) => path === '/products' ? Promise.reject(new Error('Someone changed the store. Refresh and try again.')) : normal(path,...args));
  render(<AdminApp />);
  fireEvent.click(await screen.findByRole('button',{ name:/add product/i }));
  const dialog = screen.getByRole('dialog',{ name:'Add a product' });
  fireEvent.change(within(dialog).getByLabelText('Product name'),{ target:{ value:'Unsaved cake' } });
  fireEvent.change(within(dialog).getByLabelText('Base price (₹)'),{ target:{ value:'250' } });
  fireEvent.click(within(dialog).getByRole('checkbox',{ name:'Regular Cakes' }));
  fireEvent.click(within(dialog).getByRole('button',{ name:'Create product' }));
  expect(await within(dialog).findByRole('alert')).toHaveTextContent('Someone changed the store');
  expect(within(dialog).getByLabelText('Product name')).toHaveValue('Unsaved cake');
});
