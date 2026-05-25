const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const dbPath = path.join(__dirname, 'dental_sim.db');
const db = new sqlite3.Database(dbPath);

const SCHEMA_VERSION = 2;

db.serialize(() => {
  db.run(`
    CREATE TABLE IF NOT EXISTS snapshots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      bite_force REAL NOT NULL,
      lateral_movement REAL NOT NULL,
      food_hardness REAL NOT NULL,
      wear_data TEXT NOT NULL,
      stress_data TEXT NOT NULL,
      sample_count INTEGER DEFAULT 25,
      schema_version INTEGER DEFAULT 2,
      simulation_time REAL DEFAULT 0,
      total_wear REAL DEFAULT 0
    )
  `);
  
  db.run(`
    CREATE TABLE IF NOT EXISTS occlusion_params (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      param_name TEXT UNIQUE NOT NULL,
      param_value REAL NOT NULL,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);
  
  db.run(`
    CREATE TABLE IF NOT EXISTS wear_analytics (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      snapshot_id INTEGER,
      tooth_id TEXT NOT NULL,
      cusp_index INTEGER NOT NULL,
      total_wear REAL NOT NULL,
      max_depth REAL NOT NULL,
      sliding_distance REAL NOT NULL,
      contact_area REAL DEFAULT 0,
      max_stress REAL DEFAULT 0,
      sample_variance REAL DEFAULT 0,
      FOREIGN KEY (snapshot_id) REFERENCES snapshots(id) ON DELETE CASCADE
    )
  `);
  
  db.run(`CREATE INDEX IF NOT EXISTS idx_wear_analytics_snapshot ON wear_analytics(snapshot_id)`);
  db.run(`CREATE INDEX IF NOT EXISTS idx_wear_analytics_tooth ON wear_analytics(tooth_id)`);
  
  db.run(`
    CREATE TABLE IF NOT EXISTS simulation_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
      event_type TEXT NOT NULL,
      duration_ms REAL,
      details TEXT
    )
  `);
});

function validateWearData(wearData) {
  if (!wearData || typeof wearData !== 'object') {
    throw new Error('磨损数据格式无效');
  }
  
  const toothIds = Object.keys(wearData);
  if (toothIds.length !== 32) {
    throw new Error(`牙齿数量不正确: ${toothIds.length}, 应为32`);
  }
  
  toothIds.forEach(toothId => {
    const toothData = wearData[toothId];
    if (!toothData.cusps || !Array.isArray(toothData.cusps)) {
      throw new Error(`牙齿 ${toothId} 缺少牙尖数据`);
    }
    
    toothData.cusps.forEach((cusp, idx) => {
      if (!cusp.samples || !Array.isArray(cusp.samples)) {
        throw new Error(`牙齿 ${toothId} 牙尖 ${idx} 缺少采样数据`);
      }
      
      if (cusp.samples.length < 5) {
        throw new Error(`牙齿 ${toothId} 牙尖 ${idx} 采样点数不足: ${cusp.samples.length}`);
      }
      
      cusp.samples.forEach((sample, sIdx) => {
        if (typeof sample !== 'number' || sample < 0) {
          throw new Error(`牙齿 ${toothId} 牙尖 ${idx} 采样点 ${sIdx} 无效: ${sample}`);
        }
      });
    });
  });
  
  return true;
}

function calculateWearAnalytics(wearData) {
  const analytics = [];
  
  Object.keys(wearData).forEach(toothId => {
    const toothData = wearData[toothId];
    toothData.cusps.forEach((cusp, cuspIndex) => {
      const samples = cusp.samples || [];
      const mean = samples.reduce((a, b) => a + b, 0) / samples.length;
      const variance = samples.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / samples.length;
      
      analytics.push({
        toothId,
        cuspIndex,
        totalWear: cusp.total || 0,
        maxDepth: cusp.maxDepth || 0,
        slidingDistance: cusp.slidingDistance || 0,
        contactArea: cusp.contactArea || 0,
        maxStress: cusp.maxStress || 0,
        sampleVariance: variance
      });
    });
  });
  
  return analytics;
}

function saveSnapshot(data) {
  return new Promise((resolve, reject) => {
    try {
      validateWearData(data.wearData);
      
      const analytics = calculateWearAnalytics(data.wearData);
      const sampleCount = data.wearData[Object.keys(data.wearData)[0]]?.cusps[0]?.samples?.length || 5;
      const totalWear = Object.values(data.wearData).reduce((sum, t) => sum + (t.total || 0), 0);
      
      const stmt = db.prepare(`
        INSERT INTO snapshots (
          name, bite_force, lateral_movement, food_hardness, 
          wear_data, stress_data, sample_count, schema_version, 
          simulation_time, total_wear
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      
      stmt.run(
        data.name,
        data.biteForce,
        data.lateralMovement,
        data.foodHardness,
        JSON.stringify(data.wearData),
        JSON.stringify(data.stressData),
        sampleCount,
        SCHEMA_VERSION,
        data.simulationTime || 0,
        totalWear,
        function(err) {
          if (err) {
            reject(err);
            return;
          }
          
          const snapshotId = this.lastID;
          
          const analyticsStmt = db.prepare(`
            INSERT INTO wear_analytics (
              snapshot_id, tooth_id, cusp_index, total_wear, 
              max_depth, sliding_distance, contact_area, 
              max_stress, sample_variance
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
          `);
          
          db.serialize(() => {
            analytics.forEach(a => {
              analyticsStmt.run(
                snapshotId, a.toothId, a.cuspIndex, a.totalWear,
                a.maxDepth, a.slidingDistance, a.contactArea,
                a.maxStress, a.sampleVariance
              );
            });
          });
          
          resolve(snapshotId);
        }
      );
    } catch (err) {
      reject(err);
    }
  });
}

