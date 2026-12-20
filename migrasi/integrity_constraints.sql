-- MES RSV Helmet: database integrity constraints
-- Apply after creating the Prisma tables.
-- Review the generated table/column names before applying to a non-empty database.

ALTER TABLE production_transactions
  ADD CONSTRAINT ck_prod_tx_quantities_nonnegative
  CHECK (qty_input >= 0 AND qty_ok >= 0 AND qty_repair >= 0
     AND qty_rework >= 0 AND qty_reject >= 0),
  ADD CONSTRAINT ck_prod_tx_quantity_balance
  CHECK (qty_input = qty_ok + qty_repair + qty_rework + qty_reject);

ALTER TABLE production_results
  ADD CONSTRAINT ck_production_results_quantity
  CHECK (quantity >= 0);

ALTER TABLE process_movements
  ADD CONSTRAINT ck_process_movements_quantity
  CHECK (quantity > 0),
  ADD CONSTRAINT ck_process_movements_one_source
  CHECK (num_nonnulls(production_transaction_id, qc_transaction_id, stock_allocation_id) = 1),
  ADD CONSTRAINT ck_process_movements_different_process
  CHECK (from_process_id <> to_process_id);

ALTER TABLE qc_transactions
  ADD CONSTRAINT ck_qc_quantities_nonnegative
  CHECK (qty_check >= 0 AND qty_pass >= 0 AND qty_repair >= 0
     AND qty_rework >= 0 AND qty_reject >= 0),
  ADD CONSTRAINT ck_qc_quantity_balance
  CHECK (qty_check = qty_pass + qty_repair + qty_rework + qty_reject),
  ADD CONSTRAINT ck_qc_one_reference
  CHECK (num_nonnulls(reference_production_id, reference_movement_id) = 1);

ALTER TABLE qc_defects
  ADD CONSTRAINT ck_qc_defects_quantity
  CHECK (quantity > 0);

ALTER TABLE shared_stock_lots
  ADD CONSTRAINT ck_shared_stock_lot_quantities
  CHECK (qty_produced >= 0 AND qty_available >= 0 AND qty_available <= qty_produced);

ALTER TABLE shared_stock_transactions
  ADD CONSTRAINT ck_shared_stock_transaction_quantity
  CHECK (quantity > 0);

ALTER TABLE shared_stock_allocations
  ADD CONSTRAINT ck_shared_stock_allocation_quantity
  CHECK (quantity > 0);

ALTER TABLE wip_balances
  ADD CONSTRAINT ck_wip_balance_quantity
  CHECK (quantity >= 0);

ALTER TABLE inventory_ledger
  ADD CONSTRAINT ck_inventory_ledger_quantity
  CHECK (quantity > 0),
  ADD CONSTRAINT ck_inventory_ledger_one_reference
  CHECK (num_nonnulls(production_transaction_id, process_movement_id,
                      shared_stock_transaction_id, shipment_transaction_id) = 1);

ALTER TABLE finished_goods
  ADD CONSTRAINT ck_finished_goods_quantity
  CHECK (qty_produced > 0);

ALTER TABLE shipment_transactions
  ADD CONSTRAINT ck_shipment_quantity
  CHECK (quantity > 0);

ALTER TABLE production_orders
  ADD CONSTRAINT ck_production_order_target
  CHECK (target_qty > 0);

ALTER TABLE production_schedules
  ADD CONSTRAINT ck_schedule_planned_quantity
  CHECK (planned_qty >= 0),
  ADD CONSTRAINT ck_schedule_date_range
  CHECK (planned_end IS NULL OR planned_start IS NULL OR planned_end >= planned_start);

ALTER TABLE process_capacities
  ADD CONSTRAINT ck_capacity_nonnegative
  CHECK (
    (worker_count IS NULL OR worker_count >= 0) AND
    (cycle_time_minutes IS NULL OR cycle_time_minutes >= 0) AND
    (downtime_minutes IS NULL OR downtime_minutes >= 0) AND
    (reject_rate IS NULL OR (reject_rate >= 0 AND reject_rate <= 1)) AND
    (waiting_hours IS NULL OR waiting_hours >= 0) AND
    (manual_capacity IS NULL OR manual_capacity >= 0) AND
    (capacity_per_day IS NULL OR capacity_per_day >= 0)
  ),
  ADD CONSTRAINT ck_capacity_date_range
  CHECK (effective_until IS NULL OR effective_until >= effective_from);

ALTER TABLE daily_production_observations
  ADD CONSTRAINT ck_daily_observation_quantities
  CHECK (qty_processed >= 0 AND qty_ok >= 0 AND qty_ok <= qty_processed);

ALTER TABLE downtime_records
  ADD CONSTRAINT ck_downtime_duration
  CHECK (duration_minutes IS NULL OR duration_minutes >= 0),
  ADD CONSTRAINT ck_downtime_time_range
  CHECK (ended_at IS NULL OR ended_at >= started_at);

-- Prevent duplicate FG lots for the same QC result (also enforced by Prisma unique).
-- A QC2 pass -> Finished Goods operation must be performed in one backend DB transaction.
-- The service must additionally verify that the referenced QC process is P07 and qty_produced = qty_pass.

-- Prevent cumulative active shipment quantity from exceeding the FG lot quantity.
-- Enforce this in a transaction with SELECT ... FOR UPDATE on the finished_goods row.
-- A simple CHECK cannot validate an aggregate across multiple shipment rows.

-- Prevent shared-stock over-allocation and WIP source-balance underflow.
-- Enforce both in transactional service logic using row locks and atomic updates.

-- Append-only audit log: application DB role should not receive UPDATE or DELETE privileges.
-- Example (replace mes_app with the actual application role):
-- REVOKE UPDATE, DELETE ON audit_logs FROM mes_app;
