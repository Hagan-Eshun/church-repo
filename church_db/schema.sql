-- ChurchDB schema for MySQL / Online Database
CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(255) NOT NULL UNIQUE,
  password VARCHAR(255) NOT NULL,
  role ENUM('admin','member') NOT NULL DEFAULT 'member',
  memberId INT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS members (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  email VARCHAR(255) NOT NULL,
  phone VARCHAR(50),
  joinDate DATE,
  status ENUM('active','inactive') DEFAULT 'active',
  pledge DECIMAL(10,2) DEFAULT 0
);

CREATE TABLE IF NOT EXISTS contributions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  memberId INT NOT NULL,
  amount DECIMAL(10,2) NOT NULL,
  type VARCHAR(100),
  method VARCHAR(100),
  date DATE,
  enteredBy VARCHAR(255),
  FOREIGN KEY (memberId) REFERENCES members(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS sessions (
  token VARCHAR(64) PRIMARY KEY,
  user_id INT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS audit (
  id INT AUTO_INCREMENT PRIMARY KEY,
  ts TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  action VARCHAR(50) NOT NULL,
  detail TEXT NOT NULL,
  `by` VARCHAR(255) NOT NULL
);

-- Default admin account (email: admin@church.com, password: admin123)
INSERT INTO users (id, email, password, role, memberId)
VALUES (1, 'admin@church.com', 'admin123', 'admin', NULL)
ON DUPLICATE KEY UPDATE id=id;

-- Initial members
INSERT INTO members (id, name, email, phone, joinDate, status, pledge) VALUES
(1, 'John Mwangi', 'john@church.com', '0712 000 001', '2023-01-15', 'active', 5000),
(2, 'Mary Wanjiku', 'mary@church.com', '0712 000 002', '2023-03-22', 'active', 8000),
(3, 'Peter Otieno', 'peter@church.com', '0712 000 003', '2024-06-10', 'active', 3000),
(4, 'Raymond Tetteh', 'hehjjdhane7889@gmail.com', '0549252808', '2026-10-23', 'active', 131),
(5, 'Hagan Eshun Ebenezer', 'haganebenezer78@gmail.com', '0598399604', '2026-10-23', 'active', 0)
ON DUPLICATE KEY UPDATE id=id;

-- Initial member users
INSERT INTO users (id, email, password, role, memberId) VALUES
(2, 'john@church.com', 'member123', 'member', 1),
(3, 'mary@church.com', 'member123', 'member', 2),
(4, 'hehjjdhane7889@gmail.com', 'my2w@UU', 'member', 4),
(5, 'haganebenezer78@gmail.com', 'my password', 'member', 5)
ON DUPLICATE KEY UPDATE id=id;

-- Initial contributions
INSERT INTO contributions (id, memberId, amount, type, method, date, enteredBy) VALUES
(1, 1, 5000, 'Tithe', 'M-Pesa', '2026-09-01', 'admin'),
(2, 1, 2000, 'Offering', 'Cash', '2026-09-08', 'admin'),
(3, 2, 8000, 'Tithe', 'Bank', '2026-09-01', 'admin'),
(4, 3, 3000, 'Tithe', 'Cash', '2026-09-01', 'admin'),
(5, 4, 60, 'Tithe', 'Cash', '2026-10-23', 'admin@church.com')
ON DUPLICATE KEY UPDATE id=id;
