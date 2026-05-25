# 🦷 牙齿咬合应力与磨损模拟系统 - API文档

## 基础信息
- **基础URL**: `http://localhost:3000`
- **数据格式**: JSON
- **数据库**: SQLite (dental_sim.db)
- **Schema版本**: v2

---

## 📊 核心数据结构

### 磨损数据 (WearData)
```json
{
  "tooth_id": {
    "total": 45.23,
    "sampleCount": 25,
    "cusps": [
      {
        "total": 12.45,
        "samples": [0.01, 0.02, 0.03, ...],  // 25个采样点
        "maxDepth": 3.21,
        "slidingDistance": 156.78,
        "contactArea": 2.34,
        "maxStress": 85.6
      }
    ],
    "history": [
      {
        "time": 12.5,
        "totalWear": 45.23,
        "biteForce": 500,
        "lateralMovement": 2.5,
        "avgStress": 42.3
      }
    ]
  }
}
```

### 应力数据 (StressData)
```json
{
  "tooth_id": {
    "max": 85.6,
    "avg": 42.3,
    "cusps": [
      {
        "value": 75.2,
        "isWorking": true
      }
    ]
  }
}
```

---

## 🔌 API端点

### 1. 健康检查
```
GET /api/health
```
**响应**:
```json
{
  "status": "ok",
  "timestamp": "2024-01-15T10:30:00.000Z",
  "schemaVersion": 2
}
```

### 2. 保存快照
```
POST /api/snapshots
Content-Type: application/json
```
**请求体**:
```json
{
  "name": "模拟快照_001",
  "biteForce": 500,
  "lateralMovement": 2.5,
  "foodHardness": 1.0,
  "wearData": {...},
  "stressData": {...},
  "simulationTime": 125.5
}
```
**响应**:
```json
{
  "success": true,
  "id": 1,
  "durationMs": 45
}
```

### 3. 获取快照列表
```
GET /api/snapshots
```
**响应**:
```json
{
  "success": true,
  "data": [
    {
      "id": 1,
      "name": "模拟快照_001",
      "created_at": "2024-01-15T10:30:00.000Z",
      "bite_force": 500,
      "lateral_movement": 2.5,
      "food_hardness": 1.0,
      "sample_count": 25,
      "simulation_time": 125.5,
      "total_wear": 45.23
    }
  ]
}
```

### 4. 获取单条快照详情
```
GET /api/snapshots/:id
```
**响应**: 包含完整的wearData和stressData

### 5. 获取快照分析数据
```
GET /api/snapshots/:id/analytics
```
**响应**:
```json
{
  "success": true,
  "data": [
    {
      "id": 1,
      "snapshot_id": 1,
      "tooth_id": "upper_0",
      "cusp_index": 0,
      "total_wear": 12.45,
      "max_depth": 3.21,
      "sliding_distance": 156.78,
      "contact_area": 2.34,
      "max_stress": 85.6,
      "sample_variance": 0.045
    }
  ]
}
```

### 6. 删除快照
```
DELETE /api/snapshots/:id
```
**响应**:
```json
{
  "success": true,
  "message": "快照已删除"
}
```

### 7. 保存参数
```
POST /api/params
Content-Type: application/json
```
**请求体**:
```json
{
  "name": "default_bite_force",
  "value": 500
}
```

### 8. 获取所有参数
```
GET /api/params
```

### 9. 获取统计数据
```
GET /api/stats
```
**响应**:
```json
{
  "success": true,
  "data": {
    "total_snapshots": 10,
    "avg_total_wear": 38.5,
    "max_total_wear": 89.2,
    "avg_bite_force": 520.5
  }
}
```

### 10. 记录日志
```
POST /api/log
Content-Type: application/json
```
**请求体**:
```json
{
  "eventType": "simulation_start",
  "durationMs": 125,
  "details": "模拟启动，咬合力500N"
}
```

### 11. 验证磨损数据
```
POST /api/validate/wear
Content-Type: application/json
```
**请求体**:
```json
{
  "wearData": {...}
}
```

