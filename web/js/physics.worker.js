importScripts('./dist/physics_engine.js');

class PhysicsWorker {
    constructor() {
        this.physicsWorld = null;
        this.module = null;
        this.running = false;
        this.paused = false;
        this.lastTime = 0;
        this.accumulator = 0;
        this.fixedDt = 1 / 60;
        this.maxFrameTime = 0.25;
        this.frameCount = 0;
        this.stats = {
            simulationTime: 0,
            broadphasePairs: 0
        };

        this.pendingCommands = [];
        this.syncInterval = null;

        this.init();
    }

    async init() {
        try {
            this.postMessage({ type: 'status', status: 'loading', message: '加载 WASM 模块...' });

            if (typeof PhysicsModule === 'undefined') {
                throw new Error('physics_engine.js 未正确加载');
            }

            this.module = await PhysicsModule();
            this.physicsWorld = new this.module.PhysicsWorld();

            this.physicsWorld.addStaticPlane(0, 0.2, 0.8);

            const platforms = [
                { pos: [-10, 1, -6],   size: [5, 0.5, 5] },
                { pos: [10,  2, -4],   size: [3.5, 1, 3.5] },
                { pos: [0,   0.8, 9],  size: [7, 0.5, 3] },
                { pos: [-6,  3.5, 6],  size: [2, 0.3, 2] },
                { pos: [5,   4, 2],    size: [1.8, 0.25, 1.8] }
            ];

            platforms.forEach(p => {
                const [x, y, z] = p.pos;
                const [hx, hy, hz] = p.size;
                this.physicsWorld.addStaticBox(hx, hy, hz, x, y, z, 0.2, 0.7);
            });

            const floorSize = 40;
            const wallHeight = 6;
            const wallThickness = 0.5;
            const walls = [
                { pos: [0, wallHeight / 2, -floorSize], size: [floorSize * 2, wallHeight, wallThickness] },
                { pos: [0, wallHeight / 2, floorSize], size: [floorSize * 2, wallHeight, wallThickness] },
                { pos: [-floorSize, wallHeight / 2, 0], size: [wallThickness, wallHeight, floorSize * 2] },
                { pos: [floorSize, wallHeight / 2, 0], size: [wallThickness, wallHeight, floorSize * 2] }
            ];

            walls.forEach(w => {
                const [x, y, z] = w.pos;
                const [hx, hy, hz] = w.size;
                this.physicsWorld.addStaticBox(hx, hy, hz, x, y, z, 0.2, 0.5);
            });

            this.physicsWorld.setSolverParameters(8, 4, 0.2, 0.01);

            this.postMessage({ type: 'status', status: 'ready', message: '物理引擎就绪' });

            setTimeout(() => this.spawnInitialStack(), 200);

            this.startLoop();

        } catch (e) {
            console.error('物理引擎初始化失败:', e);
            this.postMessage({ type: 'status', status: 'error', message: e.message });
        }
    }

    spawnInitialStack() {
        if (!this.physicsWorld) return;

        const restitution = 0.3;
        const baseX = 3;
        const baseZ = -8;

        for (let i = 0; i < 8; i++) {
            const radius = 0.5;
            const mass = 4 / 3 * Math.PI * radius * radius * radius;
            const id = this.physicsWorld.addSphere(
                radius, Math.max(mass, 0.5),
                baseX, 0.6 + i * 1.05, baseZ,
                restitution, 0.4
            );
        }

        for (let i = 0; i < 5; i++) {
            for (let j = 0; j < 5 - i; j++) {
                const h = 0.35;
                const mass = h * h * h * 8;
                const id = this.physicsWorld.addBox(
                    h, h, h, Math.max(mass, 0.5),
                    -3 + j * 0.75 + i * 0.375, 0.4 + i * 0.73, 0,
                    restitution * 0.8, 0.6
                );
            }
        }
    }

    startLoop() {
        if (this.running) return;
        this.running = true;
        this.lastTime = performance.now();

        this.syncInterval = setInterval(() => this.sendState(), 16);

        this.loop();
    }