function getAllSnapshots() {
  return new Promise((resolve, reject) => {
    db.all(`
      SELECT id, name, created_at, bite_force, lateral_movement, 
             food_hardness, sample_count, simulation_time, total_wear
      FROM snapshots
      ORDER BY created_at DESC
    `, (err, rows) => {
      if (err) reject(err);
      else resolve(rows);
    });
  });
}

function getSnapshot(id) {
  return new Promise((resolve, reject) => {
    db.get('SELECT * FROM snapshots WHERE id = ?', [id], (err, row) => {
      if (err) {
        reject(err);
        return;
      }
      
      if (row) {
        try {
          row.wear_data = JSON.parse(row.wear_data);
          row.stress_data = JSON.parse(row.stress_data);
        } catch (parseErr) {
          reject(new Error('解析快照数据失败: ' + parseErr.message));
          return;
        }
      }
      
      resolve(row);
    });
  });
}

function getSnapshotAnalytics(id) {
  return new Promise((resolve, reject) => {
    db.all(`
      SELECT * FROM wear_analytics WHERE snapshot_id = ? ORDER BY tooth_id, cusp_index
    `, [id], (err, rows) => {
      if (err) reject(err);
      else resolve(rows);
    });
  });
}

function deleteSnapshot(id) {
  return new Promise((resolve, reject) => {
    db.serialize(() => {
      db.run('DELETE FROM wear_analytics WHERE snapshot_id = ?', [id]);
      db.run('DELETE FROM snapshots WHERE id = ?', [id], function(err) {
        if (err) reject(err);
        else resolve({ changes: this.changes });
      });
    });
  });
}

function saveParam(name, value) {
  return new Promise((resolve, reject) => {
    if (typeof value !== 'number') {
      reject(new Error('参数值必须为数字'));
      return;
    }
    
    db.run(`
      INSERT INTO occlusion_params (param_name, param_value)
      VALUES (?, ?)
      ON CONFLICT(param_name) DO UPDATE SET
        param_value = excluded.param_value,
        updated_at = CURRENT_TIMESTAMP
    `, [name, value], function(err) {
      if (err) reject(err);
      else resolve({ lastID: this.lastID, changes: this.changes });
    });
  });
}

function getAllParams() {
  return new Promise((resolve, reject) => {
    db.all('SELECT * FROM occlusion_params', (err, rows) => {
      if (err) reject(err);
      else resolve(rows);
    });
  });
}

function logSimulationEvent(eventType, durationMs, details = '') {
  return new Promise((resolve, reject) => {
    db.run(
      'INSERT INTO simulation_logs (event_type, duration_ms, details) VALUES (?, ?, ?)',
      [eventType, durationMs, details],
      function(err) {
        if (err) reject(err);
        else resolve(this.lastID);
      }
    );
  });
}

function getSimulationStats() {
  return new Promise((resolve, reject) => {
    db.get(`
      SELECT 
        COUNT(*) as total_snapshots,
        AVG(total_wear) as avg_total_wear,
        MAX(total_wear) as max_total_wear,
        AVG(bite_force) as avg_bite_force
      FROM snapshots
    `, (err, row) => {
      if (err) reject(err);
      else resolve(row);
    });
  });
}

module.exports = {
  saveSnapshot,
  getAllSnapshots,
  getSnapshot,
  getSnapshotAnalytics,
  deleteSnapshot,
  saveParam,
  getAllParams,
  logSimulationEvent,
  getSimulationStats,
  validateWearData,
  SCHEMA_VERSION
};