### 12. 获取配置信息
```
GET /api/config
```
**响应**:
```json
{
  "success": true,
  "data": {
    "schemaVersion": 2,
    "maxWearSamples": 25,
    "maxHistoryLength": 100,
    "supportedSampleCounts": [5, 10, 25, 50]
  }
}
```

---

## 📈 数据库表结构

### snapshots (快照表)
| 字段 | 类型 | 说明 |
|------|------|------|
| id | INTEGER | 主键 |
| name | TEXT | 快照名称 |
| created_at | DATETIME | 创建时间 |
| bite_force | REAL | 咬合力 (N) |
| lateral_movement | REAL | 侧方运动量 (mm) |
| food_hardness | REAL | 食物硬度系数 |
| wear_data | TEXT | 磨损数据 (JSON) |
| stress_data | TEXT | 应力数据 (JSON) |
| sample_count | INTEGER | 采样点数 |
| schema_version | INTEGER | Schema版本 |
| simulation_time | REAL | 模拟时长 (s) |
| total_wear | REAL | 总磨损量 (μm) |

### wear_analytics (磨损分析表)
| 字段 | 类型 | 说明 |
|------|------|------|
| id | INTEGER | 主键 |
| snapshot_id | INTEGER | 外键，关联snapshots |
| tooth_id | TEXT | 牙齿ID |
| cusp_index | INTEGER | 牙尖索引 |
| total_wear | REAL | 总磨损量 |
| max_depth | REAL | 最大磨损深度 |
| sliding_distance | REAL | 累计滑动距离 |
| contact_area | REAL | 接触面积 |
| max_stress | REAL | 最大应力 |
| sample_variance | REAL | 采样方差 |

### occlusion_params (参数表)
| 字段 | 类型 | 说明 |
|------|------|------|
| id | INTEGER | 主键 |
| param_name | TEXT | 参数名 (唯一) |
| param_value | REAL | 参数值 |
| updated_at | DATETIME | 更新时间 |

### simulation_logs (日志表)
| 字段 | 类型 | 说明 |
|------|------|------|
| id | INTEGER | 主键 |
| timestamp | DATETIME | 时间戳 |
| event_type | TEXT | 事件类型 |
| duration_ms | REAL | 持续时间 (ms) |
| details | TEXT | 详细信息 |

---

## 🛠️ 前端配置参数

### 模拟参数
```javascript
params = {
  biteForce: 500,           // 咬合力 (0-1500N)
  lateralMovement: 0,       // 侧方运动 (-10~10mm)
  foodHardness: 1.0,        // 食物硬度 (0.5-5.0)
  simSpeed: 1.0,            // 模拟速度 (0.1-3.0)
  animateBite: true,        // 是否自动咬合
  showFood: true,           // 是否显示食物团块
  showStress: true,         // 是否显示应力热图
  showWear: true            // 是否显示磨损标记
}
```

### 高级配置
```javascript
config = {
  wearSamplePoints: 25,     // 磨损采样点数
  minCuspGap: 25,           // 最小牙尖间隙 (px)
  maxStress: 150,           // 最大应力 (MPa)
  wearRate: 0.008,          // 磨损速率系数
  stressExponent: 1.5,      // 应力幂次
  wearToHeightFactor: 0.4,  // 磨损-高度转换系数
  convergenceThreshold: 0.5,// 收敛阈值 (px)
  maxSubsteps: 5,           // 最大子步数
  historyMaxLength: 100     // 历史记录最大长度
}
```

---

## 🔍 错误处理

| 状态码 | 说明 |
|--------|------|
| 200 | 成功 |
| 400 | 请求参数错误 |
| 404 | 资源不存在 |
| 500 | 服务器内部错误 |

---

## 📚 版本历史

### v2.0 (当前)
- ✅ 磨损采样点从5提升至25
- ✅ 新增wear_analytics分析表
- ✅ 接触检测与颌位紧密关联
- ✅ 集成接触-应力-磨损-几何更新闭环计算
- ✅ 新增数据验证机制
- ✅ 新增性能监控系统

### v1.0
- 基础快照保存/加载功能
- 5点磨损采样
- 基础接触检测

---

## 📞 技术支持
- 服务器运行: `node server.js`
- 访问地址: http://localhost:3000
- 健康检查: GET /api/health
