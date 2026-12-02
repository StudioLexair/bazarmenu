// Isolated end-to-end test against a throwaway local Supabase stack (GoTrue + PostgREST + Edge Runtime + Mailpit)
// started inside GitHub Actions. Never points at production: the script refuses non-local URLs.
//
// Proves with the real services what the SQL harness can only emulate:
//   real GoTrue sign-up with mandatory e-mail verification, real JWTs, the bazar-merchant Edge Function,
//   atomic/idempotent provisioning, RLS between two real accounts, paid changes, thumbnails and public orders.
//
// Env (from `supabase status -o env`): API_URL, ANON_KEY, SERVICE_ROLE_KEY, INBUCKET_URL (Mailpit).
import assert from 'node:assert/strict';
// Real decodable 1x1 PNG: the app correctly replaces undecodable images with its placeholder.
const VALID_THUMB = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

const API = process.env.API_URL ?? '';
const ANON = process.env.ANON_KEY ?? '';
const SERVICE = process.env.SERVICE_ROLE_KEY ?? '';
const MAIL = process.env.INBUCKET_URL || process.env.MAILPIT_URL || process.env.LOCAL_SMTP_URL || '';
for (const [name, url] of [['API_URL', API], ['INBUCKET_URL', MAIL]]) {
  assert.match(url, /^http:\/\/(127\.0\.0\.1|localhost):\d+$/, `${name} must be a local URL (never production)`);
}
assert.ok(ANON && SERVICE, 'local keys missing');

const FN = `${API}/functions/v1/bazar-merchant`;
const ORIGIN = 'http://localhost:4173';
const LEGAL = { terms_version: '2026-12-01', privacy_version: '2026-12-01' };
const run = Date.now().toString(36);
const results = [];
const pass = (id, text) => { results.push(id); console.log(`PASS ${id} ${text}`); };
const anonOpts = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
const service = createClient(API, SERVICE, anonOpts);

