import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { whatsappLink } from '../content';
import { STOCKDESK_DEVICE_BUILDS, detectClientPlatform } from '../data/stockdeskReleases';
import { authMessage, claimCode, currentUser, normalizeInviteCode, onAuthChange, signOut, type PortalUser } from '../lib/collab';
import { useControlBindings } from '../lib/controlMap';
import {
  activateStockDeskToken,
  allowStockDeskTokenRelink,
  fetchStockDeskAccess,
  fetchStockDeskCloudSnapshot,
  fetchStockDeskDevicesOverview,
  issueStockDeskToken,
  maskStockDeskToken,
  revokeStockDeskDevice,
  revokeStockDeskToken,
  setStockDeskDeviceLink,
  STOCKDESK_TIERS,
  type StockDeskAccessStatus,
  type StockDeskCloudSnapshot,
  type StockDeskDeviceRow,
  type StockDeskDevicesOverview,
  type StockDeskTier,
  type StockDeskTokenRow,
} from '../lib/stockdesk';
import { getSupabase } from '../lib/supabase';
import stockdeskIconInline from '../assets/stockdesk-icon.webp?inline';
import { openInstallModal } from '../pwa';
import { ControlMapButton, ControlMapModal, type ControlModalTab } from './ControlMapModal';
import { Icon } from './Icon';

type DashTab = 'arbol' | 'tokens' | 'equipos';
type KardexSubTab = 'kardex' | 'ventas' | 'productos';

interface TreeNodeLayout {
  kind: 'seed' | 'device' | 'token';
  id: string;
  label: string;
  sublabel: string;
  platform: string;
  parentId: string | null;
  ropeLabel?: string | null;
  x: number;
  y: number;
  tier: number;
  status: 'active' | 'pending';
  device?: StockDeskDeviceRow;
  token?: StockDeskTokenRow;
}

const SVG_W = 860;
const SVG_H = 440;

function distributeX(count: number, index: number, padX = 115): number {
  if (count <= 1) return SVG_W / 2;
  const span = SVG_W - padX * 2;
  return padX + (span * index) / (count - 1);
}

function buildTreeLayout(
  businessName: string,
  devices: StockDeskDeviceRow[],
  tokens: StockDeskTokenRow[],
  snapshot: StockDeskCloudSnapshot | null,
): { nodes: TreeNodeLayout[]; links: Array<{ from: TreeNodeLayout; to: TreeNodeLayout; label?: string | null; pending?: boolean }> } {
  const prodCount = snapshot?.products?.length ?? 0;
  const saleCount = snapshot?.sales?.length ?? 0;

  const seed: TreeNodeLayout = {
    kind: 'seed',
    id: '__seed__',
    label: businessName || 'Máquina Madre',
    sublabel: `${prodCount} prod · ${saleCount} ventas`,
    platform: 'madre',
    parentId: null,
    x: SVG_W / 2,
    y: 368,
    tier: 0,
    status: 'active',
  };

  // Filtramos el equipo propio si es exactamente el nodo raíz titular o lo tratamos como hijo vinculado si hay múltiples
  const activeDevices = devices.filter((d) => !d.revoked_at);
  const childIds = new Set(activeDevices.map((d) => d.id));
  const pendingTokens = tokens.filter((t) => !t.used_at && !t.revoked_at);

  const level1Devices = activeDevices.filter((d) => !d.parent_device_id || !childIds.has(d.parent_device_id));
  const level2Devices = activeDevices.filter((d) => d.parent_device_id && childIds.has(d.parent_device_id));

  const lvl1Count = level1Devices.length + pendingTokens.length;
  const nodes: TreeNodeLayout[] = [seed];
  const nodeMap = new Map<string, TreeNodeLayout>([[seed.id, seed]]);

  const hasLevel2 = level2Devices.length > 0;
  const yLvl1 = hasLevel2 ? 215 : 138;

  level1Devices.forEach((d, idx) => {
    const node: TreeNodeLayout = {
      kind: 'device',
      id: d.id,
      label: d.device_name || 'Equipo',
      sublabel: d.is_owner_account ? 'Sesión titular' : 'Caja Token SDK',
      platform: d.platform || 'web',
      parentId: '__seed__',
      ropeLabel: d.rope_label,
      x: distributeX(lvl1Count, idx),
      y: yLvl1,
      tier: 1,
      status: 'active',
      device: d,
    };
    nodes.push(node);
    nodeMap.set(node.id, node);
  });

  pendingTokens.forEach((t, idx) => {
    const posIdx = level1Devices.length + idx;
    const node: TreeNodeLayout = {
      kind: 'token',
      id: `tok:${t.id}`,
      label: t.label || 'Token pendiente',
      sublabel: 'Sin vincular aún',
      platform: t.platform_hint || 'any',
      parentId: '__seed__',
      ropeLabel: 'Token listo',
      x: distributeX(lvl1Count, posIdx),
      y: yLvl1 + 14,
      tier: 1,
      status: 'pending',
      token: t,
    };
    nodes.push(node);
    nodeMap.set(node.id, node);
  });

  level2Devices.forEach((d, idx) => {
    const parentNode = d.parent_device_id ? nodeMap.get(d.parent_device_id) : undefined;
    const baseCount = level2Devices.length;
    const xPos = parentNode
      ? Math.max(95, Math.min(SVG_W - 95, parentNode.x + (idx % 2 === 0 ? -70 : 70) * (baseCount > 1 ? 1 : 0)))
      : distributeX(baseCount, idx);
    const node: TreeNodeLayout = {
      kind: 'device',
      id: d.id,
      label: d.device_name || 'Sub-equipo',
      sublabel: 'Rama hija conectada',
      platform: d.platform || 'web',
      parentId: parentNode ? parentNode.id : '__seed__',
      ropeLabel: d.rope_label,
      x: xPos,
      y: 72,
      tier: 2,
      status: 'active',
      device: d,
    };
    nodes.push(node);
    nodeMap.set(node.id, node);
  });

  const links: Array<{ from: TreeNodeLayout; to: TreeNodeLayout; label?: string | null; pending?: boolean }> = [];
  nodes.forEach((n) => {
    if (n.id === '__seed__') return;
    const from = nodeMap.get(n.parentId || '__seed__') || seed;
    links.push({ from, to: n, label: n.ropeLabel, pending: n.status === 'pending' });
  });

  return { nodes, links };
}

function bezierRopePath(from: { x: number; y: number }, to: { x: number; y: number }): string {
  const midY = (from.y + to.y) / 2;
  return `M ${from.x} ${from.y} C ${from.x} ${midY + 24}, ${to.x} ${midY - 24}, ${to.x} ${to.y}`;
}

