-- Migration 0001_offline_sync.sql — Suporte a sincronização idempotente de vendas offline

ALTER TABLE vendas
  ADD COLUMN client_sale_id VARCHAR(64) NULL AFTER numero_venda,
  ADD UNIQUE KEY uq_vendas_client_sale_id (client_sale_id);