async function edge(action, body, { jwt = ANON, ip = `198.51.100.${Math.floor(Math.random() * 200) + 1}` } = {}) {
  // Every request forges all three client-address headers with a fresh value (C5); only the gateway-set one may count.
  const res = await fetch(`${FN}?action=${action}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', apikey: ANON, authorization: `Bearer ${jwt}`, origin: ORIGIN,
      'x-forwarded-for': ip, 'x-real-ip': ip, 'cf-connecting-ip': ip },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let json = {};
  try { json = JSON.parse(text); } catch { json = { raw: text.slice(0, 200) }; }
  return { status: res.status, json };
}

async function waitForMail(to, timeoutMs = 30000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const res = await fetch(`${MAIL}/api/v1/search?query=${encodeURIComponent(`to:${to}`)}`);
    if (res.ok) {
      const { messages = [] } = await res.json();
      if (messages.length) {
        const msg = await (await fetch(`${MAIL}/api/v1/message/${messages[0].ID}`)).json();
        return { count: messages.length, text: `${msg.Text ?? ''}\n${msg.HTML ?? ''}` };
      }
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  return null;
}

async function mailCount(to) {
  const res = await fetch(`${MAIL}/api/v1/search?query=${encodeURIComponent(`to:${to}`)}`);
  return res.ok ? ((await res.json()).messages ?? []).length : -1;
}

async function signupAndVerify(email, password) {
  const signup = await edge('signup', { email, password, name: 'Dueña E2E', phone: '+53 5555 0000', ...LEGAL, elapsed_ms: 6000, website: '' });
  assert.equal(signup.status, 200, JSON.stringify(signup.json));
  const client = createClient(API, ANON, anonOpts);
  const early = await client.auth.signInWithPassword({ email, password });
  assert.ok(early.error && !early.data.session, 'login must be refused before e-mail verification');
  assert.match(early.error.message, /confirm/i);
  const mail = await waitForMail(email);
  assert.ok(mail, 'verification e-mail not delivered to Mailpit');
  const link = mail.text.match(/https?:\/\/[^\s"'<>]+\/auth\/v1\/verify\?[^\s"'<>]+/)?.[0]?.replaceAll('&amp;', '&');
  assert.ok(link, 'verification link missing in e-mail');
  const verify = await fetch(link, { redirect: 'manual' });
  assert.ok([302, 303].includes(verify.status), `verify returned ${verify.status}`);
  const login = await client.auth.signInWithPassword({ email, password });
  assert.ifError(login.error);
  assert.ok(login.data.session?.access_token);
  return { client, jwt: login.data.session.access_token, userId: login.data.user.id, unverifiedLoginError: early.error.message };
}

try {
  // ---------------------------------------------------------------- E2E-01 sign-up requires a verified e-mail
  const emailA = `owner-a-${run}@e2e.test`;
  const emailB = `owner-b-${run}@e2e.test`;
  const password = `E2e-${run}-Clave!`;
  const A = await signupAndVerify(emailA, password);
  const B = await signupAndVerify(emailB, password);
  pass('E2E-01', `GoTrue: sign-up opens no session, login refused before verification ("${A.unverifiedLoginError}"), verification link e-mailed and accepted`);

  // ---------------------------------------------------------------- E2E-02 anti-abuse: honeypot, enumeration, throttle
  const botEmail = `bot-${run}@e2e.test`;
  const bot = await edge('signup', { email: botEmail, password, ...LEGAL, elapsed_ms: 6000, website: 'http://spam.example' });
  assert.equal(bot.status, 200);
  const again = await edge('signup', { email: emailA, password, ...LEGAL, elapsed_ms: 6000, website: '' });
  assert.equal(again.status, 200);
  assert.equal(again.json.message, bot.json.message, 'existing account and bot must get the same answer as a new e-mail');
  await new Promise((r) => setTimeout(r, 1500));
  assert.equal(await mailCount(botEmail), 0, 'honeypot submission must not send e-mail');
  const { data: users } = await service.auth.admin.listUsers({ perPage: 200 });
  assert.ok(!users.users.some((u) => u.email === botEmail), 'honeypot submission must not create a GoTrue user');
  const stale = await edge('signup', { email: `stale-${run}@e2e.test`, password, terms_version: '2020-01-01', privacy_version: '2020-01-01', elapsed_ms: 6000 });
  assert.equal(stale.status, 409);
  // Throttled attempts so far from this runner: sign-up A, sign-up B, bot, repeated A (the stale one is rejected
  // before the throttle). The gateway sets x-real-ip, so spoofed X-Forwarded-For, X-Real-IP and CF-Connecting-IP
  // values (different on every request) must not reset the count.
  const statuses = [];
  for (let i = 0; i < 2; i += 1) {
    statuses.push((await edge('signup', { email: `throttle-${i}-${run}@e2e.test`, password, ...LEGAL, elapsed_ms: 6000, website: 'x' }, { ip: `203.0.113.${i + 10}` })).status);
  }
  assert.deepEqual(statuses, [200, 429]);
  pass('E2E-02', 'Edge: honeypot creates no user and sends no mail; identical answer for existing e-mail; stale legal version 409; 6th attempt per IP/hour 429 even with different spoofed X-Forwarded-For, X-Real-IP and CF-Connecting-IP');

  // ---------------------------------------------------------------- E2E-03 atomic idempotent provisioning via Edge + real JWT
  const requestId = randomUUID();
  const draft = { name: `Tienda E2E ${run}`, phone: '+53 5555 1234', category: 'Moda', description: 'Prueba aislada' };
  const noJwt = await edge('create_business', { request_id: requestId, payload: draft, ...LEGAL });
  assert.equal(noJwt.status, 401);
  const forged = await edge('create_business', { request_id: requestId, payload: draft, ...LEGAL }, { jwt: `${A.jwt.slice(0, -4)}AAAA` });
  assert.equal(forged.status, 401);
  const created = await edge('create_business', { request_id: requestId, payload: { ...draft, baz_credits: 999999 }, ...LEGAL }, { jwt: A.jwt });
  assert.equal(created.status, 201, JSON.stringify(created.json));
  const biz = created.json.business;
  assert.equal(biz.welcome_bonus, true);
  assert.equal(Number(biz.baz_credits), 7000);
  assert.equal(Number(biz.bazr_credits), 700);
  assert.equal(biz.owner_id, A.userId);
  const replay = await edge('create_business', { request_id: requestId, payload: { name: 'Otro nombre', phone: '+53 5555 1234' }, ...LEGAL }, { jwt: A.jwt });
  assert.equal(replay.status, 200);
  assert.equal(replay.json.business.id, biz.id);
  assert.equal(replay.json.business.welcome_bonus, true);
  const second = await edge('create_business', { request_id: randomUUID(), payload: { name: `Segunda ${run}`, phone: '+53 5555 1234' }, ...LEGAL }, { jwt: A.jwt });
  assert.equal(second.status, 201);
  assert.equal(second.json.business.welcome_bonus, false);
  assert.equal(Number(second.json.business.baz_credits), 0);
  const { count: owned } = await A.client.from('bazar_businesses').select('id', { count: 'exact', head: true }).eq('owner_id', A.userId);
  assert.equal(owned, 2);
  pass('E2E-03', 'Edge + real JWT: no/forged JWT 401; provisioning 201 with 700 BAZR + 7000 BAZ (client balance ignored); replay 200 same business; second business without bonus');

  // ---------------------------------------------------------------- E2E-04 RLS between two real accounts and anon
  const bPeek = await B.client.from('bazar_businesses').select('id,billing_json,baz_credits').eq('id', biz.id);
  assert.equal((bPeek.data ?? []).length, 0, 'owner B must not read owner A private row');
  const bPaid = await B.client.rpc('bazar_apply_paid_changes', { p_business_id: biz.id, p_action: 'agent_style', p_operation_id: randomUUID(), p_changes: { business: { store_style: 'temu' } }, p_note: 'ataque' });
  assert.equal(bPaid.error?.code, '42501');
  const anon = createClient(API, ANON, anonOpts);
  const anonPeek = await anon.from('bazar_businesses').select('id').eq('id', biz.id);
  assert.equal((anonPeek.data ?? []).length, 0);
  const pub = await anon.from('bazar_public_businesses').select('*').eq('id', biz.id);
  assert.equal(pub.data?.length, 1);
  for (const secret of ['owner_id', 'billing_json', 'baz_credits', 'bazr_credits', 'contact_email']) assert.ok(!(secret in pub.data[0]), `public view leaks ${secret}`);
  pass('E2E-04', 'RLS with real JWTs: owner B cannot read or charge owner A; anon reads only the allowlisted public view');

  // ---------------------------------------------------------------- E2E-05 paid change: one debit, replay, products
  const opId = randomUUID();
  const image = `data:image/png;base64,${'iVBORw0KGgo'.repeat(40)}`;
  const changes = { products: [{ set: { title: 'Gorra E2E', price_cup: 250, stock_qty: 3, image_url: image, active: true } }] };
  const paid = await A.client.rpc('bazar_apply_paid_changes', { p_business_id: biz.id, p_action: 'save_product', p_operation_id: opId, p_changes: changes, p_note: 'e2e' });
  assert.ifError(paid.error);
  const paidAgain = await A.client.rpc('bazar_apply_paid_changes', { p_business_id: biz.id, p_action: 'save_product', p_operation_id: opId, p_changes: changes, p_note: 'e2e' });
  assert.ifError(paidAgain.error);
  assert.equal(paidAgain.data.replayed, true);
  const { data: wallet } = await A.client.from('bazar_businesses').select('baz_credits').eq('id', biz.id).single();
  assert.equal(Number(wallet.baz_credits), 7000 - 10);
  const productId = paid.data.result.created_product_ids[0];
  assert.ok(productId);
  pass('E2E-05', 'paid save_product with real JWT: one 10 BAZ debit, same-id retry replayed without a second charge');

  // ---------------------------------------------------------------- E2E-06 thumbnails and list columns
  const thumb = await A.client.rpc('bazar_set_product_thumbs', { p_business_id: biz.id, p_items: [{ id: productId, thumb_url: VALID_THUMB }] });
  assert.ifError(thumb.error);
  assert.equal(thumb.data, 1);
  const list = await anon.from('bazar_products').select('id,thumb_url,has_image').eq('business_id', biz.id);
  assert.deepEqual(list.data, [{ id: productId, thumb_url: VALID_THUMB, has_image: true }]);
  const { data: walletAfterThumb } = await A.client.from('bazar_businesses').select('baz_credits').eq('id', biz.id).single();
  assert.equal(Number(walletAfterThumb.baz_credits), 7000 - 10);
  pass('E2E-06', 'thumbnail stored for free by the owner; anon list reads thumb_url/has_image only');

  // ---------------------------------------------------------------- E2E-07 public order: server prices, idempotent, stock
  const orderReq = randomUUID();
  const orderArgs = {
    p_business_id: biz.id, p_customer_name: 'Cliente E2E', p_customer_phone: '+53 5555 9999', p_fulfillment: 'recogida',
    p_delivery_address: '', p_notes: '', p_items: [{ productId, qty: 2, priceCup: 1 }], p_request_id: orderReq,
  };
  const order = await anon.rpc('bazar_place_order', orderArgs);
  assert.ifError(order.error);
  assert.equal(Number(order.data.total_cup), 500, 'server price must be used, not the client price');
  const orderAgain = await anon.rpc('bazar_place_order', orderArgs);
  assert.equal(orderAgain.data.order_id, order.data.order_id);
  assert.equal(orderAgain.data.replayed, true);
  const tooMany = await anon.rpc('bazar_place_order', { ...orderArgs, p_items: [{ productId, qty: 2 }], p_request_id: randomUUID() });
  assert.equal(tooMany.error?.code, '22023');
  const { data: stock } = await A.client.from('bazar_products').select('stock_qty').eq('id', productId).single();
  assert.equal(stock.stock_qty, 1);
  pass('E2E-07', 'anon order: server total 500 CUP (client price ignored), replay returns the same order, overselling rejected, stock 3 -> 1');

  console.log(JSON.stringify({ ok: true, passed: results, businessSlug: biz.slug, productId }));
} catch (error) {
  console.error('FAIL', error instanceof Error ? error.stack : error);
  process.exitCode = 1;
}
