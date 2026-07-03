-- 우리의 여름 스키마 (멱등)
CREATE TABLE IF NOT EXISTS questions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  category ENUM('people','place','food','weather','vacation','era','first','longing') NOT NULL,
  text VARCHAR(200) NOT NULL,
  material_tags JSON NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_active_category (is_active, category)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS memories (
  id INT AUTO_INCREMENT PRIMARY KEY,
  question_id INT NOT NULL,
  year SMALLINT NOT NULL,
  content VARCHAR(120) NOT NULL,
  nickname VARCHAR(20) NOT NULL,
  emotion ENUM('excitement','joy','calm','touched','longing','regret') NOT NULL,
  photo_path VARCHAR(255) NULL,
  status ENUM('public','hidden','deleted') NOT NULL DEFAULT 'public',
  manage_token CHAR(43) NOT NULL,
  client_key CHAR(36) NOT NULL,
  report_cycle INT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_manage_token (manage_token),
  UNIQUE KEY uq_client_key (client_key),
  KEY idx_status_year (status, year, created_at),
  KEY idx_status_emotion (status, emotion),
  CONSTRAINT fk_mem_question FOREIGN KEY (question_id) REFERENCES questions(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS reactions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  memory_id INT NOT NULL,
  emoji ENUM('sun','wave','heart','sparkle') NOT NULL,
  ip_hash CHAR(64) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_react (memory_id, ip_hash),
  CONSTRAINT fk_react_memory FOREIGN KEY (memory_id) REFERENCES memories(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS reports (
  id INT AUTO_INCREMENT PRIMARY KEY,
  memory_id INT NOT NULL,
  ip_hash CHAR(64) NOT NULL,
  cycle INT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_report (memory_id, ip_hash, cycle),
  KEY idx_report_cycle (memory_id, cycle),
  CONSTRAINT fk_report_memory FOREIGN KEY (memory_id) REFERENCES memories(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS filter_blocks (
  id INT AUTO_INCREMENT PRIMARY KEY,
  content VARCHAR(200) NOT NULL,
  nickname VARCHAR(40) NOT NULL DEFAULT '',
  matched_rule VARCHAR(50) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS question_events (
  id INT AUTO_INCREMENT PRIMARY KEY,
  question_id INT NOT NULL,
  event ENUM('view','skip','start','complete') NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_qe (question_id, event),
  KEY idx_qe_date (created_at),
  CONSTRAINT fk_qe_question FOREIGN KEY (question_id) REFERENCES questions(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
