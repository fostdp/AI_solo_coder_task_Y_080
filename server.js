const express = require('express');
const cors = require('cors');
const path = require('path');
const db = require('./database');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.static('public'));

app.use((req, res, next) => {
  console.log(`${new Date().toISOString()} - ${req.method} ${req.path}`);
  next();
});

app.get('/api/health', (req, res) => {
  res.json({ 
    status: 'ok', 
    timestamp: new Date().toISOString(),
    schemaVersion: db.SCHEMA_VERSION
  });
});

app.post('/api/snapshots', async (req, res) => {
  const startTime = Date.now();
  try {
    const { name, biteForce, lateralMovement, foodHardness, wearData, stressData, simulationTime } = req.body;
    
    if (!name || !wearData || !stressData) {
      return res.status(400).json({ error: '缺少必要参数' });
    }
    
    const snapshotId = await db.saveSnapshot({
      name,
      biteForce,
      lateralMovement,
      foodHardness,
      wearData,
      stressData,
      simulationTime
    });
    
    const duration = Date.now() - startTime;
    await db.logSimulationEvent('save_snapshot', duration, `snapshot_${snapshotId}`);
    
    res.json({ 
      success: true, 
      id: snapshotId,
      durationMs: duration
    });
  } catch (error) {
    console.error('保存快照失败:', error);
    res.status(400).json({ error: error.message });
  }
});

app.get('/api/snapshots', async (req, res) => {
  try {
    const snapshots = await db.getAllSnapshots();
    res.json({ success: true, data: snapshots });
  } catch (error) {
    console.error('获取快照列表失败:', error);
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/snapshots/:id', async (req, res) => {
  try {
    const snapshot = await db.getSnapshot(req.params.id);
    if (!snapshot) {
      return res.status(404).json({ error: '快照不存在' });
    }
    res.json({ success: true, data: snapshot });
  } catch (error) {
    console.error('获取快照失败:', error);
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/snapshots/:id/analytics', async (req, res) => {
  try {
    const analytics = await db.getSnapshotAnalytics(req.params.id);
    res.json({ success: true, data: analytics });
  } catch (error) {
    console.error('获取快照分析数据失败:', error);
    res.status(500).json({ error: error.message });
  }
});

app.delete('/api/snapshots/:id', async (req, res) => {
  try {
    const result = await db.deleteSnapshot(req.params.id);
    if (result.changes === 0) {
      return res.status(404).json({ error: '快照不存在' });
    }
    res.json({ success: true, message: '快照已删除' });
  } catch (error) {
    console.error('删除快照失败:', error);
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/params', async (req, res) => {
  try {
    const { name, value } = req.body;
    if (!name || value === undefined) {
      return res.status(400).json({ error: '缺少参数名或值' });
    }
    const result = await db.saveParam(name, value);
    res.json({ success: true, ...result });
  } catch (error) {
    console.error('保存参数失败:', error);
    res.status(400).json({ error: error.message });
  }
});

app.get('/api/params', async (req, res) => {
  try {
    const params = await db.getAllParams();
    res.json({ success: true, data: params });
  } catch (error) {
    console.error('获取参数失败:', error);
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/stats', async (req, res) => {
  try {
    const stats = await db.getSimulationStats();
    res.json({ success: true, data: stats });
  } catch (error) {
    console.error('获取统计数据失败:', error);
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/log', async (req, res) => {
  try {
    const { eventType, durationMs, details } = req.body;
    if (!eventType) {
      return res.status(400).json({ error: '缺少事件类型' });
    }
    const logId = await db.logSimulationEvent(eventType, durationMs || 0, details || '');
    res.json({ success: true, id: logId });
  } catch (error) {
    console.error('记录日志失败:', error);
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/validate/wear', (req, res) => {
  try {
    const { wearData } = req.body;
    db.validateWearData(wearData);
    res.json({ success: true, message: '磨损数据格式有效' });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

app.get('/api/config', (req, res) => {
  res.json({
    success: true,
    data: {
      schemaVersion: db.SCHEMA_VERSION,
      maxWearSamples: 25,
      maxHistoryLength: 100,
      supportedSampleCounts: [5, 10, 25, 50]
    }
  });
});

app.use((err, req, res, next) => {
  console.error('服务器错误:', err);
  res.status(500).json({ error: '服务器内部错误' });
});

app.listen(PORT, () => {
  console.log(`
  🦷 牙齿咬合应力与磨损模拟系统
  ===============================
  🚀 服务器运行中: http://localhost:${PORT}
  📁 API文档:    http://localhost:${PORT}/api/health
  🗄️  数据库:    dental_sim.db (SQLite v${db.SCHEMA_VERSION})
  ===============================
  `);
});