    loop() {
        if (!this.running) return;

        const now = performance.now();
        let dt = (now - this.lastTime) / 1000;
        this.lastTime = now;

        if (dt > this.maxFrameTime) {
            dt = this.maxFrameTime;
        }

        this.processPendingCommands();

        if (!this.paused && this.physicsWorld) {
            const simStart = performance.now();

            this.accumulator += dt;
            while (this.accumulator >= this.fixedDt) {
                this.physicsWorld.step(this.fixedDt);
                this.accumulator -= this.fixedDt;
            }

            this.stats.simulationTime = performance.now() - simStart;
            this.frameCount++;
        }

        setTimeout(() => this.loop(), 0);
    }

    sendState() {
        if (!this.physicsWorld) return;

        try {
            const stateView = this.physicsWorld.getStateBuffer();
            const bodyCount = this.physicsWorld.getDynamicBodyCount();

            if (stateView && stateView.length > 0) {
                const copy = new Uint8Array(stateView.length);
                copy.set(stateView);

                this.postMessage({
                    type: 'state',
                    buffer: copy.buffer,
                    byteOffset: copy.byteOffset,
                    byteLength: copy.byteLength,
                    bodyCount: bodyCount,
                    stats: { ...this.stats },
                    paused: this.paused
                }, [copy.buffer]);
            }
        } catch (e) {
            console.warn('发送状态失败:', e);
        }
    }

    processPendingCommands() {
        while (this.pendingCommands.length > 0) {
            const cmd = this.pendingCommands.shift();
            this.executeCommand(cmd);
        }
    }

    executeCommand(cmd) {
        if (!this.physicsWorld) return;

        switch (cmd.action) {
            case 'addSphere': {
                const { radius, mass, x, y, z, restitution, friction } = cmd;
                const id = this.physicsWorld.addSphere(radius, mass, x, y, z, restitution, friction);
                if (cmd.vx !== undefined) {
                    this.physicsWorld.setBodyVelocity(id, cmd.vx, cmd.vy, cmd.vz);
                }
                break;
            }
            case 'addBox': {
                const { hx, hy, hz, mass, x, y, z, restitution, friction } = cmd;
                const id = this.physicsWorld.addBox(hx, hy, hz, mass, x, y, z, restitution, friction);
                if (cmd.vx !== undefined) {
                    this.physicsWorld.setBodyVelocity(id, cmd.vx, cmd.vy, cmd.vz);
                }
                break;
            }
            case 'removeBody':
                this.physicsWorld.removeBody(cmd.id);
                break;
            case 'setGravity':
                this.physicsWorld.setGravity(cmd.value);
                break;
            case 'setSolverParams':
                this.physicsWorld.setSolverParameters(cmd.velIters, cmd.posIters, cmd.baumgarte, cmd.slop);
                break;
            case 'setBodyVelocity':
                this.physicsWorld.setBodyVelocity(cmd.id, cmd.vx, cmd.vy, cmd.vz);
                break;
            case 'setBodyPosition':
                this.physicsWorld.setBodyPosition(cmd.id, cmd.x, cmd.y, cmd.z);
                break;
            case 'clear':
                this.physicsWorld.clear();
                this.postMessage({ type: 'cleared' });
                break;
            case 'reset':
                this.physicsWorld.clear();
                this.spawnInitialStack();
                break;
            case 'pause':
                this.paused = true;
                this.postMessage({ type: 'pauseChanged', paused: true });
                break;
            case 'resume':
                this.paused = false;
                this.lastTime = performance.now();
                this.postMessage({ type: 'pauseChanged', paused: false });
                break;
            case 'togglePause':
                this.paused = !this.paused;
                if (!this.paused) {
                    this.lastTime = performance.now();
                }
                this.postMessage({ type: 'pauseChanged', paused: this.paused });
                break;
        }
    }

    postMessage(data, transfer) {
        if (transfer) {
            self.postMessage(data, transfer);
        } else {
            self.postMessage(data);
        }
    }

    handleMessage(e) {
        const cmd = e.data;

        if (cmd.action === 'syncImmediate') {
            this.sendState();
            return;
        }

        this.pendingCommands.push(cmd);
    }
}

const worker = new PhysicsWorker();

self.onmessage = (e) => {
    worker.handleMessage(e);
};

self.onerror = (e) => {
    console.error('Worker 错误:', e);
    self.postMessage({ type: 'status', status: 'error', message: e.message });
};
