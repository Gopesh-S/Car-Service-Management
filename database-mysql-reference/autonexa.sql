SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE DATABASE IF NOT EXISTS autonexa
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE autonexa;

CREATE TABLE IF NOT EXISTS users (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  full_name VARCHAR(120) NOT NULL,
  email VARCHAR(254) NOT NULL,
  phone VARCHAR(24) NULL,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('client', 'garage', 'admin') NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
    ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_email (email),
  UNIQUE KEY uq_users_phone (phone),
  KEY idx_users_role_active (role, is_active),
  CONSTRAINT chk_users_active CHECK (is_active IN (0, 1))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS garages (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  garage_code VARCHAR(24) NOT NULL,
  garage_name VARCHAR(160) NOT NULL,
  contact_phone VARCHAR(24) NULL,
  address_line1 VARCHAR(180) NOT NULL,
  address_line2 VARCHAR(180) NULL,
  city VARCHAR(80) NOT NULL,
  state VARCHAR(80) NOT NULL,
  postal_code VARCHAR(12) NOT NULL,
  gstin VARCHAR(20) NULL,
  is_verified TINYINT(1) NOT NULL DEFAULT 0,
  created_by_admin_id BIGINT UNSIGNED NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
    ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_garages_user (user_id),
  UNIQUE KEY uq_garages_code (garage_code),
  UNIQUE KEY uq_garages_gstin (gstin),
  KEY idx_garages_city (city),
  KEY idx_garages_verified (is_verified),
  CONSTRAINT fk_garages_user
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_garages_created_by_admin
    FOREIGN KEY (created_by_admin_id) REFERENCES users (id)
    ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT chk_garages_verified CHECK (is_verified IN (0, 1))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS vehicles (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  client_user_id BIGINT UNSIGNED NOT NULL,
  registration_number VARCHAR(20) NOT NULL,
  registration_number_normalized VARCHAR(20)
    GENERATED ALWAYS AS (
      REPLACE(REPLACE(UPPER(registration_number), ' ', ''), '-', '')
    ) STORED,
  make VARCHAR(80) NOT NULL,
  model VARCHAR(80) NOT NULL,
  manufacturing_year SMALLINT UNSIGNED NOT NULL,
  fuel_type ENUM('petrol', 'diesel', 'cng', 'electric', 'hybrid', 'other')
    NOT NULL,
  color VARCHAR(40) NULL,
  notes TEXT NULL,
  is_archived TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
    ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_vehicles_registration_normalized
    (registration_number_normalized),
  KEY idx_vehicles_client (client_user_id),
  KEY idx_vehicles_make_model (make, model),
  KEY idx_vehicles_archived (is_archived),
  CONSTRAINT fk_vehicles_client
    FOREIGN KEY (client_user_id) REFERENCES users (id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT chk_vehicles_year
    CHECK (manufacturing_year BETWEEN 1950 AND 2100),
  CONSTRAINT chk_vehicles_archived CHECK (is_archived IN (0, 1))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS bookings (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  booking_code VARCHAR(32) NOT NULL,
  vehicle_id BIGINT UNSIGNED NOT NULL,
  garage_id BIGINT UNSIGNED NULL,
  service_type VARCHAR(80) NOT NULL,
  status ENUM(
    'requested',
    'accepted',
    'received',
    'inspection',
    'awaiting_approval',
    'approved',
    'in_progress',
    'waiting_parts',
    'ready',
    'completed',
    'delivered',
    'cancelled'
  ) NOT NULL DEFAULT 'requested',
  customer_concern TEXT NOT NULL,
  booking_date DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  incoming_date DATETIME(3) NULL,
  expected_completion_date DATE NULL,
  completed_at DATETIME(3) NULL,
  delivered_at DATETIME(3) NULL,
  created_by_user_id BIGINT UNSIGNED NOT NULL,
  updated_by_user_id BIGINT UNSIGNED NULL,
  status_updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
    ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_bookings_code (booking_code),
  KEY idx_bookings_vehicle_date (vehicle_id, booking_date),
  KEY idx_bookings_garage_status (garage_id, status),
  KEY idx_bookings_status_date (status, booking_date),
  KEY idx_bookings_expected_completion (expected_completion_date, status),
  CONSTRAINT fk_bookings_vehicle
    FOREIGN KEY (vehicle_id) REFERENCES vehicles (id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_bookings_garage
    FOREIGN KEY (garage_id) REFERENCES garages (id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_bookings_created_by
    FOREIGN KEY (created_by_user_id) REFERENCES users (id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_bookings_updated_by
    FOREIGN KEY (updated_by_user_id) REFERENCES users (id)
    ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS service_tasks (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  booking_id BIGINT UNSIGNED NOT NULL,
  title VARCHAR(160) NOT NULL,
  description TEXT NULL,
  task_type ENUM('inspection', 'labour', 'parts', 'other')
    NOT NULL DEFAULT 'other',
  status ENUM('pending', 'in_progress', 'completed')
    NOT NULL DEFAULT 'pending',
  estimated_cost DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  actual_cost DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  sort_order INT UNSIGNED NOT NULL DEFAULT 0,
  created_by_user_id BIGINT UNSIGNED NOT NULL,
  completed_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
    ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY idx_service_tasks_booking_order (booking_id, sort_order, id),
  KEY idx_service_tasks_booking_status (booking_id, status),
  CONSTRAINT fk_service_tasks_booking
    FOREIGN KEY (booking_id) REFERENCES bookings (id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_service_tasks_created_by
    FOREIGN KEY (created_by_user_id) REFERENCES users (id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT chk_service_tasks_costs
    CHECK (estimated_cost >= 0 AND actual_cost >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS service_records (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  booking_id BIGINT UNSIGNED NOT NULL,
  service_date DATE NOT NULL,
  odometer_km INT UNSIGNED NULL,
  diagnosis TEXT NULL,
  completed_work TEXT NOT NULL,
  parts_used TEXT NULL,
  service_notes TEXT NULL,
  recorded_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
    ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_service_records_booking (booking_id),
  KEY idx_service_records_date (service_date),
  CONSTRAINT fk_service_records_booking
    FOREIGN KEY (booking_id) REFERENCES bookings (id)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS bills (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  bill_number VARCHAR(32) NOT NULL,
  booking_id BIGINT UNSIGNED NOT NULL,
  bill_type ENUM('estimate', 'final') NOT NULL,
  status ENUM('draft', 'issued', 'void') NOT NULL DEFAULT 'draft',
  labor_amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  parts_amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  other_amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  tax_amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  discount_amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  total_amount DECIMAL(12, 2)
    GENERATED ALWAYS AS (
      labor_amount + parts_amount + other_amount + tax_amount - discount_amount
    ) STORED,
  issued_at DATETIME(3) NULL,
  due_date DATE NULL,
  notes TEXT NULL,
  created_by_user_id BIGINT UNSIGNED NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
    ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_bills_number (bill_number),
  KEY idx_bills_booking (booking_id),
  KEY idx_bills_type_status (bill_type, status),
  KEY idx_bills_issued_at (issued_at),
  CONSTRAINT fk_bills_booking
    FOREIGN KEY (booking_id) REFERENCES bookings (id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_bills_created_by
    FOREIGN KEY (created_by_user_id) REFERENCES users (id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT chk_bills_amounts
    CHECK (
      labor_amount >= 0
      AND parts_amount >= 0
      AND other_amount >= 0
      AND tax_amount >= 0
      AND discount_amount >= 0
      AND discount_amount <=
        (labor_amount + parts_amount + other_amount + tax_amount)
    )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS payments (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  bill_id BIGINT UNSIGNED NOT NULL,
  payment_reference VARCHAR(40) NOT NULL,
  amount DECIMAL(12, 2) NOT NULL,
  payment_method ENUM('cash', 'upi', 'card', 'bank_transfer', 'other')
    NOT NULL,
  status ENUM('completed', 'refunded', 'voided')
    NOT NULL DEFAULT 'completed',
  received_by_user_id BIGINT UNSIGNED NULL,
  paid_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  notes VARCHAR(255) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_payments_reference (payment_reference),
  KEY idx_payments_bill_status (bill_id, status),
  KEY idx_payments_paid_at (paid_at),
  CONSTRAINT fk_payments_bill
    FOREIGN KEY (bill_id) REFERENCES bills (id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_payments_received_by
    FOREIGN KEY (received_by_user_id) REFERENCES users (id)
    ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT chk_payments_amount CHECK (amount > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS booking_status_history (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  booking_id BIGINT UNSIGNED NOT NULL,
  previous_status ENUM(
    'requested',
    'accepted',
    'received',
    'inspection',
    'awaiting_approval',
    'approved',
    'in_progress',
    'waiting_parts',
    'ready',
    'completed',
    'delivered',
    'cancelled'
  ) NULL,
  new_status ENUM(
    'requested',
    'accepted',
    'received',
    'inspection',
    'awaiting_approval',
    'approved',
    'in_progress',
    'waiting_parts',
    'ready',
    'completed',
    'delivered',
    'cancelled'
  ) NOT NULL,
  note VARCHAR(500) NULL,
  changed_by_user_id BIGINT UNSIGNED NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY idx_booking_status_history_booking_date (booking_id, created_at),
  CONSTRAINT fk_booking_status_history_booking
    FOREIGN KEY (booking_id) REFERENCES bookings (id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_booking_status_history_user
    FOREIGN KEY (changed_by_user_id) REFERENCES users (id)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS notifications (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  booking_id BIGINT UNSIGNED NULL,
  notification_type VARCHAR(50) NOT NULL,
  title VARCHAR(140) NOT NULL,
  message VARCHAR(500) NOT NULL,
  read_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY idx_notifications_user_read_date (user_id, read_at, created_at),
  KEY idx_notifications_booking (booking_id),
  CONSTRAINT fk_notifications_user
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_notifications_booking
    FOREIGN KEY (booking_id) REFERENCES bookings (id)
    ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS admin_activity_logs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  actor_user_id BIGINT UNSIGNED NULL,
  action VARCHAR(80) NOT NULL,
  entity_type VARCHAR(60) NOT NULL,
  entity_id BIGINT UNSIGNED NULL,
  details JSON NULL,
  ip_address VARCHAR(45) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY idx_admin_activity_actor_date (actor_user_id, created_at),
  KEY idx_admin_activity_entity (entity_type, entity_id),
  KEY idx_admin_activity_action_date (action, created_at),
  CONSTRAINT fk_admin_activity_actor
    FOREIGN KEY (actor_user_id) REFERENCES users (id)
    ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

USE autonexa;

SET @demo_password_hash =
  '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2uheWG/igi.';

START TRANSACTION;

INSERT IGNORE INTO users
  (id, full_name, email, phone, password_hash, role, is_active)
VALUES
  (1, 'Demo Administrator', 'admin@demo.cars', '+919100000001',
   @demo_password_hash, 'admin', 1),

  (2, 'Ananya Rao', 'ananya.rao@demo.cars', '+919100000002',
   @demo_password_hash, 'client', 1),
  (3, 'Rohan Shah', 'rohan.shah@demo.cars', '+919100000003',
   @demo_password_hash, 'client', 1),
  (4, 'Meera Iyer', 'meera.iyer@demo.cars', '+919100000004',
   @demo_password_hash, 'client', 1),
  (5, 'Vikram Nair', 'vikram.nair@demo.cars', '+919100000005',
   @demo_password_hash, 'client', 1),
  (6, 'Kavya Patel', 'kavya.patel@demo.cars', '+919100000006',
   @demo_password_hash, 'client', 1),
  (7, 'Arjun Mehta', 'arjun.mehta@demo.cars', '+919100000007',
   @demo_password_hash, 'client', 1),
  (8, 'Sana Khan', 'sana.khan@demo.cars', '+919100000008',
   @demo_password_hash, 'client', 1),
  (9, 'Dev Menon', 'dev.menon@demo.cars', '+919100000009',
   @demo_password_hash, 'client', 1),
  (10, 'Ishita Bose', 'ishita.bose@demo.cars', '+919100000010',
   @demo_password_hash, 'client', 1),
  (11, 'Rahul Verma', 'rahul.verma@demo.cars', '+919100000011',
   @demo_password_hash, 'client', 1),

  (12, 'Prakash Desai', 'monsoon@demo.cars', '+919100000012',
   @demo_password_hash, 'garage', 1),
  (13, 'Sameer Khanna', 'torque@demo.cars', '+919100000013',
   @demo_password_hash, 'garage', 1),
  (14, 'Nitin Rao', 'bluepeak@demo.cars', '+919100000014',
   @demo_password_hash, 'garage', 1),
  (15, 'Farah Ali', 'cityline@demo.cars', '+919100000015',
   @demo_password_hash, 'garage', 1),
  (16, 'Manoj Pillai', 'greenmile@demo.cars', '+919100000016',
   @demo_password_hash, 'garage', 1);

INSERT IGNORE INTO garages
  (id, user_id, garage_code, garage_name, contact_phone,
   address_line1, address_line2, city, state, postal_code,
   is_verified, created_by_admin_id)
VALUES
  (1, 12, 'MM-MUM-001', 'Monsoon Motors',
   '+919100000012', '18 Senapati Bapat Road', 'Shivaji Nagar',
   'Pune', 'Maharashtra', '411016', 1, 1),
  (2, 13, 'TH-MUM-002', 'Torque House Auto Care',
   '+919100000013', '42 Linking Road', 'Bandra West',
   'Mumbai', 'Maharashtra', '400050', 1, 1),
  (3, 14, 'BP-BLR-003', 'BluePeak Garage',
   '+919100000014', '11 Indiranagar Main Road', 'Stage 2',
   'Bengaluru', 'Karnataka', '560038', 1, 1),
  (4, 15, 'CL-CHN-004', 'Cityline Autoworks',
   '+919100000015', '27 Anna Salai', 'Teynampet',
   'Chennai', 'Tamil Nadu', '600018', 1, 1),
  (5, 16, 'GM-KOC-005', 'Green Mile Garage',
   '+919100000016', '8 MG Road', 'Ernakulam',
   'Kochi', 'Kerala', '682016', 1, 1);

INSERT IGNORE INTO vehicles
  (id, client_user_id, registration_number, make, model,
   manufacturing_year, fuel_type, color, notes)
VALUES
  (1, 2, 'MH 12 AB 4821', 'Honda', 'City', 2019, 'petrol', 'White',
   'Fictional demo vehicle'),
  (2, 2, 'MH 12 CD 9104', 'Tata', 'Nexon', 2022, 'diesel', 'Blue',
   'Fictional demo vehicle'),
  (3, 3, 'MH 01 JK 5562', 'Maruti Suzuki', 'Baleno', 2020, 'petrol', 'Grey',
   'Fictional demo vehicle'),
  (4, 4, 'KA 03 MN 2847', 'Hyundai', 'Creta', 2021, 'diesel', 'Silver',
   'Fictional demo vehicle'),
  (5, 5, 'TN 09 PQ 7731', 'Toyota', 'Innova', 2018, 'diesel', 'White',
   'Fictional demo vehicle'),
  (6, 6, 'GJ 01 RS 6420', 'Kia', 'Seltos', 2023, 'petrol', 'Red',
   'Fictional demo vehicle'),
  (7, 7, 'DL 8C TU 3901', 'Maruti Suzuki', 'Swift', 2017, 'petrol', 'Blue',
   'Fictional demo vehicle'),
  (8, 8, 'KL 07 VW 1246', 'Hyundai', 'i20', 2020, 'petrol', 'White',
   'Fictional demo vehicle'),
  (9, 9, 'WB 06 XY 8338', 'Tata', 'Punch', 2022, 'petrol', 'Orange',
   'Fictional demo vehicle'),
  (10, 10, 'RJ 14 AB 5096', 'Mahindra', 'XUV300', 2021, 'diesel', 'Black',
   'Fictional demo vehicle'),
  (11, 11, 'MH 12 EF 1180', 'Honda', 'Amaze', 2019, 'diesel', 'Silver',
   'Fictional demo vehicle'),
  (12, 3, 'MH 01 GH 7022', 'Maruti Suzuki', 'Dzire', 2016, 'cng', 'White',
   'Fictional demo vehicle'),
  (13, 5, 'TN 09 KL 4420', 'Skoda', 'Kushaq', 2022, 'petrol', 'Blue',
   'Fictional demo vehicle'),
  (14, 8, 'KL 07 MN 9014', 'Tata', 'Altroz', 2021, 'petrol', 'Grey',
   'Fictional demo vehicle'),
  (15, 10, 'RJ 14 CD 7612', 'Hyundai', 'Venue', 2023, 'petrol', 'Green',
   'Fictional demo vehicle');

INSERT IGNORE INTO bookings
  (id, booking_code, vehicle_id, garage_id, service_type, status,
   customer_concern, booking_date, incoming_date,
   expected_completion_date, completed_at, delivered_at,
   created_by_user_id, updated_by_user_id, status_updated_at)
VALUES
  (1, 'CSM-DEMO-0001', 1, 1, 'Periodic service', 'in_progress',
   'Routine service and a squeal from the front brakes.',
   DATE_SUB(NOW(3), INTERVAL 4 DAY),
   DATE_SUB(NOW(3), INTERVAL 3 DAY),
   DATE_ADD(CURRENT_DATE, INTERVAL 3 DAY),
   NULL, NULL, 2, 12, DATE_SUB(NOW(3), INTERVAL 1 DAY)),

  (2, 'CSM-DEMO-0002', 2, 2, 'Brake inspection', 'accepted',
   'Please inspect a vibration while braking.',
   DATE_SUB(NOW(3), INTERVAL 1 DAY),
   NOW(3),
   DATE_ADD(CURRENT_DATE, INTERVAL 4 DAY),
   NULL, NULL, 2, 13, NOW(3)),

  (3, 'CSM-DEMO-0003', 3, 3, 'Diagnostic inspection', 'inspection',
   'Check the engine warning light and inspect the vehicle.',
   DATE_SUB(NOW(3), INTERVAL 2 DAY),
   DATE_SUB(NOW(3), INTERVAL 1 DAY),
   DATE_ADD(CURRENT_DATE, INTERVAL 2 DAY),
   NULL, NULL, 3, 14, NOW(3)),

  (4, 'CSM-DEMO-0004', 4, 1, 'Suspension repair', 'delivered',
   'Inspection and repair of a front suspension noise.',
   DATE_SUB(NOW(3), INTERVAL 40 DAY),
   DATE_SUB(NOW(3), INTERVAL 39 DAY),
   DATE_SUB(CURRENT_DATE, INTERVAL 36 DAY),
   DATE_SUB(NOW(3), INTERVAL 36 DAY),
   DATE_SUB(NOW(3), INTERVAL 35 DAY),
   4, 12, DATE_SUB(NOW(3), INTERVAL 35 DAY)),

  (5, 'CSM-DEMO-0005', 5, 4, 'General service', 'awaiting_approval',
   'Prepare an estimate for a full service and brake work.',
   DATE_SUB(NOW(3), INTERVAL 3 DAY),
   DATE_SUB(NOW(3), INTERVAL 2 DAY),
   DATE_ADD(CURRENT_DATE, INTERVAL 5 DAY),
   NULL, NULL, 5, 15, DATE_SUB(NOW(3), INTERVAL 1 DAY)),

  (6, 'CSM-DEMO-0006', 6, 5, 'Electrical repair', 'waiting_parts',
   'The vehicle sometimes fails to start; inspect the charging system.',
   DATE_SUB(NOW(3), INTERVAL 10 DAY),
   DATE_SUB(NOW(3), INTERVAL 9 DAY),
   DATE_SUB(CURRENT_DATE, INTERVAL 2 DAY),
   NULL, NULL, 6, 16, DATE_SUB(NOW(3), INTERVAL 6 DAY)),

  (7, 'CSM-DEMO-0007', 7, NULL, 'General inspection', 'requested',
   'Please check the vehicle before a long trip.',
   DATE_SUB(NOW(3), INTERVAL 1 DAY),
   NULL, NULL, NULL, NULL, 7, 7, DATE_SUB(NOW(3), INTERVAL 1 DAY)),

  (8, 'CSM-DEMO-0008', 8, 2, 'Periodic service', 'ready',
   'Routine service and replacement of the cabin filter.',
   DATE_SUB(NOW(3), INTERVAL 5 DAY),
   DATE_SUB(NOW(3), INTERVAL 4 DAY),
   CURRENT_DATE,
   DATE_SUB(NOW(3), INTERVAL 1 DAY),
   NULL, 8, 13, DATE_SUB(NOW(3), INTERVAL 1 DAY)),

  (9, 'CSM-DEMO-0009', 9, 3, 'Clutch repair', 'delivered',
   'Inspect clutch slip and confirm the vehicle is safe to drive.',
   DATE_SUB(NOW(3), INTERVAL 60 DAY),
   DATE_SUB(NOW(3), INTERVAL 59 DAY),
   DATE_SUB(CURRENT_DATE, INTERVAL 56 DAY),
   DATE_SUB(NOW(3), INTERVAL 56 DAY),
   DATE_SUB(NOW(3), INTERVAL 55 DAY),
   9, 14, DATE_SUB(NOW(3), INTERVAL 55 DAY)),

  (10, 'CSM-DEMO-0010', 10, 4, 'Engine service', 'in_progress',
   'Routine engine service and inspection of the suspension.',
   DATE_SUB(NOW(3), INTERVAL 2 DAY),
   DATE_SUB(NOW(3), INTERVAL 1 DAY),
   DATE_ADD(CURRENT_DATE, INTERVAL 6 DAY),
   NULL, NULL, 10, 15, DATE_SUB(NOW(3), INTERVAL 1 DAY)),

  (11, 'CSM-DEMO-0011', 1, 1, 'Brake fluid service', 'delivered',
   'Previous service record for brake fluid and battery replacement.',
   DATE_SUB(NOW(3), INTERVAL 110 DAY),
   DATE_SUB(NOW(3), INTERVAL 109 DAY),
   DATE_SUB(CURRENT_DATE, INTERVAL 106 DAY),
   DATE_SUB(NOW(3), INTERVAL 106 DAY),
   DATE_SUB(NOW(3), INTERVAL 105 DAY),
   2, 12, DATE_SUB(NOW(3), INTERVAL 105 DAY)),

  (12, 'CSM-DEMO-0012', 11, 5, 'Periodic service', 'completed',
   'Routine service with cabin filter replacement.',
   DATE_SUB(NOW(3), INTERVAL 14 DAY),
   DATE_SUB(NOW(3), INTERVAL 13 DAY),
   DATE_SUB(CURRENT_DATE, INTERVAL 10 DAY),
   DATE_SUB(NOW(3), INTERVAL 10 DAY),
   NULL, 11, 16, DATE_SUB(NOW(3), INTERVAL 10 DAY));

INSERT IGNORE INTO service_tasks
  (id, booking_id, title, description, task_type, status,
   estimated_cost, actual_cost, sort_order, created_by_user_id, completed_at)
VALUES
  (1, 1, 'Initial vehicle inspection', 'Walk-around and visual safety check.',
   'inspection', 'completed', 0.00, 0.00, 1, 12,
   DATE_SUB(NOW(3), INTERVAL 3 DAY)),
  (2, 1, 'Engine oil and filter replacement', 'Replace engine oil and filter.',
   'parts', 'completed', 2200.00, 2200.00, 2, 12,
   DATE_SUB(NOW(3), INTERVAL 2 DAY)),
  (3, 1, 'Front brake pad replacement', 'Replace the worn front brake pads.',
   'parts', 'in_progress', 3450.00, 0.00, 3, 12, NULL),
  (4, 1, 'Final road test', 'Road test after brake work is complete.',
   'inspection', 'pending', 0.00, 0.00, 4, 12, NULL),

  (5, 2, 'Service intake inspection', 'Record condition and intake details.',
   'inspection', 'pending', 0.00, 0.00, 1, 13, NULL),
  (6, 2, 'Diagnose brake vibration', 'Reproduce and diagnose the concern.',
   'labour', 'pending', 1800.00, 0.00, 2, 13, NULL),

  (7, 3, 'Read diagnostic codes', 'Perform an OBD diagnostic scan.',
   'inspection', 'completed', 900.00, 900.00, 1, 14,
   DATE_SUB(NOW(3), INTERVAL 1 DAY)),
  (8, 3, 'Inspect suspension', 'Check suspension components and bushings.',
   'inspection', 'in_progress', 750.00, 0.00, 2, 14, NULL),

  (9, 4, 'Multi-point inspection', 'Completed vehicle safety inspection.',
   'inspection', 'completed', 500.00, 500.00, 1, 12,
   DATE_SUB(NOW(3), INTERVAL 37 DAY)),
  (10, 4, 'Replace front strut pair', 'Replace the damaged front struts.',
   'parts', 'completed', 7700.00, 7700.00, 2, 12,
   DATE_SUB(NOW(3), INTERVAL 36 DAY)),
  (11, 4, 'Alignment and road test', 'Wheel alignment and final road test.',
   'labour', 'completed', 3500.00, 3500.00, 3, 12,
   DATE_SUB(NOW(3), INTERVAL 36 DAY)),

  (12, 5, 'Full service inspection', 'Inspection completed; estimate prepared.',
   'inspection', 'pending', 0.00, 0.00, 1, 15, NULL),
  (13, 5, 'Replace air filter', 'Proposed air filter replacement.',
   'parts', 'pending', 800.00, 0.00, 2, 15, NULL),
  (14, 5, 'Replace front brake pads', 'Proposed front brake pad replacement.',
   'parts', 'pending', 5600.00, 0.00, 3, 15, NULL),

  (15, 6, 'Charging system diagnosis', 'Alternator output and battery checked.',
   'inspection', 'completed', 1200.00, 1200.00, 1, 16,
   DATE_SUB(NOW(3), INTERVAL 8 DAY)),
  (16, 6, 'Replace alternator belt', 'Awaiting delivery of the correct belt.',
   'parts', 'pending', 7800.00, 0.00, 2, 16, NULL),
  (17, 6, 'Battery load test', 'Battery passed the initial load check.',
   'inspection', 'completed', 700.00, 700.00, 3, 16,
   DATE_SUB(NOW(3), INTERVAL 7 DAY)),

  (18, 8, 'Oil and filter service', 'Oil and filter replacement completed.',
   'parts', 'completed', 1800.00, 1800.00, 1, 13,
   DATE_SUB(NOW(3), INTERVAL 2 DAY)),
  (19, 8, 'Cabin air filter replacement', 'New cabin air filter installed.',
   'parts', 'completed', 1200.00, 1200.00, 2, 13,
   DATE_SUB(NOW(3), INTERVAL 2 DAY)),
  (20, 8, 'Quality inspection', 'Final quality checks passed.',
   'inspection', 'completed', 0.00, 0.00, 3, 13,
   DATE_SUB(NOW(3), INTERVAL 1 DAY)),

  (21, 9, 'Periodic service inspection', 'Completed periodic inspection.',
   'inspection', 'completed', 700.00, 700.00, 1, 14,
   DATE_SUB(NOW(3), INTERVAL 57 DAY)),
  (22, 9, 'Replace clutch assembly', 'Clutch assembly replaced and tested.',
   'parts', 'completed', 8800.00, 8800.00, 2, 14,
   DATE_SUB(NOW(3), INTERVAL 56 DAY)),

  (23, 10, 'Engine oil and filter', 'Routine engine service completed.',
   'parts', 'completed', 2500.00, 2500.00, 1, 15,
   DATE_SUB(NOW(3), INTERVAL 1 DAY)),
  (24, 10, 'Suspension inspection', 'Inspect front suspension components.',
   'inspection', 'in_progress', 5000.00, 0.00, 2, 15, NULL),

  (25, 11, 'Brake fluid flush', 'Brake fluid replaced and bled.',
   'labour', 'completed', 2200.00, 2200.00, 1, 12,
   DATE_SUB(NOW(3), INTERVAL 107 DAY)),
  (26, 11, 'Replace battery', 'Battery replaced and charging checked.',
   'parts', 'completed', 2800.00, 2800.00, 2, 12,
   DATE_SUB(NOW(3), INTERVAL 106 DAY)),

  (27, 12, 'Periodic service inspection', 'Routine vehicle inspection.',
   'inspection', 'completed', 700.00, 700.00, 1, 16,
   DATE_SUB(NOW(3), INTERVAL 11 DAY)),
  (28, 12, 'Replace cabin filter', 'Cabin filter replacement completed.',
   'parts', 'completed', 3200.00, 3200.00, 2, 16,
   DATE_SUB(NOW(3), INTERVAL 10 DAY));

INSERT IGNORE INTO service_records
  (id, booking_id, service_date, odometer_km, diagnosis,
   completed_work, parts_used, service_notes, recorded_at)
VALUES
  (1, 4, DATE_SUB(CURRENT_DATE, INTERVAL 35 DAY), 48210,
   'Front suspension noise traced to worn struts.',
   'Replaced both front struts, completed alignment and road test.',
   'Front strut pair',
   'Vehicle returned to the client after final inspection.',
   DATE_SUB(NOW(3), INTERVAL 35 DAY)),
  (2, 8, DATE_SUB(CURRENT_DATE, INTERVAL 1 DAY), 36120,
   'Routine service due.',
   'Oil and filter service, cabin filter replacement and quality check.',
   'Engine oil, oil filter, cabin air filter',
   'Vehicle is ready for client collection.',
   DATE_SUB(NOW(3), INTERVAL 1 DAY)),
  (3, 9, DATE_SUB(CURRENT_DATE, INTERVAL 55 DAY), 27440,
   'Clutch slip confirmed during road test.',
   'Replaced clutch assembly and completed road test.',
   'Clutch assembly',
   'Vehicle delivered after final test.',
   DATE_SUB(NOW(3), INTERVAL 55 DAY)),
  (4, 11, DATE_SUB(CURRENT_DATE, INTERVAL 105 DAY), 64100,
   'Brake fluid due for replacement; battery test indicated replacement.',
   'Completed brake fluid flush and battery replacement.',
   'Brake fluid, battery',
   'Vehicle returned in working condition.',
   DATE_SUB(NOW(3), INTERVAL 105 DAY)),
  (5, 12, DATE_SUB(CURRENT_DATE, INTERVAL 10 DAY), 50880,
   'Routine maintenance due.',
   'Completed periodic service inspection and cabin filter replacement.',
   'Cabin air filter',
   'Service completed; vehicle is awaiting collection.',
   DATE_SUB(NOW(3), INTERVAL 10 DAY));

INSERT IGNORE INTO bills
  (id, bill_number, booking_id, bill_type, status,
   labor_amount, parts_amount, other_amount, tax_amount, discount_amount,
   issued_at, due_date, notes, created_by_user_id)
VALUES
  (1, 'EST-DEMO-0001', 1, 'estimate', 'issued',
   2200.00, 3450.00, 0.00, 1017.00, 0.00,
   DATE_SUB(NOW(3), INTERVAL 1 DAY),
   DATE_ADD(CURRENT_DATE, INTERVAL 7 DAY),
   'Estimate for periodic service and front brake work.', 12),

  (2, 'INV-DEMO-0002', 4, 'final', 'issued',
   3500.00, 4200.00, 500.00, 1476.00, 200.00,
   DATE_SUB(NOW(3), INTERVAL 35 DAY),
   DATE_SUB(CURRENT_DATE, INTERVAL 28 DAY),
   'Final invoice for suspension repair.', 12),

  (3, 'EST-DEMO-0003', 5, 'estimate', 'issued',
   1800.00, 5600.00, 0.00, 1332.00, 0.00,
   DATE_SUB(NOW(3), INTERVAL 1 DAY),
   DATE_ADD(CURRENT_DATE, INTERVAL 5 DAY),
   'Estimate awaiting client approval.', 15),

  (4, 'EST-DEMO-0004', 6, 'estimate', 'issued',
   2500.00, 7800.00, 0.00, 1854.00, 0.00,
   DATE_SUB(NOW(3), INTERVAL 6 DAY),
   DATE_ADD(CURRENT_DATE, INTERVAL 2 DAY),
   'Estimate includes work related to the charging system.', 16),

  (5, 'INV-DEMO-0005', 8, 'final', 'issued',
   1800.00, 1200.00, 0.00, 540.00, 0.00,
   DATE_SUB(NOW(3), INTERVAL 1 DAY),
   DATE_ADD(CURRENT_DATE, INTERVAL 7 DAY),
   'Final invoice for periodic service.', 13),

  (6, 'INV-DEMO-0006', 9, 'final', 'issued',
   3200.00, 5600.00, 500.00, 1674.00, 0.00,
   DATE_SUB(NOW(3), INTERVAL 55 DAY),
   DATE_SUB(CURRENT_DATE, INTERVAL 48 DAY),
   'Final invoice for clutch repair.', 14),

  (7, 'EST-DEMO-0007', 10, 'estimate', 'issued',
   2500.00, 5000.00, 0.00, 1350.00, 0.00,
   DATE_SUB(NOW(3), INTERVAL 1 DAY),
   DATE_ADD(CURRENT_DATE, INTERVAL 7 DAY),
   'Estimate for engine service and suspension work.', 15),

  (8, 'INV-DEMO-0008', 11, 'final', 'issued',
   2200.00, 2800.00, 0.00, 900.00, 0.00,
   DATE_SUB(NOW(3), INTERVAL 105 DAY),
   DATE_SUB(CURRENT_DATE, INTERVAL 98 DAY),
   'Final invoice for brake fluid and battery work.', 12),

  (9, 'INV-DEMO-0009', 12, 'final', 'issued',
   1400.00, 3200.00, 0.00, 828.00, 0.00,
   DATE_SUB(NOW(3), INTERVAL 10 DAY),
   DATE_SUB(CURRENT_DATE, INTERVAL 3 DAY),
   'Final invoice for periodic service.', 16);

INSERT IGNORE INTO payments
  (id, bill_id, payment_reference, amount, payment_method,
   status, received_by_user_id, paid_at, notes)
VALUES
  (1, 1, 'PAY-DEMO-0001', 1500.00, 'upi', 'completed', 12,
   DATE_SUB(NOW(3), INTERVAL 1 DAY), 'Partial payment against estimate.'),
  (2, 2, 'PAY-DEMO-0002', 9476.00, 'card', 'completed', 12,
   DATE_SUB(NOW(3), INTERVAL 35 DAY), 'Final invoice paid.'),
  (3, 4, 'PAY-DEMO-0003', 5000.00, 'upi', 'completed', 16,
   DATE_SUB(NOW(3), INTERVAL 5 DAY), 'Part payment while waiting for parts.'),
  (4, 5, 'PAY-DEMO-0004', 3540.00, 'upi', 'completed', 13,
   DATE_SUB(NOW(3), INTERVAL 1 DAY), 'Final invoice paid.'),
  (5, 6, 'PAY-DEMO-0005', 10974.00, 'bank_transfer', 'completed', 14,
   DATE_SUB(NOW(3), INTERVAL 55 DAY), 'Final invoice paid.'),
  (6, 8, 'PAY-DEMO-0006', 5900.00, 'cash', 'completed', 12,
   DATE_SUB(NOW(3), INTERVAL 105 DAY), 'Final invoice paid.'),
  (7, 9, 'PAY-DEMO-0007', 2500.00, 'upi', 'completed', 16,
   DATE_SUB(NOW(3), INTERVAL 9 DAY), 'Partial payment against final invoice.');

INSERT IGNORE INTO booking_status_history
  (id, booking_id, previous_status, new_status, note,
   changed_by_user_id, created_at)
VALUES
  (1, 1, NULL, 'requested', 'Client submitted the service booking.', 2,
   DATE_SUB(NOW(3), INTERVAL 4 DAY)),
  (2, 1, 'requested', 'received', 'Vehicle received at the garage.', 12,
   DATE_SUB(NOW(3), INTERVAL 3 DAY)),
  (3, 1, 'received', 'inspection', 'Initial inspection started.', 12,
   DATE_SUB(NOW(3), INTERVAL 2 DAY)),
  (4, 1, 'inspection', 'in_progress', 'Repair work started.', 12,
   DATE_SUB(NOW(3), INTERVAL 1 DAY)),

  (5, 2, NULL, 'requested', 'Client submitted the service booking.', 2,
   DATE_SUB(NOW(3), INTERVAL 1 DAY)),
  (6, 2, 'requested', 'accepted', 'Garage accepted the booking.', 13, NOW(3)),

  (7, 3, NULL, 'requested', 'Client submitted the service booking.', 3,
   DATE_SUB(NOW(3), INTERVAL 2 DAY)),
  (8, 3, 'requested', 'received', 'Vehicle received at the garage.', 14,
   DATE_SUB(NOW(3), INTERVAL 1 DAY)),
  (9, 3, 'received', 'inspection', 'Diagnostic inspection started.', 14, NOW(3)),

  (10, 4, NULL, 'requested', 'Client submitted the service booking.', 4,
   DATE_SUB(NOW(3), INTERVAL 40 DAY)),
  (11, 4, 'requested', 'received', 'Vehicle received at the garage.', 12,
   DATE_SUB(NOW(3), INTERVAL 39 DAY)),
  (12, 4, 'received', 'in_progress', 'Suspension repair started.', 12,
   DATE_SUB(NOW(3), INTERVAL 38 DAY)),
  (13, 4, 'in_progress', 'ready', 'Repair and quality inspection completed.', 12,
   DATE_SUB(NOW(3), INTERVAL 36 DAY)),
  (14, 4, 'ready', 'delivered', 'Vehicle delivered to the client.', 12,
   DATE_SUB(NOW(3), INTERVAL 35 DAY)),

  (15, 5, NULL, 'requested', 'Client submitted the service booking.', 5,
   DATE_SUB(NOW(3), INTERVAL 3 DAY)),
  (16, 5, 'requested', 'received', 'Vehicle received at the garage.', 15,
   DATE_SUB(NOW(3), INTERVAL 2 DAY)),
  (17, 5, 'received', 'awaiting_approval',
   'Estimate sent; waiting for client approval.', 15,
   DATE_SUB(NOW(3), INTERVAL 1 DAY)),

  (18, 6, NULL, 'requested', 'Client submitted the service booking.', 6,
   DATE_SUB(NOW(3), INTERVAL 10 DAY)),
  (19, 6, 'requested', 'received', 'Vehicle received at the garage.', 16,
   DATE_SUB(NOW(3), INTERVAL 9 DAY)),
  (20, 6, 'received', 'in_progress', 'Charging system diagnosis started.', 16,
   DATE_SUB(NOW(3), INTERVAL 8 DAY)),
  (21, 6, 'in_progress', 'waiting_parts',
   'Waiting for the required replacement part.', 16,
   DATE_SUB(NOW(3), INTERVAL 6 DAY)),

  (22, 7, NULL, 'requested', 'Client submitted the service booking.', 7,
   DATE_SUB(NOW(3), INTERVAL 1 DAY)),

  (23, 8, NULL, 'requested', 'Client submitted the service booking.', 8,
   DATE_SUB(NOW(3), INTERVAL 5 DAY)),
  (24, 8, 'requested', 'received', 'Vehicle received at the garage.', 13,
   DATE_SUB(NOW(3), INTERVAL 4 DAY)),
  (25, 8, 'received', 'in_progress', 'Periodic service started.', 13,
   DATE_SUB(NOW(3), INTERVAL 3 DAY)),
  (26, 8, 'in_progress', 'ready', 'Vehicle passed final quality inspection.', 13,
   DATE_SUB(NOW(3), INTERVAL 1 DAY)),

  (27, 9, NULL, 'requested', 'Client submitted the service booking.', 9,
   DATE_SUB(NOW(3), INTERVAL 60 DAY)),
  (28, 9, 'requested', 'received', 'Vehicle received at the garage.', 14,
   DATE_SUB(NOW(3), INTERVAL 59 DAY)),
  (29, 9, 'received', 'in_progress', 'Clutch repair started.', 14,
   DATE_SUB(NOW(3), INTERVAL 58 DAY)),
  (30, 9, 'in_progress', 'ready', 'Repair completed and tested.', 14,
   DATE_SUB(NOW(3), INTERVAL 56 DAY)),
  (31, 9, 'ready', 'delivered', 'Vehicle delivered to the client.', 14,
   DATE_SUB(NOW(3), INTERVAL 55 DAY)),

  (32, 10, NULL, 'requested', 'Client submitted the service booking.', 10,
   DATE_SUB(NOW(3), INTERVAL 2 DAY)),
  (33, 10, 'requested', 'received', 'Vehicle received at the garage.', 15,
   DATE_SUB(NOW(3), INTERVAL 1 DAY)),
  (34, 10, 'received', 'in_progress', 'Engine service work started.', 15,
   DATE_SUB(NOW(3), INTERVAL 1 DAY)),

  (35, 11, NULL, 'requested', 'Client submitted the service booking.', 2,
   DATE_SUB(NOW(3), INTERVAL 110 DAY)),
  (36, 11, 'requested', 'received', 'Vehicle received at the garage.', 12,
   DATE_SUB(NOW(3), INTERVAL 109 DAY)),
  (37, 11, 'received', 'in_progress', 'Brake and battery work started.', 12,
   DATE_SUB(NOW(3), INTERVAL 108 DAY)),
  (38, 11, 'in_progress', 'ready', 'Service completed and checked.', 12,
   DATE_SUB(NOW(3), INTERVAL 106 DAY)),
  (39, 11, 'ready', 'delivered', 'Vehicle delivered to the client.', 12,
   DATE_SUB(NOW(3), INTERVAL 105 DAY)),

  (40, 12, NULL, 'requested', 'Client submitted the service booking.', 11,
   DATE_SUB(NOW(3), INTERVAL 14 DAY)),
  (41, 12, 'requested', 'received', 'Vehicle received at the garage.', 16,
   DATE_SUB(NOW(3), INTERVAL 13 DAY)),
  (42, 12, 'received', 'in_progress', 'Periodic service started.', 16,
   DATE_SUB(NOW(3), INTERVAL 12 DAY)),
  (43, 12, 'in_progress', 'completed', 'Service work completed.', 16,
   DATE_SUB(NOW(3), INTERVAL 10 DAY));

INSERT IGNORE INTO notifications
  (id, user_id, booking_id, notification_type, title, message, read_at, created_at)
VALUES
  (1, 2, 1, 'service_progress', 'Work is in progress',
   'The garage has started repair work on your Honda City.',
   NULL, DATE_SUB(NOW(3), INTERVAL 1 DAY)),
  (2, 2, 1, 'estimate_ready', 'Service estimate available',
   'Your estimate is available for review.',
   NULL, DATE_SUB(NOW(3), INTERVAL 1 DAY)),
  (3, 4, 4, 'vehicle_delivered', 'Vehicle delivered',
   'Your Hyundai Creta service has been completed and delivered.',
   DATE_SUB(NOW(3), INTERVAL 34 DAY), DATE_SUB(NOW(3), INTERVAL 35 DAY)),
  (4, 5, 5, 'approval_required', 'Approval needed',
   'Please review the estimate for your Toyota Innova.',
   NULL, DATE_SUB(NOW(3), INTERVAL 1 DAY)),
  (5, 6, 6, 'waiting_parts', 'Part delay update',
   'The garage is waiting for a replacement part for your Kia Seltos.',
   NULL, DATE_SUB(NOW(3), INTERVAL 2 DAY)),
  (6, 8, 8, 'vehicle_ready', 'Vehicle ready for collection',
   'Your Hyundai i20 is ready for collection.',
   NULL, DATE_SUB(NOW(3), INTERVAL 1 DAY)),
  (7, 11, 12, 'service_completed', 'Service completed',
   'Your Honda Amaze service is complete and awaiting collection.',
   NULL, DATE_SUB(NOW(3), INTERVAL 10 DAY));

INSERT IGNORE INTO admin_activity_logs
  (id, actor_user_id, action, entity_type, entity_id, details, ip_address)
VALUES
  (1, 1, 'demo.dataset_loaded', 'system', NULL,
   JSON_OBJECT('dataset', 'fictional', 'environment', 'development'),
   '127.0.0.1'),
  (2, 1, 'demo.garages_created', 'garages', NULL,
   JSON_OBJECT('count', 5, 'source', 'seed.sql'),
   '127.0.0.1');

COMMIT;

