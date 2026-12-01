import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { BazarWallet } from './BazarWallet';
import { BazarAdminPage } from './BazarAdminPage';
import type { BazarBusiness } from '../lib/bazar';
import { MemoryRouter } from 'react-router-dom';
const mocks=vi.hoisted(()=>({ exchange:vi.fn(),rpc:vi.fn(),user:vi.fn() }));
vi.mock('../lib/bazarExchange',async(original)=>({...await original<typeof import('../lib/bazarExchange')>(),exchangeBazarWallets:mocks.exchange}));
vi.mock('../lib/supabase',()=>({SUPABASE_URL:'https://example.supabase.co',SUPABASE_ANON_KEY:'test-anon',getSupabase:()=>({rpc:mocks.rpc,auth:{getUser:mocks.user}})}));
vi.mock('../admin/BazarAdmin',()=>({BazarAdmin:()=> <h2>Herramientas privadas</h2>}));
const business={id:'test-business',bazr_credits:700,baz_credits:7000,bazr_daily_rate:100,status:'activo',active_until:new Date().toISOString()} as BazarBusiness;
function wallet(){const onBusiness=vi.fn();const onRefresh=vi.fn(async()=>{});render(<BazarWallet business={business} ledger={[]} onBusiness={onBusiness} onRefresh={onRefresh}/>);return{onBusiness,onRefresh};}
describe('Minimal Bazar wallet and isolated administration',()=>{
 it('shows actual balances with no admin controls or fake market chart',()=>{wallet();expect(screen.getByText('7000')).toBeInTheDocument();expect(screen.queryByText(/Control directo|Aplicar saldos|Trading|Tendencia de tasa/)).not.toBeInTheDocument();expect(screen.getByText('Sin movimientos.')).toBeInTheDocument();});
 it('requires a confirmation and uses server-returned balances',async()=>{mocks.exchange.mockResolvedValue({...business,bazr_credits:600,baz_credits:8000});const props=wallet();fireEvent.click(screen.getByRole('button',{name:'Convertir tokens'}));fireEvent.change(screen.getByLabelText('Cantidad'),{target:{value:'100'}});fireEvent.click(screen.getByRole('button',{name:'Revisar conversión'}));expect(mocks.exchange).not.toHaveBeenCalled();expect(screen.getByRole('alert')).toHaveTextContent('Reducirá tu permanencia');fireEvent.click(screen.getByRole('button',{name:'Confirmar conversión'}));await waitFor(()=>expect(props.onBusiness).toHaveBeenCalledWith(expect.objectContaining({bazr_credits:600,baz_credits:8000})));expect(props.onRefresh).toHaveBeenCalled();});
 it('does not invent a currency rate',()=>{wallet();fireEvent.click(screen.getByRole('button',{name:'Conversor de monedas'}));fireEvent.change(screen.getByLabelText('Importe'),{target:{value:'10'}});expect(screen.getByRole('status')).toHaveTextContent('— CUP');fireEvent.change(screen.getByLabelText(/Tasa manual/),{target:{value:'500'}});expect(screen.getByRole('status')).toHaveTextContent('5000 CUP');});
 it('never renders administrative tools for a non-admin session',async()=>{mocks.user.mockResolvedValue({data:{user:{id:'ordinary-user'}}});mocks.rpc.mockResolvedValue({data:false});render(<MemoryRouter><BazarAdminPage/></MemoryRouter>);await screen.findByText('Acceso restringido');expect(screen.queryByText('Herramientas privadas')).not.toBeInTheDocument();});
 it('renders administrative tools only after a server role check',async()=>{mocks.user.mockResolvedValue({data:{user:{id:'admin-user'}}});mocks.rpc.mockResolvedValue({data:true});render(<MemoryRouter><BazarAdminPage/></MemoryRouter>);await screen.findByText('Herramientas privadas');expect(mocks.rpc).toHaveBeenCalledWith('is_admin');});
});
