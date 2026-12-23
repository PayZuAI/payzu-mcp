#!/usr/bin/env node
import { smokeHosted } from './smoke-hosted.mjs';

const bearer = (key) => ({ fields: { token: `fixture-${key}` }, authorization: `Bearer fixture-${key}` });

await smokeHosted({
  env: (api) => ({
    PAYZU_PIX_API_URL: api('pix'),
    PAYZU_GATEWAY_API_URL: api('gateway'),
    PAYZU_EXCHANGE_API_URL: api('exchange'),
    PAYZU_HUB_API_URL: api('hub'),
    PAYZU_ONBOARDING_API_URL: api('onboarding'),
  }),
  products: [
    {
      key: 'pix', prefix: '', account: '/user', probe: 'account_balance', count: 46, ...bearer('pix'),
      permission: 'Criar e consultar cobranças Pix',
      localOnly: ['withdraw_create', 'withdraw_by_qr', 'internal_transfer_create', 'refund_create'],
    },
    {
      key: 'gateway', prefix: '/gateway', account: '/v2/account', probe: 'account_get', count: 61, ...bearer('gateway'),
      permission: 'Criar e consultar faturas, links, planos e assinaturas',
      localOnly: ['invoices_refund', 'disputes_accept'],
    },
    {
      key: 'exchange', prefix: '/exchange', account: '/v1/api-key', probe: 'balances_get', count: 13, ...bearer('exchange'),
      permission: 'Cotar compras e saques de USDT',
      localOnly: ['buys_create', 'withdrawals_create', 'wallets_create'],
    },
    {
      key: 'hub', prefix: '/hub', account: '/transactions/account', probe: 'account_balance', count: 38,
      fields: { account_client_id: 'fixture-id', account_client_secret: 'fixture-secret' },
      authorization: `Basic ${btoa('fixture-id:fixture-secret')}`,
      permission: 'Ver saldo, extrato, saques, depósitos e transferências',
      localOnly: ['charges_refund', 'deposits_refund', 'withdrawals_create', 'pix_pay_qr', 'transfers_create'],
    },
    {
      key: 'onboarding', prefix: '/onboarding', account: '/v1/settings/embed', probe: 'domain_settings_get', count: 15, ...bearer('onboarding'),
      permission: 'Criar, consultar e cancelar propostas de abertura de conta',
      localOnly: [],
    },
  ],
});
