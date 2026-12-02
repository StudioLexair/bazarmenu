import { StrictMode, Suspense } from 'react';
import { lazyWithRetry as lazy } from './lib/lazyRetry';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, Route, Routes } from 'react-router-dom';
import './bazar-base.css';
import { syncRoutePwaContext } from './lib/bazarPwa';
import './bazar-interface.css';
import './bazar-wallet.css';
import './bazar-panel-polish.css';
const Directory=lazy(()=>import('./components/BazarPage').then(m=>({default:m.BazarPage})));
const Register=lazy(()=>import('./components/BazarRegistroPage').then(m=>({default:m.BazarRegistroPage})));
const Login=lazy(()=>import('./components/BazarAccederPage').then(m=>({default:m.BazarAccederPage})));
const Welcome=lazy(()=>import('./components/BazarBienvenidaPage').then(m=>({default:m.BazarBienvenidaPage})));
const Help=lazy(()=>import('./components/BazarAyudaPage').then(m=>({default:m.BazarAyudaPage})));
const Panel=lazy(()=>import('./components/BazarPanelPage').then(m=>({default:m.BazarPanelPage})));
const Admin=lazy(()=>import('./components/BazarAdminPage').then(m=>({default:m.BazarAdminPage})));
const Store=lazy(()=>import('./components/BazarStorefrontPage').then(m=>({default:m.BazarStorefrontPage})));
document.documentElement.dataset.theme='light';
syncRoutePwaContext();
// Deliberately no Studio lead sync, referral tracker, advertising bridge or StockDesk bootstrap.
function Legal(){return <main className="bazar-market container" style={{padding:'48px 24px'}}><h1>Información de Bazar</h1><p>Bazar permite a cada comercio administrar su catálogo y atender pedidos. Cada comercio es responsable de sus productos y entregas.</p><p>Los datos de cuenta, negocio y operaciones se utilizan para prestar el servicio. No publiques datos personales innecesarios en el catálogo.</p><p>BAZR y BAZ son créditos internos, no una cotización de mercado ni una promesa de inversión.</p><a href="mailto:bazarmenu.oficial@gmail.com">Soporte de Bazar</a><p><Link to="/">Volver a Bazar</Link></p></main>;}
createRoot(document.getElementById('root')!).render(<StrictMode><BrowserRouter><Suspense fallback={<main className="bazar-market container" role="status" style={{padding:'48px 24px'}}>Preparando Bazar…</main>}><Routes><Route path="/" element={<Directory/>}/><Route path="/registro" element={<Register/>}/><Route path="/acceder" element={<Login/>}/><Route path="/bienvenida" element={<Welcome/>}/><Route path="/ayuda" element={<Help/>}/><Route path="/soporte" element={<Help/>}/><Route path="/condiciones" element={<Legal/>}/><Route path="/privacidad" element={<Legal/>}/><Route path="/panel" element={<Panel/>}/><Route path="/admin" element={<Admin/>}/><Route path="/:slug" element={<Store/>}/><Route path="*" element={<main className="bazar-market container"><h1>Página no encontrada</h1><Link to="/">Volver a Bazar</Link></main>}/></Routes></Suspense></BrowserRouter></StrictMode>);
