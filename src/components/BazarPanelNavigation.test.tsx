import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { BazarPanelPage } from './BazarPanelPage';
const mock = vi.hoisted(() => ({ business: { id:'merchant-ui-test', owner_id:'merchant', name:'Mi negocio', slug:'mi-negocio', categories:[], currency:'CUP', usd_rate:0, bazr_credits:700, baz_credits:7000, bazr_daily_rate:100, status:'activo', logo_url:'none', contact_email:'merchant@example.com', active_until:'2027-01-01', catalog_mode:'bazar', is_listed:true, views_count:0, orders_count:0 } }));
vi.mock('../lib/supabase', () => ({ SUPABASE_URL:'https://example.supabase.co', SUPABASE_PUBLISHABLE_KEY:'public-test', getSupabase:()=>({auth:{getUser:async()=>({data:{user:{id:'merchant',email:'merchant@example.com'}}})}}) }));
vi.mock('../lib/bazar',async original=>({...await original<typeof import('../lib/bazar')>(),fetchMerchantBusinesses:async()=>[mock.business],fetchMerchantStoreData:async()=>({categories:[],products:[],orders:[],ledger:[]})}));
vi.mock('./BazarMapPicker',()=>({BazarMapPicker:()=>null}));
describe('Wallet navigation destinations',()=>{
 it.each(['BAZ','BAZR'])('opens the wallet from the %s balance, never the agent',async coin=>{
  render(<MemoryRouter><BazarPanelPage/></MemoryRouter>);
  const balance=await screen.findByRole('button',{name:`Abrir billetera ${coin}`});fireEvent.click(balance);
  expect(await screen.findByRole('heading',{name:'Mi billetera'})).toBeInTheDocument();
  expect(screen.queryByText('Tu próxima idea, en tu tienda.')).not.toBeInTheDocument();
 });
});
