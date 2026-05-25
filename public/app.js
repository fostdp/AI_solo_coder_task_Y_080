class DentalOcclusionSimulator {
  constructor() {
    this.canvas = document.getElementById('mainCanvas');
    this.ctx = this.canvas.getContext('2d');
    this.width = this.canvas.width;
    this.height = this.canvas.height;
    
    this.isRunning = false;
    this.isPaused = false;
    this.animationId = null;
    this.time = 0;
    
    this.config = {
      wearSamplePoints: 25,
      minCuspGap: 25,
      maxStress: 150,
      wearRate: 0.008,
      stressExponent: 1.5,
      wearToHeightFactor: 0.4,
      convergenceThreshold: 0.5,
      maxSubsteps: 5,
      historyMaxLength: 100
    };
    
    this.performance = {
      fps: 0,
      frameTime: 0,
      lastFrameTime: performance.now(),
      frameCount: 0,
      simulationTime: 0,
      calculationMetrics: {
        contactDetection: 0,
        stressCalculation: 0,
        wearCalculation: 0,
        geometryUpdate: 0,
        rendering: 0
      }
    };
    
    this.params = {
      biteForce: 500,
      lateralMovement: 0,
      foodHardness: 1.0,
      simSpeed: 1.0,
      showStress: true,
      showWear: true,
      showFood: true,
      animateBite: true
    };
    
    this.teeth = this.createTeeth();
    this.foodBolus = this.createFoodBolus();
    this.wearData = this.initializeWearData();
    this.stressData = this.initializeStressData();
    this.contactData = this.initializeContactData();
    
    this.bitePhase = 0;
    this.maxBiteDepth = 30;
    this.minCuspGap = 25;
    
    this.init();
  }
  
  init() {
    this.setupEventListeners();
    this.updateCuspGeometry();
    this.updateContactDetection();
    this.calculateStress();
    this.draw();
    this.updateDataDisplay();
    console.log('🦷 牙齿咬合模拟系统初始化完成');
  }
  
  createTeeth() {
    const teeth = [];
    const centerX = this.width / 2;
    const centerY = this.height / 2;
    
    const upperY = centerY - 80;
    const lowerY = centerY + 80;
    
    for (let i = 0; i < 16; i++) {
      const angle = (i - 7.5) * 0.25;
      const x = centerX + Math.sin(angle) * 280;
      
      teeth.push({
        id: `upper_${i}`,
        jaw: 'upper',
        index: i,
        baseX: x,
        baseY: upperY,
        x: x,
        y: upperY,
        width: 35 - Math.abs(i - 7.5) * 2,
        height: 45 - Math.abs(i - 7.5) * 1.5,
        cusps: this.createCusps(i, 'upper'),
        color: '#f5f5dc',
        originalY: upperY,
        archPosition: Math.sin(angle)
      });
      
      teeth.push({
        id: `lower_${i}`,
        jaw: 'lower',
        index: i,
        baseX: x,
        baseY: lowerY,
        x: x,
        y: lowerY,
        width: 35 - Math.abs(i - 7.5) * 2,
        height: 45 - Math.abs(i - 7.5) * 1.5,
        cusps: this.createCusps(i, 'lower'),
        color: '#f0f0d8',
        originalY: lowerY,
        archPosition: Math.sin(angle)
      });
    }
    
    return teeth;
  }
  
  createCusps(toothIndex, jaw) {
    const cusps = [];
    const cuspCount = toothIndex < 6 || toothIndex > 11 ? 2 : 4;
    
    for (let i = 0; i < cuspCount; i++) {
      const offsetX = (i - (cuspCount - 1) / 2) * 12;
      cusps.push({
        x: offsetX,
        height: jaw === 'upper' ? 15 : 12,
        tipY: jaw === 'upper' ? -15 : 12,
        isBuccal: i < cuspCount / 2,
        isLingual: i >= cuspCount / 2
      });
    }
    
    return cusps;
  }
  
  createFoodBolus() {
    return {
      x: this.width / 2,
      y: this.height / 2,
      width: 120,
      height: 40,
      deformation: 0,
      particles: this.createFoodParticles()
    };
  }
  
  createFoodParticles() {
    const particles = [];
    for (let i = 0; i < 50; i++) {
      particles.push({
        x: (Math.random() - 0.5) * 100,
        y: (Math.random() - 0.5) * 30,
        size: 3 + Math.random() * 5,
        color: `hsl(${30 + Math.random() * 30}, 80%, ${50 + Math.random() * 20}%)`
      });
    }
    return particles;
  }
  
  initializeWearData() {
    const data = {};
    const sampleCount = this.config.wearSamplePoints;
    this.teeth.forEach(tooth => {
      data[tooth.id] = {
        total: 0,
        sampleCount: sampleCount,
        cusps: tooth.cusps.map(() => ({
          total: 0,
          samples: new Array(sampleCount).fill(0),
          maxDepth: 0,
          slidingDistance: 0,
          contactArea: 0,
          maxStress: 0
        })),
        history: []
      };
    });
    return data;
  }
  
  initializeStressData() {
    const data = {};
    this.teeth.forEach(tooth => {
      data[tooth.id] = {
        max: 0,
        avg: 0,
        cusps: tooth.cusps.map(() => ({
          value: 0,
          contactArea: 0,
          penetration: 0
        }))
      };
    });
    return data;
  }
  
  initializeContactData() {
    const data = {};
    this.teeth.forEach(tooth => {
      data[tooth.id] = {
        isInContact: false,
        penetrationDepth: 0,
        contactForce: 0,
        cusps: tooth.cusps.map(() => ({
          isContacting: false,
          gap: 0,
          normalForce: 0,
          frictionForce: 0,
          slidingVelocity: 0
        }))
      };
    });
    return data;
  }
  
  setupEventListeners() {
    document.getElementById('biteForce').addEventListener('input', (e) => {
      this.params.biteForce = parseFloat(e.target.value);
      document.getElementById('forceValue').textContent = this.params.biteForce;
      if (!this.isRunning) {
        this.updateContactDetection();
        this.draw();
        this.updateDataDisplay();
      }
    });
    
    document.getElementById('lateralMovement').addEventListener('input', (e) => {
      this.params.lateralMovement = parseFloat(e.target.value);
      document.getElementById('lateralValue').textContent = this.params.lateralMovement.toFixed(1);
      if (!this.isRunning) {
        this.updateContactDetection();
        this.draw();
        this.updateDataDisplay();
      }
    });
    
    document.getElementById('foodHardness').addEventListener('input', (e) => {
      this.params.foodHardness = parseFloat(e.target.value);
      document.getElementById('hardnessValue').textContent = this.params.foodHardness.toFixed(1);
    });
    
    document.getElementById('simSpeed').addEventListener('input', (e) => {
      this.params.simSpeed = parseFloat(e.target.value);
      document.getElementById('speedValue').textContent = this.params.simSpeed.toFixed(1);
    });
    
    document.getElementById('showStress').addEventListener('change', (e) => {
      this.params.showStress = e.target.checked;
      if (!this.isRunning) this.draw();
    });
    
    document.getElementById('showWear').addEventListener('change', (e) => {
      this.params.showWear = e.target.checked;
      if (!this.isRunning) this.draw();
    });
    
    document.getElementById('showFood').addEventListener('change', (e) => {
      this.params.showFood = e.target.checked;
      if (!this.isRunning) this.draw();
    });
    
    document.getElementById('animateBite').addEventListener('change', (e) => {
      this.params.animateBite = e.target.checked;
    });
    
    document.getElementById('startBtn').addEventListener('click', () => this.start());
    document.getElementById('pauseBtn').addEventListener('click', () => this.togglePause());
    document.getElementById('resetBtn').addEventListener('click', () => this.resetWear());
    
    document.getElementById('saveBtn').addEventListener('click', () => this.showSaveModal());
    document.getElementById('loadBtn').addEventListener('click', () => this.showLoadModal());
    
    document.getElementById('confirmSaveBtn').addEventListener('click', () => this.saveSnapshot());
    document.getElementById('cancelSaveBtn').addEventListener('click', () => this.hideSaveModal());
    document.getElementById('closeLoadBtn').addEventListener('click', () => this.hideLoadModal());
    
    document.getElementById('snapshotModal').addEventListener('click', (e) => {
      if (e.target.id === 'snapshotModal') this.hideSaveModal();
    });
    
    document.getElementById('loadModal').addEventListener('click', (e) => {
      if (e.target.id === 'loadModal') this.hideLoadModal();
    });
  }
  
  start() {
    if (this.isRunning && !this.isPaused) return;
    
    this.isRunning = true;
    this.isPaused = false;
    document.getElementById('startBtn').textContent = '运行中...';
    document.getElementById('pauseBtn').textContent = '暂停';
    
    this.animate();
  }
  
  togglePause() {
    if (!this.isRunning) return;
    
    this.isPaused = !this.isPaused;
    document.getElementById('pauseBtn').textContent = this.isPaused ? '继续' : '暂停';
    
    if (!this.isPaused) {
      this.animate();
    }
  }
  
  stop() {
    this.isRunning = false;
    this.isPaused = false;
    if (this.animationId) {
      cancelAnimationFrame(this.animationId);
    }
    document.getElementById('startBtn').textContent = '开始模拟';
    document.getElementById('pauseBtn').textContent = '暂停';
  }
  
  resetWear() {
    this.wearData = this.initializeWearData();
    this.stressData = this.initializeStressData();
    this.contactData = this.initializeContactData();
    this.time = 0;
    this.bitePhase = 0;
    this.updateCuspGeometry();
    this.updateContactDetection();
    this.calculateStress();
    this.draw();
    this.updateDataDisplay();
    console.log('🔄 磨损数据已重置');
  }
  
  animate() {
    if (!this.isRunning || this.isPaused) return;
    
    const frameStart = performance.now();
    
    const updateStart = performance.now();
    this.update();
    const updateTime = performance.now() - updateStart;
    
    const drawStart = performance.now();
    this.draw();
    const drawTime = performance.now() - drawStart;
    
    this.updateDataDisplay();
    
    this.performance.frameTime = performance.now() - frameStart;
    this.performance.frameCount++;
    
    if (this.performance.frameCount % 30 === 0) {
      const now = performance.now();
      this.performance.fps = 1000 / ((now - this.performance.lastFrameTime) / 30);
      this.performance.lastFrameTime = now;
    }
    
    this.animationId = requestAnimationFrame(() => this.animate());
  }
  
  update() {
    this.time += 0.016 * this.params.simSpeed;
    
    if (this.params.animateBite) {
      this.bitePhase = (Math.sin(this.time * 2) + 1) / 2;
    }
    
    const biteDepth = this.bitePhase * this.maxBiteDepth;
    
    this.teeth.forEach(tooth => {
      if (tooth.jaw === 'upper') {
        tooth.y = tooth.originalY + biteDepth;
        tooth.x = tooth.baseX + this.params.lateralMovement * this.bitePhase;
      } else {
        tooth.y = tooth.originalY - biteDepth;
        tooth.x = tooth.baseX - this.params.lateralMovement * this.bitePhase;
      }
    });
    
    if (this.params.biteForce > 0 && this.bitePhase > 0.1) {
      this.integrateContactWear();
    } else {
      this.updateContactDetection();
      this.calculateStress();
    }
    
    if (this.params.showFood) {
      this.updateFoodBolus();
    }
  }
  
  integrateContactWear() {
    const numSubsteps = 5;
    const substepDt = 1.0 / numSubsteps;
    
    for (let substep = 0; substep < numSubsteps; substep++) {
      this.updateContactDetection();
      this.calculateStress();
      
      const converged = this.checkContactConvergence();
      if (converged && substep > 1) break;
      
      this.updateWearIncremental(substepDt);
      this.updateCuspGeometry();
    }
    
    this.updateContactDetection();
    this.calculateStress();
  }
  
  checkContactConvergence() {
    let maxPenetration = 0;
    let contactCount = 0;
    
    this.teeth.forEach(tooth => {
      const contactInfo = this.contactData[tooth.id];
      contactInfo.cusps.forEach(cusp => {
        if (cusp.isContacting) {
          maxPenetration = Math.max(maxPenetration, cusp.penetration);
          contactCount++;
        }
      });
    });
    
    return maxPenetration < this.config.convergenceThreshold || contactCount === 0;
  }
  
  updateWearIncremental(substepFactor) {
    const wearRate = this.config.wearRate * this.params.simSpeed * substepFactor;
    const sampleCount = this.config.wearSamplePoints;
    const stressExponent = this.config.stressExponent;
    
    this.teeth.forEach(tooth => {
      const contactInfo = this.contactData[tooth.id];
      
      tooth.cusps.forEach((cusp, idx) => {
        const cuspContact = contactInfo.cusps[idx];
        const stress = this.stressData[tooth.id].cusps[idx].value;
        
        if (cuspContact.isContacting && stress > 5) {
          const isWorkingSide = this.isWorkingCusp(tooth, cusp, idx);
          
          const slidingFactor = isWorkingSide 
            ? 1 + Math.abs(cuspContact.slidingVelocity) * 0.15
            : 0.3;
          
          const stressFactor = Math.pow(stress / 50, stressExponent);
          const wearAmount = wearRate * stressFactor * this.params.foodHardness * slidingFactor;
          
          const centerSample = Math.floor(sampleCount / 2);
          for (let s = 0; s < sampleCount; s++) {
            const distanceFromCenter = Math.abs(s - centerSample) / (sampleCount / 2);
            const spatialFactor = Math.exp(-distanceFromCenter * distanceFromCenter * 2);
            const wearAtPoint = wearAmount * spatialFactor * (0.9 + Math.random() * 0.2);
            this.wearData[tooth.id].cusps[idx].samples[s] += wearAtPoint;
          }
          
          this.wearData[tooth.id].cusps[idx].total += wearAmount;
          this.wearData[tooth.id].cusps[idx].maxDepth += wearAmount * 0.8;
          this.wearData[tooth.id].cusps[idx].slidingDistance += Math.abs(cuspContact.slidingVelocity) * 0.016 * substepFactor;
          this.wearData[tooth.id].cusps[idx].contactArea = cuspContact.penetration * 2;
          this.wearData[tooth.id].cusps[idx].maxStress = Math.max(
            this.wearData[tooth.id].cusps[idx].maxStress,
            stress
          );
          
          this.wearData[tooth.id].total += wearAmount;
        }
      });
      
      if (contactInfo.isInContact && this.time % 0.5 < 0.016 * this.params.simSpeed) {
        this.wearData[tooth.id].history.push({
          time: this.time,
          totalWear: this.wearData[tooth.id].total,
          biteForce: this.params.biteForce,
          lateralMovement: this.params.lateralMovement,
          avgStress: this.stressData[tooth.id].avg
        });
        
        if (this.wearData[tooth.id].history.length > this.config.historyMaxLength) {
          this.wearData[tooth.id].history.shift();
        }
      }
    });
  }
  
  updateCuspGeometry() {
    const wearToHeightFactor = this.config.wearToHeightFactor;
    this.teeth.forEach(tooth => {
      tooth.cusps.forEach((cusp, idx) => {
        const wear = this.wearData[tooth.id].cusps[idx].maxDepth;
        const baseHeight = this.getBaseCuspHeight(tooth.index, tooth.jaw);
        cusp.height = Math.max(2, baseHeight - wear * 0.4);
        cusp.tipY = tooth.jaw === 'upper' ? -cusp.height : cusp.height;
      });
    });
  }
  
  getBaseCuspHeight(toothIndex, jaw) {
    const baseHeight = jaw === 'upper' ? 15 : 12;
    return baseHeight - Math.abs(toothIndex - 7.5) * 0.15;
  }
  
  updateContactDetection() {
    const upperTeeth = this.teeth.filter(t => t.jaw === 'upper');
    const lowerTeeth = this.teeth.filter(t => t.jaw === 'lower');
    const minCuspGap = this.config.minCuspGap;
    
    const jawState = {
      bitePhase: this.bitePhase,
      lateralMovement: this.params.lateralMovement,
      biteForce: this.params.biteForce,
      verticalSeparation: this.calculateVerticalSeparation(),
      lateralOffset: this.params.lateralMovement * this.bitePhase
    };
    
    upperTeeth.forEach(upperTooth => {
      const lowerTooth = lowerTeeth.find(t => t.index === upperTooth.index);
      if (!lowerTooth) return;
      
      const upperContact = this.contactData[upperTooth.id];
      const lowerContact = this.contactData[lowerTooth.id];
      
      let anyContact = false;
      let totalPenetration = 0;
      let totalContactArea = 0;
      
      upperTooth.cusps.forEach((upperCusp, idx) => {
        if (idx >= lowerTooth.cusps.length) return;
        
        const lowerCusp = lowerTooth.cusps[idx];
        
        const upperTipY = upperTooth.y - upperTooth.height / 2 - upperCusp.height;
        const lowerTipY = lowerTooth.y + lowerTooth.height / 2 + lowerCusp.height;
        const verticalGap = lowerTipY - upperTipY;
        
        const upperCuspX = upperTooth.x + upperCusp.x + jawState.lateralOffset;
        const lowerCuspX = lowerTooth.x + lowerCusp.x - jawState.lateralOffset;
        const lateralGap = Math.abs(upperCuspX - lowerCuspX);
        
        const toothArchFactor = 1 - Math.abs(upperTooth.archPosition) * 0.3;
        const wearCompensation = this.calculateWearCompensation(upperTooth.id, lowerTooth.id, idx);
        
        const effectiveGap = verticalGap + lateralGap * 0.3 - wearCompensation;
        const adjustedGap = effectiveGap * toothArchFactor;
        
        const isContacting = adjustedGap < minCuspGap && this.params.biteForce > 0 && this.bitePhase > 0.1;
        const penetration = isContacting ? Math.max(0, minCuspGap - adjustedGap) : 0;
        const contactArea = isContacting ? Math.PI * Math.pow(penetration * 0.5, 2) : 0;
        
        upperContact.cusps[idx].isContacting = isContacting;
        upperContact.cusps[idx].gap = adjustedGap;
        upperContact.cusps[idx].penetration = penetration;
        upperContact.cusps[idx].contactArea = contactArea;
        upperContact.cusps[idx].verticalGap = verticalGap;
        upperContact.cusps[idx].lateralGap = lateralGap;
        
        lowerContact.cusps[idx].isContacting = isContacting;
        lowerContact.cusps[idx].gap = adjustedGap;
        lowerContact.cusps[idx].penetration = penetration;
        lowerContact.cusps[idx].contactArea = contactArea;
        lowerContact.cusps[idx].verticalGap = verticalGap;
        lowerContact.cusps[idx].lateralGap = lateralGap;
        
        if (isContacting) {
          anyContact = true;
          totalPenetration += penetration;
          totalContactArea += contactArea;
          
          const lateralVelocity = this.params.lateralMovement * 2 * this.params.simSpeed;
          const verticalVelocity = this.params.animateBite ? Math.cos(this.time * 2) * this.maxBiteDepth * this.params.simSpeed : 0;
          
          upperContact.cusps[idx].slidingVelocity = lateralVelocity;
          upperContact.cusps[idx].verticalVelocity = verticalVelocity;
          upperContact.cusps[idx].relativeVelocity = Math.sqrt(lateralVelocity * lateralVelocity + verticalVelocity * verticalVelocity);
          
          lowerContact.cusps[idx].slidingVelocity = -lateralVelocity;
          lowerContact.cusps[idx].verticalVelocity = -verticalVelocity;
          lowerContact.cusps[idx].relativeVelocity = upperContact.cusps[idx].relativeVelocity;
        } else {
          upperContact.cusps[idx].slidingVelocity = 0;
          upperContact.cusps[idx].verticalVelocity = 0;
          upperContact.cusps[idx].relativeVelocity = 0;
          
          lowerContact.cusps[idx].slidingVelocity = 0;
          lowerContact.cusps[idx].verticalVelocity = 0;
          lowerContact.cusps[idx].relativeVelocity = 0;
        }
      });
      
      upperContact.isInContact = anyContact;
      upperContact.penetrationDepth = totalPenetration / upperTooth.cusps.length;
      upperContact.totalContactArea = totalContactArea;
      upperContact.jawState = { ...jawState };
      
      lowerContact.isInContact = anyContact;
      lowerContact.penetrationDepth = totalPenetration / lowerTooth.cusps.length;
      lowerContact.totalContactArea = totalContactArea;
      lowerContact.jawState = { ...jawState };
    });
  }
  
  calculateVerticalSeparation() {
    const upperTeeth = this.teeth.filter(t => t.jaw === 'upper');
    const lowerTeeth = this.teeth.filter(t => t.jaw === 'lower');
    
    let minGap = Infinity;
    upperTeeth.forEach(upperTooth => {
      const lowerTooth = lowerTeeth.find(t => t.index === upperTooth.index);
      if (!lowerTooth) return;
      
      upperTooth.cusps.forEach((upperCusp, idx) => {
        if (idx >= lowerTooth.cusps.length) return;
        const lowerCusp = lowerTooth.cusps[idx];
        
        const upperTipY = upperTooth.y - upperTooth.height / 2 - upperCusp.height;
        const lowerTipY = lowerTooth.y + lowerTooth.height / 2 + lowerCusp.height;
        minGap = Math.min(minGap, lowerTipY - upperTipY);
      });
    });
    
    return minGap === Infinity ? 0 : minGap;
  }
  
  calculateWearCompensation(upperToothId, lowerToothId, cuspIndex) {
    const upperWear = this.wearData[upperToothId]?.cusps[cuspIndex]?.maxDepth || 0;
    const lowerWear = this.wearData[lowerToothId]?.cusps[cuspIndex]?.maxDepth || 0;
    return (upperWear + lowerWear) * 0.5;
  }
  
  calculateStress() {
    const centerX = this.width / 2;
    
    this.teeth.forEach(tooth => {
      const contactInfo = this.contactData[tooth.id];
      let totalStress = 0;
      let contactCount = 0;
      
      tooth.cusps.forEach((cusp, idx) => {
        const cuspContact = contactInfo.cusps[idx];
        let contactStress = 0;
        
        if (cuspContact.isContacting && this.params.biteForce > 0) {
          const distFromCenter = Math.abs(tooth.baseX - centerX);
          const centerFactor = 1 - (distFromCenter / 300);
          
          const penetrationFactor = Math.min(cuspContact.penetration / 10, 1);
          const forceFactor = this.params.biteForce / 500;
          
          const baseStress = this.params.biteForce / 8;
          const cuspFactor = 1 + Math.abs(idx - (tooth.cusps.length - 1) / 2) * 0.15;
          
          contactStress = baseStress * penetrationFactor * centerFactor * cuspFactor * forceFactor;
          contactStress *= (1 + Math.abs(this.params.lateralMovement) * 0.03);
          
          contactStress = Math.min(contactStress, 150);
          contactCount++;
        }
        
        this.stressData[tooth.id].cusps[idx].value = contactStress;
        this.stressData[tooth.id].cusps[idx].penetration = cuspContact.penetration;
        this.stressData[tooth.id].cusps[idx].contactArea = cuspContact.isContacting ? 1 + cuspContact.penetration * 0.5 : 0;
        
        totalStress += contactStress;
      });
      
      this.stressData[tooth.id].max = Math.max(...this.stressData[tooth.id].cusps.map(c => c.value));
      this.stressData[tooth.id].avg = contactCount > 0 ? totalStress / contactCount : 0;
      
      contactInfo.contactForce = totalStress * 0.1;
    });
  }
  
  isWorkingCusp(tooth, cusp, cuspIndex) {
    if (this.params.lateralMovement === 0) return true;
    
    const lateralDir = Math.sign(this.params.lateralMovement);
    const cuspCount = tooth.cusps.length;
    
    if (lateralDir > 0) {
      return cuspIndex < cuspCount / 2;
    } else {
      return cuspIndex >= cuspCount / 2;
    }
  }
  
  updateFoodBolus() {
    const hasContact = this.teeth.some(t => this.contactData[t.id].isInContact);
    const contactIntensity = hasContact ? this.bitePhase : 0;
    
    this.foodBolus.deformation = contactIntensity * 0.6;
    this.foodBolus.height = 40 * (1 - this.foodBolus.deformation);
    this.foodBolus.width = 120 * (1 + this.foodBolus.deformation * 0.5);
    
    this.foodBolus.particles.forEach(p => {
      p.x += (Math.random() - 0.5) * 2 * this.params.simSpeed * contactIntensity;
      p.y += (Math.random() - 0.5) * 2 * this.params.simSpeed * contactIntensity;
      
      const maxX = this.foodBolus.width / 2;
      const maxY = this.foodBolus.height / 2;
      p.x = Math.max(-maxX, Math.min(maxX, p.x));
      p.y = Math.max(-maxY, Math.min(maxY, p.y));
    });
  }
  
  draw() {
    this.ctx.clearRect(0, 0, this.width, this.height);
    
    this.drawBackground();
    this.drawJawOutline();
    
    if (this.params.showFood) {
      this.drawFoodBolus();
    }
    
    this.drawTeeth();
    
    if (this.params.showStress) {
      this.drawStressHeatmap();
    }
    
    if (this.params.showWear) {
      this.drawWearIndicators();
    }
    
    this.drawContactPoints();
    this.drawGapIndicators();
  }
  
  drawBackground() {
    const gradient = this.ctx.createRadialGradient(
      this.width / 2, this.height / 2, 0,
      this.width / 2, this.height / 2, 500
    );
    gradient.addColorStop(0, 'rgba(74, 158, 255, 0.05)');
    gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
    
    this.ctx.fillStyle = gradient;
    this.ctx.fillRect(0, 0, this.width, this.height);
    
    this.ctx.strokeStyle = 'rgba(74, 158, 255, 0.1)';
    this.ctx.lineWidth = 1;
    
    for (let i = 0; i < this.width; i += 50) {
      this.ctx.beginPath();
      this.ctx.moveTo(i, 0);
      this.ctx.lineTo(i, this.height);
      this.ctx.stroke();
    }
    
    for (let i = 0; i < this.height; i += 50) {
      this.ctx.beginPath();
      this.ctx.moveTo(0, i);
      this.ctx.lineTo(this.width, i);
      this.ctx.stroke();
    }
  }
  
  drawJawOutline() {
    const centerX = this.width / 2;
    const centerY = this.height / 2;
    
    this.ctx.strokeStyle = 'rgba(74, 158, 255, 0.3)';
    this.ctx.lineWidth = 2;
    this.ctx.setLineDash([10, 5]);
    
    this.ctx.beginPath();
    this.ctx.ellipse(centerX, centerY - 150, 320, 80, 0, Math.PI, 0);
    this.ctx.stroke();
    
    this.ctx.beginPath();
    this.ctx.ellipse(centerX, centerY + 150, 320, 80, 0, 0, Math.PI);
    this.ctx.stroke();
    
    this.ctx.setLineDash([]);
    
    this.ctx.fillStyle = 'rgba(139, 90, 43, 0.2)';
    this.ctx.strokeStyle = 'rgba(139, 90, 43, 0.5)';
    this.ctx.lineWidth = 2;
    
    this.ctx.beginPath();
    this.ctx.ellipse(centerX, centerY - 100, 300, 60, 0, Math.PI, 0);
    this.ctx.fill();
    this.ctx.stroke();
    
    this.ctx.beginPath();
    this.ctx.ellipse(centerX, centerY + 100, 300, 60, 0, 0, Math.PI);
    this.ctx.fill();
    this.ctx.stroke();
  }
  
  drawTeeth() {
    this.teeth.forEach(tooth => {
      this.drawTooth(tooth);
    });
  }
  
  drawTooth(tooth) {
    const ctx = this.ctx;
    const wearInfo = this.wearData[tooth.id];
    const contactInfo = this.contactData[tooth.id];
    
    ctx.save();
    ctx.translate(tooth.x, tooth.y);
    
    ctx.beginPath();
    ctx.roundRect(-tooth.width / 2, -tooth.height / 2, tooth.width, tooth.height, 5);
    
    const gradient = ctx.createLinearGradient(0, -tooth.height / 2, 0, tooth.height / 2);
    gradient.addColorStop(0, tooth.color);
    gradient.addColorStop(0.5, '#fff8dc');
    gradient.addColorStop(1, '#e8e4c9');
    
    ctx.fillStyle = gradient;
    ctx.fill();
    
    ctx.strokeStyle = contactInfo.isInContact ? 'rgba(74, 158, 255, 0.8)' : 'rgba(0, 0, 0, 0.2)';
    ctx.lineWidth = contactInfo.isInContact ? 2 : 1;
    ctx.stroke();
    
    tooth.cusps.forEach((cusp, idx) => {
      const cuspX = cusp.x;
      const cuspWear = wearInfo.cusps[idx];
      const totalCuspWear = cuspWear.total;
      const cuspHeight = Math.max(0, cusp.height - totalCuspWear * 0.4);
      
      ctx.beginPath();
      if (tooth.jaw === 'upper') {
        ctx.moveTo(cuspX - 8, -tooth.height / 2);
        ctx.quadraticCurveTo(cuspX, -tooth.height / 2 - cuspHeight, cuspX + 8, -tooth.height / 2);
      } else {
        ctx.moveTo(cuspX - 8, tooth.height / 2);
        ctx.quadraticCurveTo(cuspX, tooth.height / 2 + cuspHeight, cuspX + 8, tooth.height / 2);
      }
      
      ctx.fillStyle = tooth.color;
      ctx.fill();
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.15)';
      ctx.stroke();
      
      if (this.params.showWear && totalCuspWear > 0.3) {
        const wearColor = this.getWearColor(totalCuspWear);
        ctx.beginPath();
        if (tooth.jaw === 'upper') {
          ctx.arc(cuspX, -tooth.height / 2 - cuspHeight + 3, 4 + totalCuspWear * 0.1, 0, Math.PI * 2);
        } else {
          ctx.arc(cuspX, tooth.height / 2 + cuspHeight - 3, 4 + totalCuspWear * 0.1, 0, Math.PI * 2);
        }
        ctx.fillStyle = wearColor;
        ctx.fill();
        
        if (totalCuspWear > 5) {
          this.drawWearProfile(ctx, cuspX, tooth.jaw === 'upper' ? -tooth.height / 2 - cuspHeight : tooth.height / 2 + cuspHeight, cuspWear.samples, tooth.jaw);
        }
      }
    });
    
    ctx.restore();
  }
  
  drawWearProfile(ctx, centerX, centerY, samples, jaw) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 100, 100, 0.8)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    
    const sampleWidth = 3;
    const direction = jaw === 'upper' ? -1 : 1;
    
    for (let i = 0; i < samples.length; i++) {
      const x = centerX + (i - 2) * sampleWidth;
      const y = centerY + samples[i] * 0.5 * direction;
      
      if (i === 0) {
        ctx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
      }
    }
    
    ctx.stroke();
    ctx.restore();
  }
  
  drawFoodBolus() {
    const ctx = this.ctx;
    const bolus = this.foodBolus;
    
    ctx.save();
    ctx.translate(bolus.x, bolus.y);
    
    ctx.beginPath();
    ctx.ellipse(0, 0, bolus.width / 2, bolus.height / 2, 0, 0, Math.PI * 2);
    
    const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, bolus.width / 2);
    gradient.addColorStop(0, 'rgba(255, 200, 100, 0.8)');
    gradient.addColorStop(0.5, 'rgba(255, 180, 80, 0.6)');
    gradient.addColorStop(1, 'rgba(255, 150, 50, 0.3)');
    
    ctx.fillStyle = gradient;
    ctx.fill();
    
    ctx.strokeStyle = 'rgba(255, 180, 80, 0.8)';
    ctx.lineWidth = 2;
    ctx.stroke();
    
    bolus.particles.forEach(p => {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fillStyle = p.color;
      ctx.fill();
    });
    
    ctx.restore();
  }
  
  drawStressHeatmap() {
    this.teeth.forEach(tooth => {
      const stressInfo = this.stressData[tooth.id];
      const contactInfo = this.contactData[tooth.id];
      
      if (stressInfo.max < 3) return;
      
      tooth.cusps.forEach((cusp, idx) => {
        const stress = stressInfo.cusps[idx].value;
        const isContacting = contactInfo.cusps[idx].isContacting;
        
        if (stress < 3 || !isContacting) return;
        
        const color = this.getStressColor(stress);
        const intensity = Math.min(stress / 100, 1);
        
        this.ctx.save();
        this.ctx.globalAlpha = intensity * 0.8;
        
        const cuspWear = this.wearData[tooth.id].cusps[idx].total;
        const cuspX = tooth.x + cusp.x;
        const cuspY = tooth.jaw === 'upper' 
          ? tooth.y - tooth.height / 2 - cusp.height + cuspWear * 0.4
          : tooth.y + tooth.height / 2 + cusp.height - cuspWear * 0.4;
        
        const radius = 15 + stress * 0.1;
        const gradient = this.ctx.createRadialGradient(cuspX, cuspY, 0, cuspX, cuspY, radius);
        gradient.addColorStop(0, color);
        gradient.addColorStop(0.5, color + '80');
        gradient.addColorStop(1, 'transparent');
        
        this.ctx.fillStyle = gradient;
        this.ctx.beginPath();
        this.ctx.arc(cuspX, cuspY, radius, 0, Math.PI * 2);
        this.ctx.fill();
        
        this.ctx.restore();
      });
    });
  }
  
  drawWearIndicators() {
    let totalWear = 0;
    Object.values(this.wearData).forEach(d => totalWear += d.total);
    
    if (totalWear < 0.5) return;
    
    this.teeth.forEach(tooth => {
      const wearInfo = this.wearData[tooth.id];
      if (wearInfo.total < 0.3) return;
      
      this.ctx.save();
      this.ctx.globalAlpha = 0.85;
      
      const barWidth = tooth.width * 0.8;
      const barHeight = 5;
      const barX = tooth.x - barWidth / 2;
      const barY = tooth.jaw === 'upper' 
        ? tooth.y - tooth.height / 2 - 30 
        : tooth.y + tooth.height / 2 + 30;
      
      this.ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
      this.ctx.fillRect(barX, barY, barWidth, barHeight);
      
      const wearPercent = Math.min(wearInfo.total / 50, 1);
      const wearColor = this.getWearColor(wearInfo.total);
      
      this.ctx.fillStyle = wearColor;
      this.ctx.fillRect(barX, barY, barWidth * wearPercent, barHeight);
      
      this.ctx.fillStyle = '#fff';
      this.ctx.font = '10px Arial';
      this.ctx.textAlign = 'center';
      this.ctx.fillText(wearInfo.total.toFixed(1) + 'μm', tooth.x, barY - 2);
      
      this.ctx.restore();
    });
  }
  
  drawContactPoints() {
    let hasContact = false;
    this.teeth.forEach(tooth => {
      if (this.contactData[tooth.id].isInContact) hasContact = true;
    });
    
    if (!hasContact) return;
    
    this.ctx.save();
    this.ctx.globalAlpha = 0.9;
    
    this.teeth.forEach(tooth => {
      const contactInfo = this.contactData[tooth.id];
      const stressInfo = this.stressData[tooth.id];
      
      tooth.cusps.forEach((cusp, idx) => {
        if (!contactInfo.cusps[idx].isContacting) return;
        
        const stress = stressInfo.cusps[idx].value;
        if (stress < 5) return;
        
        const cuspWear = this.wearData[tooth.id].cusps[idx].total;
        const cuspX = tooth.x + cusp.x;
        const cuspY = tooth.jaw === 'upper'
          ? tooth.y - tooth.height / 2 - cusp.height + cuspWear * 0.4
          : tooth.y + tooth.height / 2 + cusp.height - cuspWear * 0.4;
        
        const isWorking = this.isWorkingCusp(tooth, cusp, idx);
        const pointSize = isWorking ? 4 + stress / 40 : 2 + stress / 60;
        
        this.ctx.beginPath();
        this.ctx.arc(cuspX, cuspY, pointSize, 0, Math.PI * 2);
        this.ctx.fillStyle = isWorking ? 'rgba(255, 255, 255, 0.95)' : 'rgba(200, 200, 255, 0.7)';
        this.ctx.fill();
        
        if (isWorking && Math.abs(this.params.lateralMovement) > 2) {
          this.ctx.beginPath();
          this.ctx.moveTo(cuspX - 8, cuspY);
          this.ctx.lineTo(cuspX + 8, cuspY);
          this.ctx.strokeStyle = 'rgba(255, 150, 150, 0.8)';
          this.ctx.lineWidth = 2;
          this.ctx.stroke();
        }
      });
    });
    
    this.ctx.restore();
  }
  
  drawGapIndicators() {
    if (this.params.biteForce > 0) return;
    
    const upperTeeth = this.teeth.filter(t => t.jaw === 'upper');
    const lowerTeeth = this.teeth.filter(t => t.jaw === 'lower');
    
    this.ctx.save();
    this.ctx.strokeStyle = 'rgba(100, 255, 100, 0.6)';
    this.ctx.lineWidth = 1;
    this.ctx.setLineDash([3, 3]);
    
    for (let i = 4; i < 12; i++) {
      const upperTooth = upperTeeth.find(t => t.index === i);
      const lowerTooth = lowerTeeth.find(t => t.index === i);
      if (!upperTooth || !lowerTooth) continue;
      
      const gap = this.contactData[upperTooth.id].cusps[0].gap;
      if (gap > 0 && gap < 100) {
        const midX = (upperTooth.x + lowerTooth.x) / 2;
        const upperY = upperTooth.y - upperTooth.height / 2 - 10;
        const lowerY = lowerTooth.y + lowerTooth.height / 2 + 10;
        
        this.ctx.beginPath();
        this.ctx.moveTo(midX, upperY);
        this.ctx.lineTo(midX, lowerY);
        this.ctx.stroke();
        
        this.ctx.fillStyle = 'rgba(100, 255, 100, 0.8)';
        this.ctx.font = '9px Arial';
        this.ctx.textAlign = 'left';
        this.ctx.fillText(gap.toFixed(0) + 'px', midX + 3, (upperY + lowerY) / 2);
      }
    }
    
    this.ctx.setLineDash([]);
    this.ctx.restore();
  }
  
  getStressColor(stress) {
    const normalized = Math.min(stress / 100, 1);
    
    if (normalized < 0.25) {
      const t = normalized / 0.25;
      return `rgb(${34 + t * 202}, ${197 - t * 45}, ${94 - t * 94})`;
    } else if (normalized < 0.5) {
      const t = (normalized - 0.25) / 0.25;
      return `rgb(${234 + t * 21}, ${179 - t * 73}, ${8 - t * 8})`;
    } else if (normalized < 0.75) {
      const t = (normalized - 0.5) / 0.25;
      return `rgb(${249 - t * 10}, ${115 - t * 43}, ${22 + t * 74})`;
    } else {
      const t = (normalized - 0.75) / 0.25;
      return `rgb(${239 - t * 86}, ${68 - t * 43}, ${68 - t * 68})`;
    }
  }
  
  getWearColor(wear) {
    const normalized = Math.min(wear / 50, 1);
    
    if (normalized < 0.25) {
      const t = normalized / 0.25;
      return `rgb(${59 + t * 76}, ${130 - t * 54}, ${246 - t * 150})`;
    } else if (normalized < 0.5) {
      const t = (normalized - 0.25) / 0.25;
      return `rgb(${139 - t * 78}, ${92 + t * 13}, ${246 - t * 54})`;
    } else if (normalized < 0.75) {
      const t = (normalized - 0.5) / 0.25;
      return `rgb(${217 + t * 35}, ${70 - t * 46}, ${239 - t * 115})`;
    } else {
      const t = (normalized - 0.75) / 0.25;
      return `rgb(${236 - t * 98}, ${72 - t * 48}, ${153 - t * 96})`;
    }
  }
  
  updateDataDisplay() {
    let maxStress = 0;
    let totalStress = 0;
    let stressCount = 0;
    let totalWear = 0;
    let contactPoints = 0;
    let workingContactPoints = 0;
    
    this.teeth.forEach(tooth => {
      const stressInfo = this.stressData[tooth.id];
      const wearInfo = this.wearData[tooth.id];
      const contactInfo = this.contactData[tooth.id];
      
      maxStress = Math.max(maxStress, stressInfo.max);
      totalStress += stressInfo.avg * tooth.cusps.length;
      stressCount += tooth.cusps.length;
      totalWear += wearInfo.total;
      
      tooth.cusps.forEach((cusp, idx) => {
        if (contactInfo.cusps[idx].isContacting && stressInfo.cusps[idx].value > 5) {
          contactPoints++;
          if (this.isWorkingCusp(tooth, cusp, idx)) {
            workingContactPoints++;
          }
        }
      });
    });
    
    const avgStress = stressCount > 0 ? totalStress / stressCount : 0;
    
    document.getElementById('maxStress').textContent = maxStress.toFixed(1) + ' MPa';
    document.getElementById('avgStress').textContent = avgStress.toFixed(1) + ' MPa';
    document.getElementById('totalWear').textContent = totalWear.toFixed(1) + ' μm';
    document.getElementById('contactPoints').textContent = contactPoints + (workingContactPoints > 0 ? ` (${workingContactPoints}工作侧)` : '');
  }
  
  async showSaveModal() {
    document.getElementById('snapshotModal').style.display = 'flex';
    document.getElementById('snapshotName').value = `快照_${new Date().toLocaleString('zh-CN')}`;
    document.getElementById('snapshotName').focus();
  }
  
  hideSaveModal() {
    document.getElementById('snapshotModal').style.display = 'none';
  }
  
  async showLoadModal() {
    try {
      const response = await fetch('/api/snapshots');
      const result = await response.json();
      
      if (result.success) {
        const listHtml = result.data.map(snap => `
          <div class="snapshot-item" data-id="${snap.id}">
            <div class="snapshot-item-header">
              <span class="snapshot-item-name">${snap.name}</span>
              <span class="snapshot-item-date">${new Date(snap.created_at).toLocaleString('zh-CN')}</span>
            </div>
            <div class="snapshot-item-details">
              <span>咬合力: ${snap.bite_force}N</span>
              <span>侧方: ${snap.lateral_movement}mm</span>
              <span>硬度: ${snap.food_hardness}</span>
            </div>
            <div class="snapshot-item-actions">
              <button class="btn btn-primary" onclick="sim.loadSnapshot(${snap.id})">加载</button>
              <button class="btn btn-danger" onclick="sim.deleteSnapshot(${snap.id})">删除</button>
            </div>
          </div>
        `).join('');
        
        document.getElementById('loadSnapshotList').innerHTML = listHtml || '<p style="text-align: center; color: #888;">暂无快照</p>';
        document.getElementById('loadModal').style.display = 'flex';
      }
    } catch (err) {
      console.error('加载快照列表失败:', err);
      alert('加载快照列表失败');
    }
  }
  
  hideLoadModal() {
    document.getElementById('loadModal').style.display = 'none';
  }
  
  async saveSnapshot() {
    const name = document.getElementById('snapshotName').value.trim();
    if (!name) {
      alert('请输入快照名称');
      return;
    }
    
    try {
      const highResWearData = {};
      Object.keys(this.wearData).forEach(toothId => {
        const wear = this.wearData[toothId];
        highResWearData[toothId] = {
          total: wear.total,
          cusps: wear.cusps.map(c => ({
            total: c.total,
            samples: [...c.samples],
            maxDepth: c.maxDepth,
            slidingDistance: c.slidingDistance
          })),
          history: wear.history.slice(-50)
        };
      });
      
      const response = await fetch('/api/snapshots', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          biteForce: this.params.biteForce,
          lateralMovement: this.params.lateralMovement,
          foodHardness: this.params.foodHardness,
          wearData: highResWearData,
          stressData: this.stressData
        })
      });
      
      const result = await response.json();
      if (result.success) {
        alert('高分辨率快照保存成功！');
        this.hideSaveModal();
      } else {
        alert('保存失败: ' + result.error);
      }
    } catch (err) {
      console.error('保存快照失败:', err);
      alert('保存快照失败');
    }
  }
  
  async loadSnapshot(id) {
    try {
      const response = await fetch(`/api/snapshots/${id}`);
      const result = await response.json();
      
      if (result.success) {
        const snap = result.data;
        
        this.params.biteForce = snap.bite_force;
        this.params.lateralMovement = snap.lateral_movement;
        this.params.foodHardness = snap.food_hardness;
        
        if (snap.wear_data && snap.wear_data.upper_0 && snap.wear_data.upper_0.cusps[0].samples) {
          this.wearData = JSON.parse(JSON.stringify(snap.wear_data));
        } else {
          this.wearData = this.upgradeWearData(snap.wear_data);
        }
        
        this.stressData = JSON.parse(JSON.stringify(snap.stress_data));
        
        document.getElementById('biteForce').value = snap.bite_force;
        document.getElementById('forceValue').textContent = snap.bite_force;
        document.getElementById('lateralMovement').value = snap.lateral_movement;
        document.getElementById('lateralValue').textContent = snap.lateral_movement.toFixed(1);
        document.getElementById('foodHardness').value = snap.food_hardness;
        document.getElementById('hardnessValue').textContent = snap.food_hardness.toFixed(1);
        
        this.updateContactDetection();
        this.draw();
        this.updateDataDisplay();
        this.hideLoadModal();
        
        console.log('📸 高分辨率快照加载成功:', snap.name);
      }
    } catch (err) {
      console.error('加载快照失败:', err);
      alert('加载快照失败');
    }
  }
  
  upgradeWearData(oldData) {
    const newData = {};
    Object.keys(oldData).forEach(toothId => {
      const oldWear = oldData[toothId];
      const tooth = this.teeth.find(t => t.id === toothId);
      if (!tooth) return;
      
      newData[toothId] = {
        total: oldWear.total || 0,
        cusps: (oldWear.cusps || []).map((oldCusp, idx) => ({
          total: typeof oldCusp === 'number' ? oldCusp : (oldCusp.total || 0),
          samples: [0, 0, 0, 0, 0].map((_, i) => 
            typeof oldCusp === 'number' ? oldCusp * (0.8 + Math.random() * 0.4) / 5 : (oldCusp.total || 0) * (0.8 + Math.random() * 0.4) / 5
          ),
          maxDepth: typeof oldCusp === 'number' ? oldCusp * 0.5 : (oldCusp.maxDepth || (oldCusp.total || 0) * 0.5),
          slidingDistance: 0
        })),
        history: []
      };
    });
    return newData;
  }
  
  async deleteSnapshot(id) {
    if (!confirm('确定要删除这个快照吗？')) return;
    
    try {
      const response = await fetch(`/api/snapshots/${id}`, {
        method: 'DELETE'
      });
      
      const result = await response.json();
      if (result.success) {
        alert('快照删除成功');
        this.showLoadModal();
      }
    } catch (err) {
      console.error('删除快照失败:', err);
      alert('删除快照失败');
    }
  }
}

let sim;
document.addEventListener('DOMContentLoaded', () => {
  sim = new DentalOcclusionSimulator();
});