export function StockDeskAdminDashboard() {
  const [user, setUser] = useState<PortalUser | null>(null);
  const [access, setAccess] = useState<StockDeskAccessStatus | null>(null);

  useEffect(() => {
    document.title = 'StockDesk Panel · Centro de control';
  }, []);
  const [overview, setOverview] = useState<StockDeskDevicesOverview | null>(null);
  const [snapshot, setSnapshot] = useState<StockDeskCloudSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const [activeTab, setActiveTab] = useState<DashTab>('arbol');
  const [kardexTab, setKardexTab] = useState<KardexSubTab>('kardex');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [ctrlOpen, setCtrlOpen] = useState(false);
  const [ctrlTab, setCtrlTab] = useState<ControlModalTab>('controls');

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawerOpen]);

  // Auth states
  const [authTab, setAuthTab] = useState<'account' | 'token'>('account');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [machineToken, setMachineToken] = useState('');
  const [machineName, setMachineName] = useState('');

  // Token vault states (eye reveal + copy)
  const [tokenLabel, setTokenLabel] = useState('');
  const [tokenPlatform, setTokenPlatform] = useState<'any' | 'android' | 'windows' | 'web'>('any');
  const [revealedTokens, setRevealedTokens] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Tree + Rope wiring states
  const [selectedNodeId, setSelectedNodeId] = useState<string>('__seed__');
  const [wiringFromDeviceId, setWiringFromDeviceId] = useState<string | null>(null);
  const [ropeTargetParentId, setRopeTargetParentId] = useState<string>('');
  const [ropeLabelInput, setRopeLabelInput] = useState<string>('');

  const loadDashboardData = useCallback(async (u: PortalUser | null) => {
    setUser(u);
    setLoading(true);
    let st: StockDeskAccessStatus | null = null;
    try {
      st = (await fetchStockDeskAccess()) ?? null;
    } catch {
      st = null;
    }
    setAccess(st);

    if (st?.allowed) {
      const [ov, snap] = await Promise.all([
        u ? fetchStockDeskDevicesOverview().catch(() => null) : Promise.resolve(null),
        fetchStockDeskCloudSnapshot().catch(() => null),
      ]);
      setOverview(ov);
      setSnapshot(snap);
    } else {
      setOverview(null);
      setSnapshot(null);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    let alive = true;
    void currentUser()
      .catch(() => null)
      .then((u) => {
        if (alive) void loadDashboardData(u);
      });
    const stop = onAuthChange((u) => {
      void loadDashboardData(u);
    });
    return () => {
      alive = false;
      stop();
    };
  }, [loadDashboardData]);

  const devices = useMemo(() => overview?.devices ?? [], [overview]);
  const tokens = useMemo(() => overview?.tokens ?? [], [overview]);

  const tree = useMemo(
    () => buildTreeLayout(access?.business_name || snapshot?.business_name || 'Mi Negocio', devices, tokens, snapshot),
    [access?.business_name, snapshot, devices, tokens],
  );

  const selectedNode = useMemo(
    () => tree.nodes.find((n) => n.id === selectedNodeId) ?? tree.nodes[0],
    [tree.nodes, selectedNodeId],
  );

  useEffect(() => {
    if (selectedNode?.kind === 'device' && selectedNode.device) {
      setRopeTargetParentId(selectedNode.device.parent_device_id || '');
      setRopeLabelInput(selectedNode.device.rope_label || '');
    } else {
      setRopeTargetParentId('');
      setRopeLabelInput('');
    }
  }, [selectedNode]);

  const dashControls = useControlBindings(
    [
      { id: 'sdkdash.map', scope: 'stockdesk', group: 'Dashboard StockDesk', label: 'Abrir mapa de controles', description: 'Muestra o edita los atajos del panel StockDesk.', defaultKey: 'Alt+M', onRun: () => { setCtrlTab('controls'); setCtrlOpen((v) => !v); } },
      { id: 'sdkdash.drawer', scope: 'stockdesk', group: 'Navegación', label: 'Abrir / cerrar panel de menú', description: 'Despliega u oculta el menú lateral del Dashboard.', defaultKey: 'Alt+B', onRun: () => setDrawerOpen((v) => !v) },
      { id: 'sdkdash.tree', scope: 'stockdesk', group: 'Herramientas', label: 'Ver Árbol y Kardex', description: 'Muestra el árbol Semilla Madre y Kardex en vivo.', defaultKey: 'Alt+1', onRun: () => setActiveTab('arbol') },
      { id: 'sdkdash.tokens', scope: 'stockdesk', group: 'Herramientas', label: 'Ver Generador de Tokens SDK', description: 'Gestiona tokens ocultos con botón de ojo y copia.', defaultKey: 'Alt+2', onRun: () => setActiveTab('tokens') },
      { id: 'sdkdash.devices', scope: 'stockdesk', group: 'Herramientas', label: 'Ver Equipos y Descargas', description: 'Lista equipos activos e instaladores.', defaultKey: 'Alt+3', onRun: () => setActiveTab('equipos') },
    ],
    { enabled: true, paused: ctrlOpen },
  );

  const onLogin = async (e: FormEvent) => {
    e.preventDefault();
    setNotice(null);
    const sb = getSupabase();
    if (!sb) {
      setNotice({ kind: 'err', text: 'Servicio de acceso no disponible.' });
      return;
    }
    setBusy(true);
    const { data, error } = await sb.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (error || !data.user) {
      setNotice({ kind: 'err', text: authMessage(error?.message ?? 'No se pudo iniciar sesión.') });
      return;
    }
    setPassword('');
    await loadDashboardData({ id: data.user.id, email: data.user.email ?? email.trim() });
  };

  const onActivateMachine = async (e: FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setBusy(true);
    try {
      const res = await activateStockDeskToken(machineToken, machineName);
      setMachineToken('');
      setMachineName('');
      setNotice({ kind: 'ok', text: `Caja desbloqueada para ${res.business_name || 'StockDesk'}.` });
      await loadDashboardData(user);
    } catch (err) {
      setNotice({ kind: 'err', text: err instanceof Error ? err.message : 'Token SDK inválido.' });
    } finally {
      setBusy(false);
    }
  };

  const onClaimInvite = async (e: FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setBusy(true);
    try {
      const code = normalizeInviteCode(inviteCode);
      if (code.startsWith('SDK-')) {
        await activateStockDeskToken(code);
      } else {
        await claimCode(code);
      }
      setInviteCode('');
      setNotice({ kind: 'ok', text: 'Código activado correctamente.' });
      await loadDashboardData(user);
    } catch (err) {
      setNotice({ kind: 'err', text: err instanceof Error ? err.message : 'No se pudo activar el código.' });
    } finally {
      setBusy(false);
    }
  };

  const onIssueToken = async (e: FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setBusy(true);
    try {
      const created = await issueStockDeskToken(tokenLabel, tokenPlatform);
      setTokenLabel('');
      setNotice({ kind: 'ok', text: `Token creado (${maskStockDeskToken(created.token_code)}). Usa el ojo para verlo o pulsa Copiar.` });
      const ov = await fetchStockDeskDevicesOverview().catch(() => null);
      if (ov) setOverview(ov);
    } catch (err) {
      setNotice({ kind: 'err', text: err instanceof Error ? err.message : 'No se pudo crear el token.' });
    } finally {
      setBusy(false);
    }
  };

  const onToggleReveal = (id: string) => {
    setRevealedTokens((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const onCopyValue = async (id: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 2000);
    } catch {
      setNotice({ kind: 'err', text: 'Activa el ojo y copia el token manualmente.' });
    }
  };

  const onRevokeToken = async (tokenId: string) => {
    setBusy(true);
    setNotice(null);
    try {
      await revokeStockDeskToken(tokenId);
      const ov = await fetchStockDeskDevicesOverview().catch(() => null);
      if (ov) setOverview(ov);
      setNotice({ kind: 'ok', text: 'Token revocado.' });
    } catch (err) {
      setNotice({ kind: 'err', text: err instanceof Error ? err.message : 'No se pudo revocar.' });
    } finally {
      setBusy(false);
    }
  };

  const onToggleTokenRelink = async (tokenId: string, nextAllow: boolean) => {
    setBusy(true);
    setNotice(null);
    try {
      const ov = await allowStockDeskTokenRelink(tokenId, nextAllow);
      if (ov) setOverview(ov);
      setNotice({
        kind: 'ok',
        text: nextAllow
          ? 'Re-enlace autorizado en la misma caja (no crea un equipo nuevo).'
          : 'Re-enlace bloqueado nuevamente.',
      });
    } catch (err) {
      setNotice({ kind: 'err', text: err instanceof Error ? err.message : 'No se pudo actualizar re-enlace.' });
    } finally {
      setBusy(false);
    }
  };

  const onRevokeDevice = async (deviceId: string) => {
    setBusy(true);
    setNotice(null);
    try {
      await revokeStockDeskDevice(deviceId);
      const ov = await fetchStockDeskDevicesOverview().catch(() => null);
      if (ov) setOverview(ov);
      setSelectedNodeId('__seed__');
      setNotice({ kind: 'ok', text: 'Equipo desconectado del árbol.' });
    } catch (err) {
      setNotice({ kind: 'err', text: err instanceof Error ? err.message : 'No se pudo desvincular.' });
    } finally {
      setBusy(false);
    }
  };

  const onSaveRopeLink = async (deviceId: string, parentId: string | null, labelText = ropeLabelInput) => {
    setBusy(true);
    setNotice(null);
    try {
      const updated = await setStockDeskDeviceLink(deviceId, parentId, labelText);
      if (updated) setOverview(updated);
      setWiringFromDeviceId(null);
      setNotice({
        kind: 'ok',
        text: parentId ? 'Soga conectada al nodo seleccionado.' : 'Soga atada directo a la Semilla Madre.',
      });
    } catch (err) {
      setNotice({ kind: 'err', text: err instanceof Error ? err.message : 'No se pudo guardar la conexión.' });
    } finally {
      setBusy(false);
    }
  };

  const onNodeClick = (node: TreeNodeLayout) => {
    if (wiringFromDeviceId) {
      if (node.kind === 'token') return;
      if (node.id === wiringFromDeviceId) {
        setWiringFromDeviceId(null);
        return;
      }
      const nextParent = node.id === '__seed__' ? null : node.id;
      void onSaveRopeLink(wiringFromDeviceId, nextParent, ropeLabelInput);
      return;
    }
    setSelectedNodeId(node.id);
  };

  const onRefreshCloud = async () => {
    setBusy(true);
    try {
      const [ov, snap] = await Promise.all([
        user ? fetchStockDeskDevicesOverview().catch(() => null) : Promise.resolve(overview),
        fetchStockDeskCloudSnapshot().catch(() => null),
      ]);
      if (ov) setOverview(ov);
      setSnapshot(snap);
      setNotice({ kind: 'ok', text: 'Estado de la nube y Kardex actualizados.' });
    } finally {
      setBusy(false);
    }
  };

  const canManage = Boolean(access?.allowed && access.role_scope !== 'machine');
  const maxDevices = overview?.max_devices ?? access?.max_devices ?? 2;
  const activeDevicesCount = overview?.active_devices ?? access?.active_devices ?? devices.filter((d) => !d.revoked_at).length;

  return (
    <div className="sd-shell">
      <header className="sd-header">
        <div className="container sd-header__inner">
          <Link to="/stockdesk" className="sd-brand">
            <img
              src={stockdeskIconInline}
              alt="Logo oficial de StockDesk"
              width={38}
              height={38}
              className="sd-brand__logo"
            />
            <span>
              StockDesk Panel
              <small>{access?.business_name || 'Centro de control'}</small>
            </span>
          </Link>
          <div className="sd-header__actions">
            {access?.allowed && (
              <a href="/stockdesk/app/" target="_top" className="btn btn--primary btn--small">
                <Icon name="rocket" size={15} /> Abrir POS Web
              </a>
            )}
            <Link to="/stockdesk" className="btn btn--ghost btn--small">
              Web comercial
            </Link>
            {user || access?.allowed ? (
              <button type="button" className="btn btn--ghost btn--small" onClick={() => void signOut()}>
                Salir
              </button>
            ) : null}
            <button
              type="button"
              className="sd-menu-btn"
              aria-expanded={drawerOpen}
              aria-controls="sd-panel-drawer"
              aria-label={drawerOpen ? 'Cerrar menú del Dashboard' : 'Abrir menú del Dashboard'}
              title="Abrir panel de desplazamiento (Alt+B)"
              onClick={() => setDrawerOpen((v) => !v)}
            >
              <Icon name={drawerOpen ? 'close' : 'menu'} size={20} />
            </button>
          </div>
        </div>
      </header>

      <div
        className={`sd-drawer-backdrop${drawerOpen ? ' is-open' : ''}`}
        aria-hidden={!drawerOpen}
        onClick={() => setDrawerOpen(false)}
      />
      <aside
        id="sd-panel-drawer"
        className={`sd-slide-drawer${drawerOpen ? ' is-open' : ''}`}
        aria-label="Panel deslizante del Dashboard StockDesk"
        aria-hidden={!drawerOpen}
      >
        <div className="sd-slide-drawer__head">
          <div className="sd-brand">
            <img
              src={stockdeskIconInline}
              alt=""
              width={36}
              height={36}
              className="sd-brand__logo"
            />
            <span>
              StockDesk Panel
              <small>{access?.business_name || 'Centro de control'}</small>
            </span>
          </div>
          <button
            type="button"
            className="sd-menu-btn"
            aria-label="Cerrar panel de menú"
            onClick={() => setDrawerOpen(false)}
          >
            <Icon name="close" size={18} />
          </button>
        </div>
        <nav className="sd-slide-drawer__nav" aria-label="Secciones del Dashboard">
          {canManage && (
            <>
              <button
                type="button"
                className={`sd-slide-drawer__item${activeTab === 'arbol' ? ' is-active' : ''}`}
                onClick={() => { setActiveTab('arbol'); setDrawerOpen(false); }}
              >
                <span>Árbol Madre-Hijos y Kardex</span>
              </button>
              <button
                type="button"
                className={`sd-slide-drawer__item${activeTab === 'tokens' ? ' is-active' : ''}`}
                onClick={() => { setActiveTab('tokens'); setDrawerOpen(false); }}
              >
                <span>Tokens SDK ({tokens.length})</span>
              </button>
              <button
                type="button"
                className={`sd-slide-drawer__item${activeTab === 'equipos' ? ' is-active' : ''}`}
                onClick={() => { setActiveTab('equipos'); setDrawerOpen(false); }}
              >
                <span>Equipos e instaladores ({activeDevicesCount})</span>
              </button>
              <button
                type="button"
                className="sd-slide-drawer__item"
                disabled={busy}
                onClick={() => { setDrawerOpen(false); void onRefreshCloud(); }}
              >
                <span>Sincronizar vista</span>
                <Icon name="refresh" size={15} />
              </button>
            </>
          )}
          <button
            type="button"
            className="sd-slide-drawer__item"
            onClick={() => { setDrawerOpen(false); setCtrlTab('controls'); setCtrlOpen(true); }}
          >
            <span>Configuración y Controles StockDesk</span>
            <Icon name="sliders" size={15} />
          </button>
        </nav>
        <div className="sd-slide-drawer__foot">
          {access?.allowed && (
            <a href="/stockdesk/app/" target="_top" className="btn btn--primary btn--small" onClick={() => setDrawerOpen(false)}>
              Abrir POS Web
            </a>
          )}
          <Link to="/stockdesk" className="btn btn--ghost btn--small" onClick={() => setDrawerOpen(false)}>
            Web StockDesk
          </Link>
          <button
            type="button"
            className="btn btn--ghost btn--small"
            onClick={() => {
              setDrawerOpen(false);
              openInstallModal('/stockdesk/panel');
            }}
          >
            Instalar app
          </button>
          <Link to="/" className="btn btn--ghost btn--small" onClick={() => setDrawerOpen(false)}>
            Studio Lexair
          </Link>
          {(user || access?.allowed) && (
            <button type="button" className="btn btn--ghost btn--small" onClick={() => { setDrawerOpen(false); void signOut(); }}>
              Salir
            </button>
          )}
        </div>
      </aside>

      <main id="contenido" className="container" style={{ padding: '1.75rem 0 3rem', flex: 1 }}>
        {loading ? (
          <div className="card sd-dash-empty">
            <p className="adm-muted" style={{ margin: 0 }}>Cargando tu Dashboard StockDesk…</p>
          </div>
        ) : !access?.allowed ? (
          <div className="sd-dash-auth">
            <article className="card sd-access-card">
              <div>
                <p className="eyebrow" style={{ marginBottom: '0.25rem' }}>Dashboard Administrativo StockDesk</p>
                <h1 style={{ margin: 0, fontSize: '1.65rem' }}>Inicia sesión para gestionar tu negocio</h1>
              </div>

              {user ? (
                <div style={{ display: 'grid', gap: '0.85rem' }}>
                  <div className="portal-note portal-note--err" role="alert">
                    {access?.reason === 'trial_expired'
                      ? `El periodo gratuito de 3 meses de ${user.email} venció. Escríbenos por WhatsApp para activar un plan.`
                      : `La cuenta ${user.email} aún no tiene plan StockDesk ni código LEX activo.`}
                  </div>
                  <form onSubmit={(e) => void onClaimInvite(e)} style={{ display: 'grid', gap: '0.7rem' }}>
                    <label className="field">
                      <span>Código LEX o Token SDK</span>
                      <input
                        value={inviteCode}
                        onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                        placeholder="LEX-XXXX-XXXX o SDK-XXXX-XXXX-XXXX"
                        required
                      />
                    </label>
                    <button type="submit" className="btn btn--primary" disabled={busy}>
                      {busy ? 'Validando…' : 'Activar acceso'}
                    </button>
                  </form>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                    <a className="btn btn--whatsapp btn--small" href={whatsappLink('Hola, quiero activar un plan StockDesk.')} target="_blank" rel="noopener noreferrer">
                      <Icon name="whatsapp" size={16} /> Consultar por WhatsApp
                    </a>
                    <button type="button" className="btn btn--ghost btn--small" onClick={() => void signOut()}>
                      Cambiar cuenta
                    </button>
                  </div>
                </div>
              ) : (
                <div style={{ display: 'grid', gap: '0.85rem' }}>
                  <div className="seg" role="tablist" aria-label="Modo de acceso al dashboard">
                    <button type="button" role="tab" aria-selected={authTab === 'account'} className={`seg__btn${authTab === 'account' ? ' is-on' : ''}`} onClick={() => setAuthTab('account')}>
                      Dueño / Colaborador
                    </button>
                    <button type="button" role="tab" aria-selected={authTab === 'token'} className={`seg__btn${authTab === 'token' ? ' is-on' : ''}`} onClick={() => setAuthTab('token')}>
                      Token SDK (Caja)
                    </button>
                  </div>

                  {authTab === 'token' ? (
                    <form onSubmit={(e) => void onActivateMachine(e)} style={{ display: 'grid', gap: '0.75rem' }}>
                      <label className="field">
                        <span>Token de caja SDK</span>
                        <input value={machineToken} onChange={(e) => setMachineToken(e.target.value.toUpperCase())} placeholder="SDK-XXXX-XXXX-XXXX" required />
                      </label>
                      <label className="field">
                        <span>Nombre de esta caja</span>
                        <input value={machineName} onChange={(e) => setMachineName(e.target.value)} placeholder="Ej: Caja 2" maxLength={60} />
                      </label>
                      <button type="submit" className="btn btn--primary" disabled={busy}>
                        {busy ? 'Desbloqueando…' : 'Desbloquear caja'}
                      </button>
                    </form>
                  ) : (
                    <form onSubmit={(e) => void onLogin(e)} style={{ display: 'grid', gap: '0.75rem' }}>
                      <label className="field">
                        <span>Correo</span>
                        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="tunegocio@correo.com" required />
                      </label>
                      <label className="field">
                        <span>Contraseña</span>
                        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Tu contraseña" required />
                      </label>
                      <button type="submit" className="btn btn--primary" disabled={busy}>
                        {busy ? 'Entrando…' : 'Entrar al Dashboard'}
                      </button>
                    </form>
                  )}
                </div>
              )}

              {notice && (
                <p className={`portal-note ${notice.kind === 'ok' ? 'portal-note--ok' : 'portal-note--err'}`} role={notice.kind === 'err' ? 'alert' : 'status'}>
                  {notice.text}
                </p>
              )}
            </article>
          </div>
        ) : !canManage ? (
          <div className="sd-dash-auth">
            <article className="card sd-access-card">
              <span className="badge badge--sd">Caja vinculada a {access.business_name}</span>
              <h1 style={{ margin: 0, fontSize: '1.6rem' }}>{access.device_name || 'Caja conectada'}</h1>
              <p className="adm-muted" style={{ margin: 0 }}>
                Esta caja está conectada a la Semilla Madre y recibe catálogo automáticamente. Entra al punto de venta para facturar.
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem' }}>
                <a href="/stockdesk/app/" target="_top" className="btn btn--primary">
                  <Icon name="rocket" size={16} /> Abrir Caja / POS StockDesk
                </a>
                <Link to="/stockdesk" className="btn btn--ghost">
                  Volver
                </Link>
              </div>
            </article>
          </div>
        ) : (
          <div className="sd-dash">
            {/* Resumen superior limpio */}
            <section className="sd-dash__top card" aria-label="Resumen del negocio">
              <div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', alignItems: 'center', marginBottom: '0.35rem' }}>
                  <span className="badge badge--sd">
                    {STOCKDESK_TIERS[(access.stockdesk_plan as StockDeskTier) || 'esencial']?.label ?? 'Plan StockDesk'}
                  </span>
                  <span className="badge">
                    Equipos: {activeDevicesCount} / {maxDevices}
                  </span>
                  {(overview?.business_code || access.business_code) && (
                    <span className="badge" data-copiable="true">
                      Código negocio: {overview?.business_code || access.business_code}
                    </span>
                  )}
                  {access.days_remaining != null && (
                    <span className="badge">{access.days_remaining} días vigentes</span>
                  )}
                </div>
                <h1 style={{ margin: 0, fontSize: 'clamp(1.4rem, 2.5vw, 1.95rem)' }}>
                  {access.business_name || 'Tu negocio'}
                </h1>
              </div>

              <div className="sd-dash__top-actions">
                <button type="button" className="btn btn--ghost btn--small" onClick={() => void onRefreshCloud()} disabled={busy}>
                  <Icon name="refresh" size={15} /> Sincronizar vista
                </button>
                <a href="/stockdesk#descargas-stockdesk" className="btn btn--ghost btn--small">
                  Otras versiones
                </a>
                <a href="/stockdesk/app/" target="_top" className="btn btn--primary btn--small">
                  <Icon name="rocket" size={15} /> Abrir aplicación POS
                </a>
              </div>
            </section>

            {notice && (
              <p className={`portal-note ${notice.kind === 'ok' ? 'portal-note--ok' : 'portal-note--err'}`} role={notice.kind === 'err' ? 'alert' : 'status'}>
                {notice.text}
              </p>
            )}

            {/* Barra de herramientas del Dashboard */}
            <div className="seg sd-dash__tabs" role="tablist" aria-label="Herramientas administrativas de StockDesk">
              <button type="button" role="tab" aria-selected={activeTab === 'arbol'} className={`seg__btn${activeTab === 'arbol' ? ' is-on' : ''}`} onClick={() => setActiveTab('arbol')}>
                Árbol Madre-Hijos y Kardex
              </button>
              <button type="button" role="tab" aria-selected={activeTab === 'tokens'} className={`seg__btn${activeTab === 'tokens' ? ' is-on' : ''}`} onClick={() => setActiveTab('tokens')}>
                Tokens SDK ({tokens.length})
              </button>
              <button type="button" role="tab" aria-selected={activeTab === 'equipos'} className={`seg__btn${activeTab === 'equipos' ? ' is-on' : ''}`} onClick={() => setActiveTab('equipos')}>
                Equipos e instaladores ({activeDevicesCount})
              </button>
            </div>

            {activeTab === 'arbol' && (
              <div className="sd-tree-layout">
                {/* Lienzo interactivo del Árbol con Sogas */}
                <section className="card sd-tree-card" aria-label="Árbol visual Semilla Madre y dispositivos conectados">
                  <div className="sd-tree-card__head">
                    <div>
                      <h2 style={{ margin: 0, fontSize: '1.15rem' }}>Árbol de conexión · Semilla y Cajas</h2>
                      <p className="adm-small adm-muted" style={{ margin: '0.2rem 0 0' }}>
                        {wiringFromDeviceId
                          ? 'Haz clic en la Semilla Madre o en otro equipo para atar la soga.'
                          : 'Toca cualquier nodo para inspeccionarlo o usa "Atar soga" para enlazarlo con otro equipo.'}
                      </p>
                    </div>
                    {wiringFromDeviceId && (
                      <button type="button" className="btn btn--ghost btn--small" onClick={() => setWiringFromDeviceId(null)}>
                        Cancelar soga
                      </button>
                    )}
                  </div>

                  <div className="sd-tree-stage">
                    <svg className="sd-tree-svg" viewBox={`0 0 ${SVG_W} ${SVG_H}`} role="img" aria-label="Red en árbol de StockDesk">
                      <defs>
                        <radialGradient id="sdSeedGlow" cx="50%" cy="50%" r="50%">
                          <stop offset="0%" stopColor="#f97316" stopOpacity="0.45" />
                          <stop offset="100%" stopColor="#f97316" stopOpacity="0" />
                        </radialGradient>
                        <filter id="sdSoftShadow" x="-20%" y="-20%" width="140%" height="140%">
                          <feDropShadow dx="0" dy="6" stdDeviation="6" floodColor="#0f172a" floodOpacity="0.14" />
                        </filter>
                      </defs>

                      {/* Fondo guía sutil */}
                      <circle cx={SVG_W / 2} cy={368} r={96} fill="url(#sdSeedGlow)" />

                      {/* Sogas / Cuerdas conectando Padre -> Hijo */}
                      {tree.links.map((lk) => {
                        const dPath = bezierRopePath(lk.from, lk.to);
                        const isHi = selectedNodeId === lk.to.id || selectedNodeId === lk.from.id;
                        const mx = (lk.from.x + lk.to.x) / 2;
                        const my = (lk.from.y + lk.to.y) / 2;
                        return (
                          <g key={`rope-${lk.from.id}-${lk.to.id}`} className="sd-rope-group">
                            {/* Sombra/grosor de soga */}
                            <path
                              d={dPath}
                              fill="none"
                              stroke={lk.pending ? 'rgba(245, 158, 11, 0.25)' : isHi ? 'rgba(234, 88, 12, 0.35)' : 'rgba(234, 88, 12, 0.16)'}
                              strokeWidth={isHi ? 9 : 7}
                              strokeLinecap="round"
                            />
                            {/* Soga trenzada animada */}
                            <path
                              d={dPath}
                              fill="none"
                              stroke={lk.pending ? '#d97706' : '#ea580c'}
                              strokeWidth={isHi ? 3.5 : 2.6}
                              strokeDasharray={lk.pending ? '7 6' : '10 5'}
                              strokeLinecap="round"
                              className={lk.pending ? 'sd-rope-pending' : 'sd-rope-live'}
                            />
                            {lk.label && (
                              <g transform={`translate(${mx}, ${my})`}>
                                <rect x={-46} y={-11} width={92} height={22} rx={11} fill="#fff7ed" stroke="#fdba74" strokeWidth={1} />
                                <text x={0} y={4} textAnchor="middle" fontSize="10" fontWeight="700" fill="#9a3412">
                                  {lk.label.slice(0, 14)}
                                </text>
                              </g>
                            )}
                          </g>
                        );
                      })}

                      {/* Nodos (Semilla Madre abajo, Hijos arriba) */}
                      {tree.nodes.map((node) => {
                        const isSelected = selectedNodeId === node.id;
                        const isWiringTarget = Boolean(wiringFromDeviceId && node.kind !== 'token' && node.id !== wiringFromDeviceId);
                        if (node.kind === 'seed') {
                          return (
                            <g
                              key={node.id}
                              transform={`translate(${node.x}, ${node.y})`}
                              onClick={() => onNodeClick(node)}
                              style={{ cursor: 'pointer' }}
                              role="button"
                              aria-label={`Semilla Madre ${node.label}`}
                            >
                              <rect
                                x={-118}
                                y={-36}
                                width={236}
                                height={72}
                                rx={36}
                                fill="#ea580c"
                                stroke={isSelected || isWiringTarget ? '#0f172a' : '#fed7aa'}
                                strokeWidth={isSelected || isWiringTarget ? 3.5 : 2}
                                filter="url(#sdSoftShadow)"
                              />
                              <circle cx={-82} cy={0} r={20} fill="rgba(255,255,255,0.2)" />
                              <circle cx={-82} cy={0} r={8} fill="#ffffff" />
                              <text x={-52} y={-5} fontSize="13" fontWeight="800" fill="#ffffff">
                                {node.label.slice(0, 20)}
                              </text>
                              <text x={-52} y={13} fontSize="11" fontWeight="600" fill="#ffedd5">
                                Semilla Madre · {node.sublabel}
                              </text>
                            </g>
                          );
                        }

                        const isPending = node.status === 'pending';
                        return (
                          <g
                            key={node.id}
                            transform={`translate(${node.x}, ${node.y})`}
                            onClick={() => onNodeClick(node)}
                            style={{ cursor: 'pointer' }}
                            role="button"
                            aria-label={`${isPending ? 'Token pendiente' : 'Equipo'} ${node.label}`}
                          >
                            <rect
                              x={-84}
                              y={-30}
                              width={168}
                              height={60}
                              rx={16}
                              fill={isPending ? '#fffbeb' : '#ffffff'}
                              stroke={
                                wiringFromDeviceId === node.id
                                  ? '#0f172a'
                                  : isSelected
                                    ? '#ea580c'
                                    : isPending
                                      ? '#f59e0b'
                                      : '#cbd5e1'
                              }
                              strokeWidth={isSelected || wiringFromDeviceId === node.id ? 3 : 1.6}
                              strokeDasharray={isPending ? '5 4' : undefined}
                              filter="url(#sdSoftShadow)"
                            />
                            <circle cx={-62} cy={-8} r={6} fill={isPending ? '#f59e0b' : '#22c55e'} />
                            <text x={-48} y={-4} fontSize="12.5" fontWeight="800" fill="#0f172a">
                              {node.label.slice(0, 16)}
                            </text>
                            <text x={-48} y={13} fontSize="10.5" fontWeight="600" fill="#64748b">
                              {node.sublabel}
                            </text>
                          </g>
                        );
                      })}
                    </svg>
                  </div>

                  {/* Inspector y Control de Soga del nodo seleccionado */}
                  {selectedNode && (
                    <div className="sd-node-inspector">
                      {selectedNode.kind === 'seed' ? (
                        <div className="sd-node-inspector__row">
                          <div>
                            <span className="badge badge--sd">Semilla Madre</span>
                            <h3 style={{ margin: '0.35rem 0 0.15rem' }}>{selectedNode.label}</h3>
                            <p className="adm-small adm-muted" style={{ margin: 0 }}>
                              {snapshot?.updated_at
                                ? `Última nube: ${new Date(snapshot.updated_at).toLocaleString('es-CU')} · ${snapshot.products.length} productos`
                                : 'Abre el POS Web en este dispositivo para publicar tus productos en el árbol.'}
                            </p>
                          </div>
                          <button type="button" className="btn btn--primary btn--small" onClick={() => setActiveTab('tokens')}>
                            + Crear token hijo
                          </button>
                        </div>
                      ) : selectedNode.kind === 'token' && selectedNode.token ? (
                        <div className="sd-node-inspector__row">
                          <div>
                            <span className="badge">Token pendiente</span>
                            <h3 style={{ margin: '0.35rem 0 0.15rem' }}>{selectedNode.token.label}</h3>
                            <div className="sd-token-secret">
                              <code data-copiable="true">
                                {revealedTokens[selectedNode.token.id] ? selectedNode.token.token_code : maskStockDeskToken(selectedNode.token.token_code)}
                              </code>
                              <button
                                type="button"
                                className="sd-icon-btn"
                                aria-label={revealedTokens[selectedNode.token.id] ? 'Ocultar token completo' : 'Ver token completo'}
                                onClick={() => onToggleReveal(selectedNode.token!.id)}
                              >
                                <Icon name={revealedTokens[selectedNode.token.id] ? 'eyeOff' : 'eye'} size={15} />
                              </button>
                              <button
                                type="button"
                                className="btn btn--ghost btn--small"
                                onClick={() => void onCopyValue(selectedNode.token!.id, selectedNode.token!.token_code)}
                              >
                                <Icon name={copiedId === selectedNode.token.id ? 'check' : 'copy'} size={14} />{' '}
                                {copiedId === selectedNode.token.id ? 'Copiado' : 'Copiar'}
                              </button>
                            </div>
                          </div>
                        </div>
                      ) : selectedNode.device ? (
                        <div style={{ display: 'grid', gap: '0.75rem' }}>
                          <div className="sd-node-inspector__row">
                            <div>
                              <span className="badge badge--sd">{selectedNode.device.platform}</span>
                              <h3 style={{ margin: '0.3rem 0 0.1rem' }}>{selectedNode.device.device_name}</h3>
                              <p className="adm-small adm-muted" style={{ margin: 0 }}>
                                Última actividad: {new Date(selectedNode.device.last_seen_at).toLocaleString('es-CU')}
                              </p>
                            </div>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
                              <button
                                type="button"
                                className="btn btn--primary btn--small"
                                onClick={() => setWiringFromDeviceId(selectedNode.device!.id)}
                              >
                                <Icon name="link" size={14} /> Atar soga en árbol
                              </button>
                              <button
                                type="button"
                                className="btn btn--ghost btn--small"
                                onClick={() => void onRevokeDevice(selectedNode.device!.id)}
                                disabled={busy}
                              >
                                Desvincular
                              </button>
                            </div>
                          </div>

                          <div className="sd-rope-form">
                            <label className="field">
                              <span>Conectar soga hacia</span>
                              <select value={ropeTargetParentId} onChange={(e) => setRopeTargetParentId(e.target.value)}>
                                <option value="">Semilla Madre ({access.business_name || 'Raíz'})</option>
                                {devices
                                  .filter((d) => !d.revoked_at && d.id !== selectedNode.device!.id)
                                  .map((d) => (
                                    <option key={d.id} value={d.id}>
                                      Rama: {d.device_name}
                                    </option>
                                  ))}
                              </select>
                            </label>
                            <label className="field">
                              <span>Etiqueta de soga (opcional)</span>
                              <input
                                value={ropeLabelInput}
                                onChange={(e) => setRopeLabelInput(e.target.value)}
                                placeholder="Ej: Mostrador, Almacén"
                                maxLength={40}
                              />
                            </label>
                            <button
                              type="button"
                              className="btn btn--ghost btn--small"
                              disabled={busy}
                              onClick={() => void onSaveRopeLink(selectedNode.device!.id, ropeTargetParentId || null, ropeLabelInput)}
                            >
                              Guardar soga
                            </button>
                          </div>
                        </div>
                      ) : null}
                    </div>
                  )}
                </section>

                {/* Panel Kardex en Vivo */}
                <section className="card sd-kardex-card" aria-label="Kardex y movimientos sincronizados">
                  <div className="sd-kardex-card__head">
                    <div>
                      <h2 style={{ margin: 0, fontSize: '1.15rem' }}>Kardex en vivo</h2>
                      <p className="adm-small adm-muted" style={{ margin: '0.15rem 0 0' }}>
                        Datos sincronizados de tu negocio en la nube
                      </p>
                    </div>
                    <div className="seg" role="tablist" aria-label="Vistas del Kardex">
                      <button type="button" role="tab" aria-selected={kardexTab === 'kardex'} className={`seg__btn${kardexTab === 'kardex' ? ' is-on' : ''}`} onClick={() => setKardexTab('kardex')}>
                        Kardex ({snapshot?.kardex.length ?? 0})
                      </button>
                      <button type="button" role="tab" aria-selected={kardexTab === 'ventas'} className={`seg__btn${kardexTab === 'ventas' ? ' is-on' : ''}`} onClick={() => setKardexTab('ventas')}>
                        Ventas ({snapshot?.sales.length ?? 0})
                      </button>
                      <button type="button" role="tab" aria-selected={kardexTab === 'productos'} className={`seg__btn${kardexTab === 'productos' ? ' is-on' : ''}`} onClick={() => setKardexTab('productos')}>
                        Productos ({snapshot?.products.length ?? 0})
                      </button>
                    </div>
                  </div>

                  {!snapshot || snapshot.empty ? (
                    <div className="sd-kardex-empty">
                      <p className="adm-small adm-muted" style={{ margin: 0 }}>
                        Aún no hay productos o movimientos en la nube. Abre el <strong>POS Web</strong> en tu dispositivo Madre para publicar el catálogo al árbol.
                      </p>
                      <a href="/stockdesk/app/" target="_top" className="btn btn--primary btn--small">
                        Abrir POS Madre
                      </a>
                    </div>
                  ) : kardexTab === 'kardex' ? (
                    <ul className="sd-kardex-list">
                      {snapshot.kardex.slice().reverse().slice(0, 12).map((k, i) => (
                        <li key={`${k.id ?? i}`}>
                          <div>
                            <strong>{k.productName || 'Producto'}</strong>
                            <div className="adm-small adm-muted">{k.reason || 'Movimiento'} · Saldo: {k.balance ?? 0}</div>
                          </div>
                          <span className={`badge${k.type === 'entrada' ? ' badge--sd' : ''}`}>
                            {k.type === 'entrada' ? `+${k.quantity ?? 0}` : `-${k.quantity ?? 0}`}
                          </span>
                        </li>
                      ))}
                      {snapshot.kardex.length === 0 && <li className="adm-small adm-muted">Sin movimientos registrados aún.</li>}
                    </ul>
                  ) : kardexTab === 'ventas' ? (
                    <ul className="sd-kardex-list">
                      {snapshot.sales.slice().reverse().slice(0, 12).map((s, i) => (
                        <li key={`${s.id ?? i}`}>
                          <div>
                            <strong>Venta #{String(s.id ?? i + 1).slice(-6)} · {s.customer || 'Cliente'}</strong>
                            <div className="adm-small adm-muted">
                              Origen: {s.syncedFromDevice || s.deviceLabel || 'Madre'} · {s.date ? new Date(s.date).toLocaleString('es-CU') : ''}
                            </div>
                          </div>
                          <span className="badge badge--sd">${Number(s.total ?? 0).toFixed(2)}</span>
                        </li>
                      ))}
                      {snapshot.sales.length === 0 && <li className="adm-small adm-muted">Sin ventas sincronizadas aún.</li>}
                    </ul>
                  ) : (
                    <ul className="sd-kardex-list">
                      {snapshot.products.slice(0, 15).map((p, i) => (
                        <li key={`${p.id ?? i}`}>
                          <div>
                            <strong>{p.name || 'Producto'}</strong>
                            <div className="adm-small adm-muted">{p.category || 'General'}{p.sku ? ` · ${p.sku}` : ''}</div>
                          </div>
                          <span className="badge">Stock: {p.stock ?? 0} · ${Number(p.price ?? 0).toFixed(2)}</span>
                        </li>
                      ))}
                      {snapshot.products.length === 0 && <li className="adm-small adm-muted">Catálogo vacío.</li>}
                    </ul>
                  )}
                </section>
              </div>
            )}

            {activeTab === 'tokens' && (
              <section className="card" style={{ padding: '1.35rem', display: 'grid', gap: '1rem' }} aria-label="Bóveda de Tokens SDK">
                <div>
                  <h2 style={{ margin: 0, fontSize: '1.2rem' }}>Generar y gestionar Tokens SDK</h2>
                  <p className="adm-small adm-muted" style={{ margin: '0.2rem 0 0' }}>
                    Los tokens aparecen ocultos por seguridad. Usa el botón de ojo para ver el código completo o cópialo directamente.
                  </p>
                </div>

                <form onSubmit={(e) => void onIssueToken(e)} className="sd-token-form">
                  <input
                    value={tokenLabel}
                    onChange={(e) => setTokenLabel(e.target.value)}
                    placeholder="Nombre de caja o equipo (Ej: Caja 2)"
                    maxLength={60}
                    required
                  />
                  <select value={tokenPlatform} onChange={(e) => setTokenPlatform(e.target.value as 'any' | 'android' | 'windows' | 'web')}>
                    <option value="any">Cualquier plataforma</option>
                    <option value="android">Android</option>
                    <option value="windows">Windows</option>
                    <option value="web">Web / PWA</option>
                  </select>
                  <button type="submit" className="btn btn--primary btn--small" disabled={busy}>
                    {busy ? 'Generando…' : 'Generar Token SDK'}
                  </button>
                </form>

                {tokens.length === 0 ? (
                  <p className="adm-small adm-muted" style={{ margin: 0 }}>Todavía no has generado tokens para cajas adicionales.</p>
                ) : (
                  <ul className="sd-token-list">
                    {tokens.map((t) => {
                      const isShown = Boolean(revealedTokens[t.id]);
                      const displayCode = isShown ? t.token_code : maskStockDeskToken(t.token_code);
                      const statusLabel = t.revoked_at ? 'Revocado' : t.used_at ? 'Activado' : 'Disponible';
                      return (
                        <li key={t.id}>
                          <div style={{ display: 'grid', gap: '0.2rem' }}>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', alignItems: 'center' }}>
                              <strong>{t.label}</strong>
                              <span className={`badge${statusLabel === 'Disponible' ? ' badge--sd' : ''}`}>{statusLabel}</span>
                              <span className="adm-small adm-muted">{t.platform_hint}</span>
                            </div>
                            <div className="sd-token-secret">
                              <code data-copiable="true">{displayCode}</code>
                              <button
                                type="button"
                                className="sd-icon-btn"
                                aria-label={isShown ? `Ocultar token de ${t.label}` : `Ver token completo de ${t.label}`}
                                title={isShown ? 'Ocultar token' : 'Ver token completo'}
                                onClick={() => onToggleReveal(t.id)}
                              >
                                <Icon name={isShown ? 'eyeOff' : 'eye'} size={15} />
                              </button>
                            </div>
                          </div>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                            {!t.revoked_at && (
                              <button
                                type="button"
                                className="btn btn--ghost btn--small"
                                onClick={() => void onCopyValue(t.id, t.token_code)}
                              >
                                <Icon name={copiedId === t.id ? 'check' : 'copy'} size={14} />{' '}
                                {copiedId === t.id ? 'Copiado' : 'Copiar'}
                              </button>
                            )}
                            {!t.revoked_at && Boolean(t.used_at || t.status === 'activated') && (
                              <button
                                type="button"
                                className="btn btn--ghost btn--small"
                                onClick={() => void onToggleTokenRelink(t.id, !t.relink_allowed)}
                                disabled={busy}
                                title="Autoriza o bloquea re-vincular esta misma caja sin ocupar un nuevo cupo"
                              >
                                {t.relink_allowed ? 'Re-enlace activo' : 'Autorizar re-enlace'}
                              </button>
                            )}
                            {!t.revoked_at && (
                              <button type="button" className="btn btn--ghost btn--small" onClick={() => void onRevokeToken(t.id)} disabled={busy}>
                                Revocar
                              </button>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            )}

            {activeTab === 'equipos' && (
              <div style={{ display: 'grid', gap: '1.25rem' }}>
                <section className="card" style={{ padding: '1.35rem', display: 'grid', gap: '0.85rem' }}>
                  <h2 style={{ margin: 0, fontSize: '1.15rem' }}>Equipos conectados ({activeDevicesCount} / {maxDevices})</h2>
                  {devices.length === 0 ? (
                    <p className="adm-small adm-muted" style={{ margin: 0 }}>Ningún equipo hijo vinculado todavía.</p>
                  ) : (
                    <ul className="sd-token-list">
                      {devices.filter((d) => !d.revoked_at).map((d) => (
                        <li key={d.id}>
                          <div>
                            <strong>{d.device_name}</strong>{' '}
                            <span className="badge">{d.platform}</span>{' '}
                            <span className="adm-small adm-muted">· {d.is_owner_account ? 'Titular' : 'Token SDK'}</span>
                          </div>
                          <button type="button" className="btn btn--ghost btn--small" onClick={() => void onRevokeDevice(d.id)} disabled={busy}>
                            Desvincular
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                <section className="sd-dl-grid" aria-label="Descargas rápidas">
                  {STOCKDESK_DEVICE_BUILDS.map((b) => {
                    const detected = detectClientPlatform();
                    const isRec = b.id === detected.platform;
                    return (
                      <article key={b.id} className={`card sd-dl-card${isRec ? ' is-recommended' : ''}`}>
                        <div className="sd-dl-card__head">
                          <strong>{b.platform}</strong>
                          <span className="badge">{isRec ? `Recomendado · ${b.badge}` : b.badge}</span>
                        </div>
                        <h3>{b.title}</h3>
                        <p className="adm-small adm-muted" style={{ margin: 0 }}>{b.subtitle}</p>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                          {b.url && b.fileName ? (
                            <a className="btn btn--primary btn--small" href={b.url} download={b.fileName}>
                              {b.actionLabel}
                            </a>
                          ) : b.url ? (
                            <a className="btn btn--primary btn--small" href={b.url} target="_top">
                              {b.actionLabel}
                            </a>
                          ) : null}
                          {b.portableUrl && (
                            <a className="btn btn--ghost btn--small" href={b.portableUrl} download={b.portableFileName}>
                              Versión portátil (.zip)
                            </a>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </section>
              </div>
            )}
          </div>
        )}
      </main>

      <footer className="sd-footer">
        <div className="container sd-footer__inner">
          <span>StockDesk Dashboard · Gestión de dispositivos, tokens y Kardex</span>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.85rem', alignItems: 'center' }}>
            <ControlMapButton onClick={() => setCtrlOpen(true)} shortcut={dashControls.find((c) => c.id === 'sdkdash.map')?.keyCombo || 'Alt+M'} label="Controles" />
            <Link to="/stockdesk">Página StockDesk</Link>
            <Link to="/">Studio Lexair</Link>
          </div>
        </div>
      </footer>
      <ControlMapModal open={ctrlOpen} onClose={() => setCtrlOpen(false)} scopeTitle="StockDesk Panel" initialTab={ctrlTab} controls={dashControls} />
    </div>
  );
}
