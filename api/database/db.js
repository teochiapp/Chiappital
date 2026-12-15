// database/db.js - Conexión MySQL con pool de conexiones resiliente
const mysql = require('mysql2/promise');

let pool = null;
let activeHost = null;

function sanitizePassword(pwd) {
  if (!pwd) return '';
  return String(pwd).replace(/^["']|["']$/g, '');
}

function createPoolForHost(host) {
  return mysql.createPool({
    host: host,
    port: parseInt(process.env.DB_PORT || '3306', 10),
    user: process.env.DB_USER,
    password: sanitizePassword(process.env.DB_PASSWORD),
    database: process.env.DB_NAME,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    connectTimeout: 7000,
    enableKeepAlive: true,
    keepAliveInitialDelay: 30000,
  });
}

/**
 * Obtiene (o crea) el pool de conexiones MySQL.
 */
function getPool() {
  if (!pool) {
    activeHost = process.env.DB_HOST || '127.0.0.1';
    pool = createPoolForHost(activeHost);
  }
  return pool;
}

/**
 * Inicializa las tablas si no existen.
 * Se llama una vez al arrancar el servidor.
 */
async function initializeDatabase() {
  let db = getPool();
  try {
    await db.query('SELECT 1');
    console.log(`[Database] Conectado exitosamente a MySQL en: ${activeHost}`);
  } catch (err) {
    const fallbackHost = (activeHost === '127.0.0.1' || activeHost === 'localhost') 
      ? 'srv812.hstgr.io' 
      : '127.0.0.1';
    console.warn(`[Database] No se pudo conectar a ${activeHost} (${err.message}). Probando host alternativo: ${fallbackHost}...`);
    try {
      if (pool) {
        await pool.end().catch(() => {});
      }
      activeHost = fallbackHost;
      pool = createPoolForHost(activeHost);
      db = pool;
      await db.query('SELECT 1');
      console.log(`[Database] Conexión establecida exitosamente con host alternativo: ${activeHost}`);
    } catch (fallbackErr) {
      console.error(`[Database] Error fatal de conexión MySQL en ambos hosts (${activeHost} y ${fallbackHost}): ${fallbackErr.message}`);
      throw fallbackErr;
    }
  }

  // Tabla de usuarios
  await db.execute(`
    CREATE TABLE IF NOT EXISTS users (
      id          INT AUTO_INCREMENT PRIMARY KEY,
      username    VARCHAR(100) NOT NULL UNIQUE,
      email       VARCHAR(255) NOT NULL UNIQUE,
      password    VARCHAR(255) NOT NULL,
      created_at  DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at  DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  // Tabla de trades
  await db.execute(`
    CREATE TABLE IF NOT EXISTS trades (
      id                   INT AUTO_INCREMENT PRIMARY KEY,
      user_id              INT NOT NULL,
      symbol               VARCHAR(20) NOT NULL,
      type                 ENUM('buy', 'sell') NOT NULL,
      account_type         ENUM('propia', 'compartida') NOT NULL DEFAULT 'propia',
      entry_price          DECIMAL(15, 6) NOT NULL,
      entry_price_ars      DECIMAL(15, 6) DEFAULT NULL,
      exit_price           DECIMAL(15, 6) DEFAULT NULL,
      portfolio_percentage DECIMAL(5, 2) DEFAULT NULL,
      stop_loss            DECIMAL(15, 6) DEFAULT NULL,
      take_profit          DECIMAL(15, 6) DEFAULT NULL,
      strategy             VARCHAR(100) DEFAULT NULL,
      emotions             ENUM('confident','nervous','greedy','fearful','calm','frustrated') DEFAULT NULL,
      notes                TEXT DEFAULT NULL,
      custom_country       VARCHAR(50) DEFAULT NULL,
      custom_sector        VARCHAR(50) DEFAULT NULL,
      status               ENUM('open','closed','cancelled') NOT NULL DEFAULT 'open',
      result               DECIMAL(10, 4) DEFAULT NULL,
      closed_at            DATETIME DEFAULT NULL,
      created_at           DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at           DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      INDEX idx_user_id (user_id),
      INDEX idx_status (status),
      INDEX idx_created_at (created_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  // Tabla de balances (capital total)
  await db.execute(`
    CREATE TABLE IF NOT EXISTS portfolio_balances (
      id           INT AUTO_INCREMENT PRIMARY KEY,
      user_id      INT NOT NULL,
      account_type ENUM('propia', 'compartida') NOT NULL,
      total_usd    DECIMAL(15, 2) NOT NULL DEFAULT 0,
      updated_at   DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      UNIQUE KEY idx_user_account (user_id, account_type)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  // Tabla de snapshots de capital
  await db.execute(`
    CREATE TABLE IF NOT EXISTS portfolio_snapshots (
      id           INT AUTO_INCREMENT PRIMARY KEY,
      user_id      INT NOT NULL,
      account_type ENUM('propia', 'compartida') NOT NULL,
      total_usd    DECIMAL(15, 2) NOT NULL DEFAULT 0,
      snapshot_date DATE NOT NULL,
      created_at   DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      UNIQUE KEY idx_user_account_date (user_id, account_type, snapshot_date)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  // Tabla de métricas históricas
  await db.execute(`
    CREATE TABLE IF NOT EXISTS historical_metrics (
      id           INT AUTO_INCREMENT PRIMARY KEY,
      user_id      INT NOT NULL,
      account_type ENUM('propia', 'compartida') NOT NULL DEFAULT 'compartida',
      month_year   VARCHAR(50) NOT NULL,
      usd_start    DECIMAL(15, 2) NOT NULL DEFAULT 0,
      deposits     DECIMAL(15, 2) NOT NULL DEFAULT 0,
      usd_end      DECIMAL(15, 2) NOT NULL DEFAULT 0,
      var_percent  DECIMAL(10, 4) NOT NULL DEFAULT 0,
      var_spy      DECIMAL(10, 4) NOT NULL DEFAULT 0,
      difference   DECIMAL(10, 4) NOT NULL DEFAULT 0,
      created_at   DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at   DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      UNIQUE KEY idx_user_account_month (user_id, account_type, month_year)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  // Migración para BD existente en Hostinger: Agregar columna account_type si no existe
  try {
    await db.execute(`
      ALTER TABLE trades 
      ADD COLUMN account_type ENUM('propia', 'compartida') NOT NULL DEFAULT 'propia' AFTER type;
    `);
    console.log('✅ Migración: Columna account_type agregada a trades');
  } catch (error) {
    // Ignorar error si la columna ya existe (ER_DUP_FIELDNAME - 1060)
    if (error.code !== 'ER_DUP_FIELDNAME') {
      console.error('⚠️ Error al intentar agregar account_type:', error.message);
    }
  }

  // Migración: Agregar columna entry_price_ars
  try {
    await db.execute(`
      ALTER TABLE trades 
      ADD COLUMN entry_price_ars DECIMAL(15, 6) DEFAULT NULL AFTER entry_price;
    `);
    console.log('✅ Migración: Columna entry_price_ars agregada a trades');
  } catch (error) {
    if (error.code !== 'ER_DUP_FIELDNAME') {
      console.error('⚠️ Error al intentar agregar entry_price_ars:', error.message);
    }
  }

  // Migración: Modificar portfolio_percentage para mayor precisión decimal (DECIMAL(10, 4))
  try {
    await db.execute(`
      ALTER TABLE trades 
      MODIFY COLUMN portfolio_percentage DECIMAL(10, 4) DEFAULT NULL;
    `);
    console.log('✅ Migración: Columna portfolio_percentage modificada a DECIMAL(10, 4)');
  } catch (error) {
    console.error('⚠️ Error al intentar modificar portfolio_percentage:', error.message);
  }

  // Migración: Agregar custom_country y custom_sector
  try {
    await db.execute(`
      ALTER TABLE trades 
      ADD COLUMN custom_country VARCHAR(50) DEFAULT NULL AFTER notes,
      ADD COLUMN custom_sector VARCHAR(50) DEFAULT NULL AFTER custom_country;
    `);
    console.log('✅ Migración: Columnas custom_country y custom_sector agregadas a trades');
  } catch (error) {
    if (error.code !== 'ER_DUP_FIELDNAME') {
      console.error('⚠️ Error al intentar agregar custom_country y custom_sector:', error.message);
    }
  }

  // Migración: Agregar columna sector_analysis (JSON)
  try {
    await db.execute(`ALTER TABLE users ADD COLUMN sector_analysis JSON DEFAULT NULL;`);
    console.log('✅ Migración: Columna sector_analysis agregada a users');
  } catch (error) {
    if (error.code !== 'ER_DUP_FIELDNAME') {
      console.error('⚠️ Error al agregar sector_analysis:', error.message);
    }
  }

  // Migración: Agregar columna country_analysis (JSON)
  try {
    await db.execute(`ALTER TABLE users ADD COLUMN country_analysis JSON DEFAULT NULL;`);
    console.log('✅ Migración: Columna country_analysis agregada a users');
  } catch (error) {
    if (error.code !== 'ER_DUP_FIELDNAME') {
      console.error('⚠️ Error al agregar country_analysis:', error.message);
    }
  }

  // Migración: Agregar columna checklist_history (JSON)
  try {
    await db.execute(`ALTER TABLE users ADD COLUMN checklist_history JSON DEFAULT NULL;`);
    console.log('✅ Migración: Columna checklist_history agregada a users');
  } catch (error) {
    if (error.code !== 'ER_DUP_FIELDNAME') {
      console.error('⚠️ Error al agregar checklist_history:', error.message);
    }
  }

  // Tabla para preferencias de Lab (Sector, Country, Checklist)
  await db.execute(`
    CREATE TABLE IF NOT EXISTS lab_preferences (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT NOT NULL UNIQUE,
      sector_analysis JSON DEFAULT NULL,
      country_analysis JSON DEFAULT NULL,
      checklist_history JSON DEFAULT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  // ─── Personal Hub Tables ──────────────────────────────────────────────────

  // Feature flags por usuario
  await db.execute(`
    CREATE TABLE IF NOT EXISTS features (
      id           INT AUTO_INCREMENT PRIMARY KEY,
      user_id      INT NOT NULL,
      feature_name VARCHAR(100) NOT NULL,
      enabled      TINYINT(1) NOT NULL DEFAULT 0,
      created_at   DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at   DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      UNIQUE KEY idx_user_feature (user_id, feature_name)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  // Hábitos
  await db.execute(`
    CREATE TABLE IF NOT EXISTS habits (
      id          INT AUTO_INCREMENT PRIMARY KEY,
      user_id     INT NOT NULL,
      name        VARCHAR(200) NOT NULL,
      description TEXT DEFAULT NULL,
      frequency   ENUM('daily','weekly') NOT NULL DEFAULT 'daily',
      days_of_week JSON DEFAULT NULL,
      target_time VARCHAR(5) DEFAULT NULL,
      color       VARCHAR(7) DEFAULT '#52B788',
      icon        VARCHAR(50) DEFAULT NULL,
      active      TINYINT(1) NOT NULL DEFAULT 1,
      created_at  DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at  DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      INDEX idx_user_habits (user_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  // Completados de hábitos (un registro por día/hábito)
  await db.execute(`
    CREATE TABLE IF NOT EXISTS habit_completions (
      id           INT AUTO_INCREMENT PRIMARY KEY,
      habit_id     INT NOT NULL,
      user_id      INT NOT NULL,
      completed_on DATE NOT NULL,
      created_at   DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (habit_id) REFERENCES habits(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      UNIQUE KEY idx_habit_date (habit_id, completed_on)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  // Objetivos personales
  await db.execute(`
    CREATE TABLE IF NOT EXISTS personal_goals (
      id          INT AUTO_INCREMENT PRIMARY KEY,
      user_id     INT NOT NULL,
      title       VARCHAR(300) NOT NULL,
      description TEXT DEFAULT NULL,
      category    ENUM('salud','carrera','aprendizaje','relaciones','viajes','desarrollo') NOT NULL DEFAULT 'desarrollo',
      progress    DECIMAL(5,2) NOT NULL DEFAULT 0,
      deadline    DATE DEFAULT NULL,
      status      ENUM('active','completed','paused','cancelled') NOT NULL DEFAULT 'active',
      created_at  DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at  DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      INDEX idx_user_goals (user_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  // Libros
  await db.execute(`
    CREATE TABLE IF NOT EXISTS books (
      id          INT AUTO_INCREMENT PRIMARY KEY,
      user_id     INT NOT NULL,
      title       VARCHAR(300) NOT NULL,
      author      VARCHAR(200) DEFAULT NULL,
      status      ENUM('pending','reading','completed') NOT NULL DEFAULT 'pending',
      progress    INT NOT NULL DEFAULT 0,
      total_pages INT DEFAULT NULL,
      notes       TEXT DEFAULT NULL,
      rating      TINYINT DEFAULT NULL,
      cover_url   VARCHAR(500) DEFAULT NULL,
      created_at  DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at  DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      INDEX idx_user_books (user_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  // Entrenamientos
  await db.execute(`
    CREATE TABLE IF NOT EXISTS workouts (
      id          INT AUTO_INCREMENT PRIMARY KEY,
      user_id     INT NOT NULL,
      type        VARCHAR(100) NOT NULL,
      duration    INT DEFAULT NULL,
      date        DATE NOT NULL,
      notes       TEXT DEFAULT NULL,
      created_at  DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      INDEX idx_user_workouts (user_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  // Idiomas
  await db.execute(`
    CREATE TABLE IF NOT EXISTS languages (
      id            INT AUTO_INCREMENT PRIMARY KEY,
      user_id       INT NOT NULL,
      language      VARCHAR(100) NOT NULL,
      level         ENUM('beginner','elementary','intermediate','upper_intermediate','advanced','proficient') NOT NULL DEFAULT 'beginner',
      hours_studied DECIMAL(8,2) NOT NULL DEFAULT 0,
      goal          TEXT DEFAULT NULL,
      created_at    DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at    DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      UNIQUE KEY idx_user_language (user_id, language)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  // Tareas
  await db.execute(`
    CREATE TABLE IF NOT EXISTS tasks (
      id          INT AUTO_INCREMENT PRIMARY KEY,
      user_id     INT NOT NULL,
      title       VARCHAR(300) NOT NULL,
      priority    ENUM('low','medium','high') NOT NULL DEFAULT 'medium',
      status      ENUM('pending','in_progress','completed') NOT NULL DEFAULT 'pending',
      deadline    DATE DEFAULT NULL,
      goal_id     INT DEFAULT NULL,
      created_at  DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at  DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (goal_id) REFERENCES personal_goals(id) ON DELETE SET NULL,
      INDEX idx_user_tasks (user_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  // Vocabulario
  await db.execute(`
    CREATE TABLE IF NOT EXISTS vocabulary (
      id            INT AUTO_INCREMENT PRIMARY KEY,
      user_id       INT NOT NULL,
      word          VARCHAR(255) NOT NULL,
      translation   VARCHAR(255) NOT NULL,
      language      VARCHAR(50) DEFAULT 'portugués',
      notes         TEXT,
      repetition    INT DEFAULT 0,
      ease_factor   FLOAT DEFAULT 2.5,
      interval_days INT DEFAULT 0,
      next_review   DATE,
      created_at    DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      INDEX idx_user_vocabulary (user_id, next_review)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  // Modelos Mentales
  await db.execute(`
    CREATE TABLE IF NOT EXISTS mental_models (
      id            INT AUTO_INCREMENT PRIMARY KEY,
      user_id       INT NOT NULL,
      concept_name  VARCHAR(255) NOT NULL,
      content       TEXT NOT NULL,
      book_title    VARCHAR(255) NOT NULL,
      author        VARCHAR(255) DEFAULT NULL,
      category      VARCHAR(100) DEFAULT NULL,
      repetition    INT DEFAULT 0,
      ease_factor   FLOAT DEFAULT 2.5,
      interval_days INT DEFAULT 0,
      next_review   DATE,
      created_at    DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at    DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      INDEX idx_user_mental_models (user_id, next_review)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  // Tarjetas de Ciberseguridad
  await db.execute(`
    CREATE TABLE IF NOT EXISTS cybersecurity_cards (
      id            INT AUTO_INCREMENT PRIMARY KEY,
      user_id       INT NOT NULL,
      concept_name  VARCHAR(255) NOT NULL,
      content       TEXT NOT NULL,
      topic         VARCHAR(255) DEFAULT NULL,
      author        VARCHAR(255) DEFAULT NULL,
      category      VARCHAR(100) DEFAULT NULL,
      repetition    INT DEFAULT 0,
      ease_factor   FLOAT DEFAULT 2.5,
      interval_days INT DEFAULT 0,
      next_review   DATE,
      created_at    DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at    DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      INDEX idx_user_cybersecurity (user_id, next_review)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  // Journals
  await db.execute(`
    CREATE TABLE IF NOT EXISTS journals (
      id          INT AUTO_INCREMENT PRIMARY KEY,
      user_id     INT NOT NULL,
      date        DATE NOT NULL,
      content     TEXT,
      created_at  DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at  DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      UNIQUE KEY idx_user_date (user_id, date)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  // Récords Personales (Fitness)
  await db.execute(`
    CREATE TABLE IF NOT EXISTS personal_records (
      id            INT AUTO_INCREMENT PRIMARY KEY,
      user_id       INT NOT NULL,
      exercise      VARCHAR(150) NOT NULL,
      record_value  VARCHAR(50) NOT NULL,
      record_date   DATE NOT NULL,
      created_at    DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at    DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      UNIQUE KEY idx_user_exercise (user_id, exercise)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  // Migración: Agregar days_of_week a habits
  try {
    await db.execute(`ALTER TABLE habits ADD COLUMN days_of_week JSON DEFAULT NULL;`);
    console.log('✅ Migración: Columna days_of_week agregada a habits');
  } catch (error) {
    if (error.code !== 'ER_DUP_FIELDNAME') {
      console.error('⚠️ Error al agregar days_of_week:', error.message);
    }
  }

  // Migración: Agregar target_time a habits
  try {
    await db.execute(`ALTER TABLE habits ADD COLUMN target_time VARCHAR(5) DEFAULT NULL;`);
    console.log('✅ Migración: Columna target_time agregada a habits');
  } catch (error) {
    if (error.code !== 'ER_DUP_FIELDNAME') {
      console.error('⚠️ Error al agregar target_time:', error.message);
    }
  }

  // Focus Sessions
  await db.execute(`
    CREATE TABLE IF NOT EXISTS focus_sessions (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT NOT NULL,
      description VARCHAR(300) NOT NULL,
      duration INT NOT NULL, /* minutes */
      session_date DATETIME NOT NULL,
      status ENUM('pending', 'completed', 'cancelled') NOT NULL DEFAULT 'pending',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      INDEX idx_user_sessions (user_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  // ─── Recetario Mediterráneo ──────────────────────────────────────────────────

  // Recetas mediterráneas
  await db.execute(`
    CREATE TABLE IF NOT EXISTS med_recipes (
      id                INT AUTO_INCREMENT PRIMARY KEY,
      user_id           INT NOT NULL,
      name              VARCHAR(300) NOT NULL,
      origin_country    VARCHAR(100) DEFAULT NULL,
      category          ENUM('desayuno','almuerzo','cena','snack','postre') NOT NULL DEFAULT 'almuerzo',
      prep_time         INT DEFAULT NULL,
      cook_time         INT DEFAULT NULL,
      difficulty        TINYINT DEFAULT 3,
      cost              ENUM('$','$$','$$$') DEFAULT '$$',
      servings          INT DEFAULT 2,
      calories          INT DEFAULT NULL,
      protein           DECIMAL(6,2) DEFAULT NULL,
      carbs             DECIMAL(6,2) DEFAULT NULL,
      fat               DECIMAL(6,2) DEFAULT NULL,
      fiber             DECIMAL(6,2) DEFAULT NULL,
      ingredients       JSON DEFAULT NULL,
      steps             JSON DEFAULT NULL,
      tips              JSON DEFAULT NULL,
      health_tags       JSON DEFAULT NULL,
      frequency         ENUM('diaria','varias_semana','semanal','ocasional') DEFAULT 'semanal',
      tags              JSON DEFAULT NULL,
      learning          JSON DEFAULT NULL,
      image_url         TEXT DEFAULT NULL,
      is_favorite       TINYINT(1) DEFAULT 0,
      created_at        DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at        DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      INDEX idx_user_recipes (user_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  // Historial de recetas cocinadas
  await db.execute(`
    CREATE TABLE IF NOT EXISTS med_cooking_history (
      id           INT AUTO_INCREMENT PRIMARY KEY,
      user_id      INT NOT NULL,
      recipe_id    INT NOT NULL,
      cooked_on    DATE NOT NULL,
      rating       TINYINT DEFAULT NULL,
      notes        TEXT DEFAULT NULL,
      would_change TEXT DEFAULT NULL,
      created_at   DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (recipe_id) REFERENCES med_recipes(id) ON DELETE CASCADE,
      INDEX idx_user_history (user_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  // Lista de compras mediterránea
  await db.execute(`
    CREATE TABLE IF NOT EXISTS med_shopping_list (
      id         INT AUTO_INCREMENT PRIMARY KEY,
      user_id    INT NOT NULL,
      name       VARCHAR(200) NOT NULL,
      qty        VARCHAR(50) DEFAULT NULL,
      unit       VARCHAR(50) DEFAULT NULL,
      category   VARCHAR(100) DEFAULT 'otros',
      recipe_id  INT DEFAULT NULL,
      checked    TINYINT(1) DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (recipe_id) REFERENCES med_recipes(id) ON DELETE SET NULL,
      INDEX idx_user_shopping (user_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  // Objetivos semanales mediterráneos
  await db.execute(`
    CREATE TABLE IF NOT EXISTS med_weekly_goals (
      id            INT AUTO_INCREMENT PRIMARY KEY,
      user_id       INT NOT NULL,
      week_start    DATE NOT NULL,
      fish_count    INT DEFAULT 0,
      legumes_count INT DEFAULT 0,
      fruit_days    JSON DEFAULT NULL,
      veggie_days   JSON DEFAULT NULL,
      created_at    DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at    DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      UNIQUE KEY idx_user_week (user_id, week_start)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  // Alertas de Mercado
  await db.execute(`
    CREATE TABLE IF NOT EXISTS market_alerts (
      id            INT AUTO_INCREMENT PRIMARY KEY,
      user_id       INT NOT NULL,
      symbol        VARCHAR(20) NOT NULL,
      target_price  DECIMAL(15, 6) DEFAULT NULL,
      condition_type ENUM('above', 'below', 'ema21_above') NOT NULL,
      is_active     TINYINT(1) NOT NULL DEFAULT 1,
      notes         TEXT DEFAULT NULL,
      email_enabled TINYINT(1) NOT NULL DEFAULT 0,
      email_recipient VARCHAR(255) DEFAULT NULL,
      email_subject VARCHAR(255) DEFAULT NULL,
      email_template TEXT DEFAULT NULL,
      email_includes TEXT DEFAULT NULL,
      email_image_url VARCHAR(255) DEFAULT NULL,
      created_at    DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at    DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      INDEX idx_user_alerts (user_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  // Compatibilidad con alertas existentes: la EMA utiliza un objetivo dinámico.
  const [alertColumns] = await db.query('SHOW COLUMNS FROM market_alerts');
  if (!alertColumns.find(column => column.Field === 'condition_type')?.Type.includes('ema21_above')
      || alertColumns.find(column => column.Field === 'target_price')?.Null !== 'YES') {
    await db.execute(`ALTER TABLE market_alerts
      MODIFY COLUMN target_price DECIMAL(15, 6) DEFAULT NULL,
      MODIFY COLUMN condition_type ENUM('above', 'below', 'ema21_above') NOT NULL`);
  }

  // Migración: Agregar columnas de Email a market_alerts (por si la tabla ya existía)
  try {
    await db.execute(`
      ALTER TABLE market_alerts 
      ADD COLUMN email_enabled TINYINT(1) NOT NULL DEFAULT 0 AFTER notes,
      ADD COLUMN email_recipient VARCHAR(255) DEFAULT NULL AFTER email_enabled,
      ADD COLUMN email_subject VARCHAR(255) DEFAULT NULL AFTER email_recipient,
      ADD COLUMN email_template TEXT DEFAULT NULL AFTER email_subject,
      ADD COLUMN email_includes TEXT DEFAULT NULL AFTER email_template;
    `);
    console.log('✅ Migración: Columnas de Email agregadas a market_alerts');
  } catch (error) {
    if (error.code !== 'ER_DUP_FIELDNAME') {
      console.error('⚠️ Error al intentar agregar columnas de Email a market_alerts:', error.message);
    }
  }

  // Migración: Agregar columna email_image_url
  try {
    await db.execute(`
      ALTER TABLE market_alerts 
      ADD COLUMN email_image_url VARCHAR(255) DEFAULT NULL AFTER email_includes;
    `);
    console.log('✅ Migración: Columna email_image_url agregada a market_alerts');
  } catch (error) {
    if (error.code !== 'ER_DUP_FIELDNAME') {
      console.error('⚠️ Error al agregar email_image_url:', error.message);
    }
  }

  // ─── Market Data Sync ────────────────────────────────────────────────────────

  // Símbolos rastreados en background
  await db.execute(`
    CREATE TABLE IF NOT EXISTS tracked_symbols (
      symbol VARCHAR(20) PRIMARY KEY,
      name VARCHAR(100) DEFAULT NULL,
      exchange VARCHAR(50) DEFAULT NULL,
      market VARCHAR(50) DEFAULT NULL,
      enabled TINYINT(1) DEFAULT 1,
      priority INT DEFAULT 2,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  // Snapshot del mercado
  await db.execute(`
    CREATE TABLE IF NOT EXISTS market_snapshot (
      symbol VARCHAR(20) PRIMARY KEY,
      price DECIMAL(15, 6) DEFAULT NULL,
      change_amount DECIMAL(15, 6) DEFAULT NULL,
      change_percent DECIMAL(10, 4) DEFAULT NULL,
      ema21_distance DECIMAL(10, 4) DEFAULT NULL,
      ema_updated_at DATETIME DEFAULT NULL,
      rsi_weekly DECIMAL(10, 2) DEFAULT NULL,
      rsi_previous DECIMAL(10, 2) DEFAULT NULL,
      rsi_delta DECIMAL(10, 2) DEFAULT NULL,
      rsi_updated_at DATETIME DEFAULT NULL,
      macd_weekly DECIMAL(10, 2) DEFAULT NULL,
      macd_signal DECIMAL(10, 2) DEFAULT NULL,
      macd_hist DECIMAL(10, 2) DEFAULT NULL,
      macd_prev_weekly DECIMAL(10, 2) DEFAULT NULL,
      macd_prev_signal DECIMAL(10, 2) DEFAULT NULL,
      macd_prev_hist DECIMAL(10, 2) DEFAULT NULL,
      setup_state VARCHAR(50) DEFAULT NULL,
      setup_verdict VARCHAR(255) DEFAULT NULL,
      setup_factors JSON DEFAULT NULL,
      op_score INT DEFAULT NULL,
      op_score_conclusions JSON DEFAULT NULL,
      source VARCHAR(50) DEFAULT NULL,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      status ENUM('LIVE', 'STALE', 'ERROR', 'SYNCING') DEFAULT 'LIVE',
      FOREIGN KEY (symbol) REFERENCES tracked_symbols(symbol) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  try {
    await db.execute('ALTER TABLE market_snapshot ADD COLUMN max_drawdown_52w DECIMAL(10,4) DEFAULT NULL');
  } catch (error) {
    if (error.code !== 'ER_DUP_FIELDNAME') throw error;
  }

  try {
    await db.execute('ALTER TABLE market_snapshot ADD COLUMN quote_time BIGINT UNSIGNED DEFAULT NULL');
  } catch (error) {
    if (error.code !== 'ER_DUP_FIELDNAME') throw error;
  }

  try {
    await db.execute(`
      ALTER TABLE market_snapshot 
      ADD COLUMN ema_updated_at DATETIME DEFAULT NULL AFTER ema21_distance;
    `);
  } catch (error) {
    if (error.code !== 'ER_DUP_FIELDNAME') {
      console.error('⚠️ Error al intentar agregar ema_updated_at:', error.message);
    }
  }

  // Migración: Agregar columnas RSI a market_snapshot
  try {
    await db.execute(`
      ALTER TABLE market_snapshot 
      ADD COLUMN rsi_weekly DECIMAL(10, 2) DEFAULT NULL AFTER ema_updated_at,
      ADD COLUMN rsi_previous DECIMAL(10, 2) DEFAULT NULL AFTER rsi_weekly,
      ADD COLUMN rsi_delta DECIMAL(10, 2) DEFAULT NULL AFTER rsi_previous,
      ADD COLUMN rsi_updated_at DATETIME DEFAULT NULL AFTER rsi_delta;
    `);
    console.log('✅ Migración: Columnas de RSI agregadas a market_snapshot');
  } catch (error) {
    if (error.code !== 'ER_DUP_FIELDNAME') {
      console.error('⚠️ Error al intentar agregar columnas de RSI:', error.message);
    }
  }

  // Migración: Agregar columnas Setup a market_snapshot
  try {
    await db.execute(`
      ALTER TABLE market_snapshot 
      ADD COLUMN setup_state VARCHAR(50) DEFAULT NULL AFTER drawdown_52w,
      ADD COLUMN setup_verdict VARCHAR(255) DEFAULT NULL AFTER setup_state,
      ADD COLUMN setup_factors JSON DEFAULT NULL AFTER setup_verdict;
    `);
    console.log('✅ Migración: Columnas de Setup agregadas a market_snapshot');
  } catch (error) {
    if (error.code !== 'ER_DUP_FIELDNAME') {
      console.error('⚠️ Error al intentar agregar columnas de Setup:', error.message);
    }
  }

  // Migración: Agregar columnas de OP Score a market_snapshot
  try {
    await db.execute(`
      ALTER TABLE market_snapshot 
      ADD COLUMN op_score INT DEFAULT NULL AFTER setup_factors,
      ADD COLUMN op_score_conclusions JSON DEFAULT NULL AFTER op_score;
    `);
    console.log('✅ Migración: Columnas de OP Score agregadas a market_snapshot');
  } catch (error) {
    if (error.code !== 'ER_DUP_FIELDNAME') {
      console.error('⚠️ Error al intentar agregar columnas de OP Score:', error.message);
    }
  }

  // Migración: Agregar columnas MACD a market_snapshot
  try {
    await db.execute(`
      ALTER TABLE market_snapshot 
      ADD COLUMN macd_weekly DECIMAL(10, 2) DEFAULT NULL AFTER rsi_updated_at,
      ADD COLUMN macd_signal DECIMAL(10, 2) DEFAULT NULL AFTER macd_weekly,
      ADD COLUMN macd_hist DECIMAL(10, 2) DEFAULT NULL AFTER macd_signal,
      ADD COLUMN macd_prev_weekly DECIMAL(10, 2) DEFAULT NULL AFTER macd_hist,
      ADD COLUMN macd_prev_signal DECIMAL(10, 2) DEFAULT NULL AFTER macd_prev_weekly,
      ADD COLUMN macd_prev_hist DECIMAL(10, 2) DEFAULT NULL AFTER macd_prev_signal;
    `);
    console.log('✅ Migración: Columnas de MACD agregadas a market_snapshot');
  } catch (error) {
    if (error.code !== 'ER_DUP_FIELDNAME') {
      console.error('⚠️ Error al intentar agregar columnas de MACD:', error.message);
    }
  }

  // Migración: Agregar columna drawdown_52w a market_snapshot
  try {
    await db.execute(`
      ALTER TABLE market_snapshot 
      ADD COLUMN drawdown_52w DECIMAL(10, 4) DEFAULT NULL AFTER macd_prev_hist;
    `);
    console.log('✅ Migración: Columna drawdown_52w agregada a market_snapshot');
  } catch (error) {
    if (error.code !== 'ER_DUP_FIELDNAME') {
      console.error('⚠️ Error al intentar agregar columna drawdown_52w:', error.message);
    }
  }

  for (const definition of ['next_earnings_date DATE', 'earnings_updated_at DATETIME']) {
    try {
      await db.execute(`ALTER TABLE tracked_symbols ADD COLUMN ${definition} DEFAULT NULL`);
    } catch (error) {
      if (error.code !== 'ER_DUP_FIELDNAME') throw error;
    }
  }

  // Migración: Agregar columna index_symbol a tracked_symbols
  try {
    await db.execute(`
      ALTER TABLE tracked_symbols 
      ADD COLUMN index_symbol VARCHAR(20) DEFAULT NULL AFTER market;
    `);
    console.log('✅ Migración: Columna index_symbol agregada a tracked_symbols');
  } catch (error) {
    if (error.code !== 'ER_DUP_FIELDNAME') {
      console.error('⚠️ Error al intentar agregar columna index_symbol:', error.message);
    }
  }

  // Migración: Agregar columnas de Relative Strength a market_snapshot
  try {
    await db.execute(`
      ALTER TABLE market_snapshot 
      ADD COLUMN rs_value DECIMAL(10, 4) DEFAULT NULL AFTER drawdown_52w,
      ADD COLUMN rs_previous DECIMAL(10, 4) DEFAULT NULL AFTER rs_value,
      ADD COLUMN rs_state VARCHAR(50) DEFAULT NULL AFTER rs_previous,
      ADD COLUMN rs_updated_at DATETIME DEFAULT NULL AFTER rs_state;
    `);
    console.log('✅ Migración: Columnas de Relative Strength agregadas a market_snapshot');
  } catch (error) {
    if (error.code !== 'ER_DUP_FIELDNAME') {
      console.error('⚠️ Error al intentar agregar columnas de RS:', error.message);
    }
  }
  // Migración: Agregar columna de Market Regime a market_snapshot
  try {
    await db.execute(`
      ALTER TABLE market_snapshot 
      ADD COLUMN market_regime VARCHAR(20) DEFAULT NULL AFTER rs_updated_at;
    `);
    console.log('✅ Migración: Columna market_regime agregada a market_snapshot');
  } catch (error) {
    if (error.code !== 'ER_DUP_FIELDNAME') {
      console.error('⚠️ Error al intentar agregar columna market_regime:', error.message);
    }
  }

  // ─── Portfolio Planner ─────────────────────────────────────────────────────

  // Planes de cartera hipotéticos
  await db.execute(`
    CREATE TABLE IF NOT EXISTS portfolio_plans (
      id          INT AUTO_INCREMENT PRIMARY KEY,
      user_id     INT NOT NULL,
      title       VARCHAR(255) NOT NULL,
      target_date DATE DEFAULT NULL,
      notes       TEXT DEFAULT NULL,
      created_at  DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at  DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      INDEX idx_user_plans (user_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  // Items dentro de cada plan (instrumentos con % asignado)
  await db.execute(`
    CREATE TABLE IF NOT EXISTS portfolio_plan_items (
      id         INT AUTO_INCREMENT PRIMARY KEY,
      plan_id    INT NOT NULL,
      symbol     VARCHAR(50) NOT NULL,
      label      VARCHAR(100) DEFAULT NULL,
      percentage DECIMAL(5,2) NOT NULL DEFAULT 0,
      color      VARCHAR(10) DEFAULT '#3b82f6',
      is_bought  TINYINT(1) NOT NULL DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (plan_id) REFERENCES portfolio_plans(id) ON DELETE CASCADE,
      INDEX idx_plan_items (plan_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  // ─── Knowledge Hub Tables ──────────────────────────────────────────────────

  // Áreas de conocimiento
  await db.execute(`
    CREATE TABLE IF NOT EXISTS knowledge_areas (
      id          INT AUTO_INCREMENT PRIMARY KEY,
      user_id     INT NOT NULL,
      name        VARCHAR(150) NOT NULL,
      description TEXT DEFAULT NULL,
      icon        VARCHAR(50) DEFAULT 'Folder',
      color       VARCHAR(20) DEFAULT '#8b5cf6',
      sort_order  INT DEFAULT 0,
      created_at  DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at  DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      INDEX idx_area_user (user_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  // Categorías jerárquicas
  await db.execute(`
    CREATE TABLE IF NOT EXISTS knowledge_categories (
      id          INT AUTO_INCREMENT PRIMARY KEY,
      user_id     INT NOT NULL,
      area_id     INT NOT NULL,
      parent_id   INT DEFAULT NULL,
      name        VARCHAR(150) NOT NULL,
      description TEXT DEFAULT NULL,
      sort_order  INT DEFAULT 0,
      created_at  DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at  DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (area_id) REFERENCES knowledge_areas(id) ON DELETE CASCADE,
      FOREIGN KEY (parent_id) REFERENCES knowledge_categories(id) ON DELETE CASCADE,
      INDEX idx_cat_user (user_id),
      INDEX idx_cat_area (area_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  // Notas
  await db.execute(`
    CREATE TABLE IF NOT EXISTS knowledge_notes (
      id                  INT AUTO_INCREMENT PRIMARY KEY,
      user_id             INT NOT NULL,
      title               VARCHAR(255) NOT NULL,
      content             LONGTEXT DEFAULT NULL,
      content_format      VARCHAR(20) DEFAULT 'markdown',
      primary_category_id INT DEFAULT NULL,
      note_type           VARCHAR(50) DEFAULT 'note',
      status              ENUM('draft', 'published', 'archived') DEFAULT 'published',
      is_favorite         TINYINT(1) DEFAULT 0,
      pinned              TINYINT(1) DEFAULT 0,
      created_at          DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at          DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      archived_at         DATETIME DEFAULT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (primary_category_id) REFERENCES knowledge_categories(id) ON DELETE SET NULL,
      INDEX idx_note_user (user_id),
      INDEX idx_note_cat (primary_category_id),
      INDEX idx_note_updated (updated_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  // Asociación secundaria Nota - Áreas
  await db.execute(`
    CREATE TABLE IF NOT EXISTS knowledge_note_areas (
      note_id INT NOT NULL,
      area_id INT NOT NULL,
      PRIMARY KEY (note_id, area_id),
      FOREIGN KEY (note_id) REFERENCES knowledge_notes(id) ON DELETE CASCADE,
      FOREIGN KEY (area_id) REFERENCES knowledge_areas(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  // Etiquetas / Tags
  await db.execute(`
    CREATE TABLE IF NOT EXISTS knowledge_tags (
      id         INT AUTO_INCREMENT PRIMARY KEY,
      user_id    INT NOT NULL,
      name       VARCHAR(100) NOT NULL,
      color      VARCHAR(20) DEFAULT '#8b5cf6',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      UNIQUE KEY idx_user_tag (user_id, name)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  // Asociación Nota - Tags
  await db.execute(`
    CREATE TABLE IF NOT EXISTS knowledge_note_tags (
      note_id INT NOT NULL,
      tag_id  INT NOT NULL,
      PRIMARY KEY (note_id, tag_id),
      FOREIGN KEY (note_id) REFERENCES knowledge_notes(id) ON DELETE CASCADE,
      FOREIGN KEY (tag_id) REFERENCES knowledge_tags(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  // Relaciones explícitas e internas entre notas
  await db.execute(`
    CREATE TABLE IF NOT EXISTS knowledge_relations (
      id             INT AUTO_INCREMENT PRIMARY KEY,
      user_id        INT NOT NULL,
      source_note_id INT NOT NULL,
      target_note_id INT NOT NULL,
      relation_type  VARCHAR(50) NOT NULL DEFAULT 'related_to',
      origin         ENUM('manual', 'imported', 'ai_approved', 'ai_suggested') DEFAULT 'manual',
      description    TEXT DEFAULT NULL,
      created_at     DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (source_note_id) REFERENCES knowledge_notes(id) ON DELETE CASCADE,
      FOREIGN KEY (target_note_id) REFERENCES knowledge_notes(id) ON DELETE CASCADE,
      UNIQUE KEY idx_relation_unique (user_id, source_note_id, target_note_id, relation_type)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  // Inbox & Recursos capturados
  await db.execute(`
    CREATE TABLE IF NOT EXISTS knowledge_resources (
      id                      INT AUTO_INCREMENT PRIMARY KEY,
      user_id                 INT NOT NULL,
      note_id                 INT DEFAULT NULL,
      url                     VARCHAR(1000) DEFAULT NULL,
      resource_type           ENUM('text', 'url', 'idea', 'document', 'pdf', 'image') DEFAULT 'text',
      title                   VARCHAR(255) NOT NULL,
      source_name             VARCHAR(150) DEFAULT NULL,
      raw_content             LONGTEXT DEFAULT NULL,
      ai_summary              TEXT DEFAULT NULL,
      ai_suggested_area_id    INT DEFAULT NULL,
      ai_suggested_category_id INT DEFAULT NULL,
      ai_suggested_tags       JSON DEFAULT NULL,
      status                  ENUM('inbox', 'processed', 'archived') DEFAULT 'inbox',
      metadata                JSON DEFAULT NULL,
      created_at              DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (note_id) REFERENCES knowledge_notes(id) ON DELETE SET NULL,
      INDEX idx_res_user (user_id, status)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  // Archivos adjuntos
  await db.execute(`
    CREATE TABLE IF NOT EXISTS knowledge_attachments (
      id           INT AUTO_INCREMENT PRIMARY KEY,
      user_id      INT NOT NULL,
      note_id      INT DEFAULT NULL,
      filename     VARCHAR(255) NOT NULL,
      storage_path VARCHAR(500) NOT NULL,
      mime_type    VARCHAR(100) DEFAULT NULL,
      file_size    INT DEFAULT NULL,
      created_at   DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (note_id) REFERENCES knowledge_notes(id) ON DELETE CASCADE,
      INDEX idx_attach_user (user_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  // Embeddings semánticos
  await db.execute(`
    CREATE TABLE IF NOT EXISTS knowledge_embeddings (
      id              INT AUTO_INCREMENT PRIMARY KEY,
      user_id         INT NOT NULL,
      note_id         INT NOT NULL,
      embedding       JSON NOT NULL,
      embedding_model VARCHAR(100) DEFAULT 'text-embedding-3-small',
      updated_at      DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (note_id) REFERENCES knowledge_notes(id) ON DELETE CASCADE,
      UNIQUE KEY idx_note_embedding (note_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  // Sugerencias de IA (relaciones o clasificaciones)
  await db.execute(`
    CREATE TABLE IF NOT EXISTS knowledge_ai_suggestions (
      id              INT AUTO_INCREMENT PRIMARY KEY,
      user_id         INT NOT NULL,
      source_note_id  INT NOT NULL,
      target_note_id  INT DEFAULT NULL,
      suggestion_type VARCHAR(50) NOT NULL,
      explanation     TEXT DEFAULT NULL,
      status          ENUM('pending', 'approved', 'rejected') DEFAULT 'pending',
      created_at      DATETIME DEFAULT CURRENT_TIMESTAMP,
      reviewed_at     DATETIME DEFAULT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (source_note_id) REFERENCES knowledge_notes(id) ON DELETE CASCADE,
      FOREIGN KEY (target_note_id) REFERENCES knowledge_notes(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  // Historial de versiones de notas
  await db.execute(`
    CREATE TABLE IF NOT EXISTS knowledge_note_versions (
      id         INT AUTO_INCREMENT PRIMARY KEY,
      user_id    INT NOT NULL,
      note_id    INT NOT NULL,
      title      VARCHAR(255) NOT NULL,
      content    LONGTEXT DEFAULT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (note_id) REFERENCES knowledge_notes(id) ON DELETE CASCADE,
      INDEX idx_version_note (note_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  // Repertorio de Guitarra — Categorías
  await db.execute(`
    CREATE TABLE IF NOT EXISTS repertoire_categories (
      id         INT AUTO_INCREMENT PRIMARY KEY,
      user_id    INT NOT NULL,
      name       VARCHAR(100) NOT NULL,
      color      VARCHAR(24) DEFAULT '#f59e0b',
      sort_order INT DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      UNIQUE KEY uniq_repertoire_user_cat (user_id, name),
      INDEX idx_repertoire_cat_user (user_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  // Repertorio de Guitarra — Canciones
  await db.execute(`
    CREATE TABLE IF NOT EXISTS repertoire_songs (
      id          INT AUTO_INCREMENT PRIMARY KEY,
      user_id     INT NOT NULL,
      category_id INT NOT NULL,
      title       VARCHAR(255) NOT NULL,
      artist      VARCHAR(255) DEFAULT NULL,
      tuning      VARCHAR(60) DEFAULT 'Estándar',
      capo        VARCHAR(30) DEFAULT NULL,
      status      ENUM('ready', 'practicing', 'wishlist') DEFAULT 'ready',
      tab_url     VARCHAR(500) DEFAULT NULL,
      notes       TEXT DEFAULT NULL,
      created_at  DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (category_id) REFERENCES repertoire_categories(id) ON DELETE CASCADE,
      INDEX idx_repertoire_song_user (user_id, category_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  // Insights congelados post-salida (ventana fija 3d / 5d por venta)
  await db.execute(`
    CREATE TABLE IF NOT EXISTS trade_exit_insights (
      id                     INT AUTO_INCREMENT PRIMARY KEY,
      trade_id               INT NOT NULL,
      user_id                INT NOT NULL,
      symbol                 VARCHAR(30) NOT NULL,
      window_days            TINYINT NOT NULL DEFAULT 5,
      exit_date              DATE NOT NULL,
      exit_price             DECIMAL(15, 6) NOT NULL,
      target_date            DATE NOT NULL,
      target_close           DECIMAL(15, 6) NOT NULL,
      sessions_elapsed       TINYINT NOT NULL,
      is_final               TINYINT(1) NOT NULL DEFAULT 0,
      stock_return_pct       DECIMAL(10, 4) NOT NULL,
      window_low             DECIMAL(15, 6) DEFAULT NULL,
      window_high            DECIMAL(15, 6) DEFAULT NULL,
      max_drop_pct           DECIMAL(10, 4) DEFAULT NULL,
      max_rally_pct          DECIMAL(10, 4) DEFAULT NULL,
      benchmark_symbol       VARCHAR(30) DEFAULT NULL,
      benchmark_return_pct   DECIMAL(10, 4) DEFAULT NULL,
      relative_vs_benchmark  DECIMAL(10, 4) DEFAULT NULL,
      computed_at            DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at             DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (trade_id) REFERENCES trades(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      UNIQUE KEY uniq_trade_window (trade_id, window_days),
      INDEX idx_user_window (user_id, window_days)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  // Day Review diario del portafolio (cierre automático 18:00 AR + notas)
  await db.execute(`
    CREATE TABLE IF NOT EXISTS daily_portfolio_reviews (
      id                 INT AUTO_INCREMENT PRIMARY KEY,
      user_id            INT NOT NULL,
      account_type       ENUM('propia', 'compartida') NOT NULL DEFAULT 'propia',
      review_date        DATE NOT NULL,
      portfolio_gain_pct DECIMAL(10, 4) DEFAULT NULL,
      qqq_gain_pct       DECIMAL(10, 4) DEFAULT NULL,
      spy_gain_pct       DECIMAL(10, 4) DEFAULT NULL,
      diff_vs_spy_pct    DECIMAL(10, 4) DEFAULT NULL,
      covered_weight     DECIMAL(8, 2) DEFAULT NULL,
      note               TEXT DEFAULT NULL,
      is_auto_captured   TINYINT(1) NOT NULL DEFAULT 0,
      captured_at        DATETIME DEFAULT NULL,
      created_at         DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at         DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      UNIQUE KEY uniq_user_account_date (user_id, account_type, review_date),
      INDEX idx_day_review_lookup (user_id, account_type, review_date)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  console.log('✅ Base de datos inicializada correctamente');
}

module.exports = { getPool, initializeDatabase };
