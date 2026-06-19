const STRIDE_FLOATS = 6;

class OrbitCamera {
    constructor(camera, domElement) {
        this.camera = camera;
        this.dom = domElement;

        this.target = new THREE.Vector3(0, 3, 0);

        this.distance = 22;
        this.minDistance = 5;
        this.maxDistance = 60;

        this.azimuth = 0.6;
        this.elevation = 0.35;
        this.minElevation = -1.2;
        this.maxElevation = 1.4;

        this.isDragging = false;
        this.lastX = 0;
        this.lastY = 0;

        this.rotateSpeed = 0.005;
        this.zoomSpeed = 0.0015;

        this.init();
    }

    init() {
        this.dom.addEventListener('mousedown', (e) => this.onMouseDown(e));
        document.addEventListener('mousemove', (e) => this.onMouseMove(e));
        document.addEventListener('mouseup', () => this.onMouseUp());
        this.dom.addEventListener('wheel', (e) => this.onWheel(e), { passive: false });
        this.dom.addEventListener('contextmenu', (e) => e.preventDefault());

        this.update(0);
    }

    onMouseDown(e) {
        if (e.target.closest('.glass-card, .spawn-btn, input, button')) return;
        this.isDragging = true;
        this.lastX = e.clientX;
        this.lastY = e.clientY;
        this.dom.style.cursor = 'grabbing';
    }

    onMouseMove(e) {
        if (!this.isDragging) return;
        const dx = e.clientX - this.lastX;
        const dy = e.clientY - this.lastY;
        this.lastX = e.clientX;
        this.lastY = e.clientY;

        this.azimuth -= dx * this.rotateSpeed;
        this.elevation += dy * this.rotateSpeed;
        this.elevation = Math.max(this.minElevation, Math.min(this.maxElevation, this.elevation));
    }

    onMouseUp() {
        this.isDragging = false;
        this.dom.style.cursor = '';
    }

    onWheel(e) {
        e.preventDefault();
        const delta = -e.deltaY;
        this.distance *= (1 - delta * this.zoomSpeed);
        this.distance = Math.max(this.minDistance, Math.min(this.maxDistance, this.distance));
    }

    update(dt) {
        const x = this.target.x + this.distance * Math.cos(this.elevation) * Math.sin(this.azimuth);
        const y = this.target.y + this.distance * Math.sin(this.elevation);
        const z = this.target.z + this.distance * Math.cos(this.elevation) * Math.cos(this.azimuth);

        this.camera.position.set(x, y, z);
        this.camera.lookAt(this.target);
    }
}

class PhysicsApp {
    constructor() {
        this.scene = null;
        this.camera = null;
        this.renderer = null;
        this.orbit = null;
        this.meshes = new Map();
        this.clock = null;
        this.paused = false;
        this.frameCount = 0;
        this.fpsTime = 0;
        this.currentFps = 0;
        this.worker = null;
        this.workerReady = false;
        this.gravityReversed = false;
        this.currentGravity = -9.81;

        this.raycaster = new THREE.Raycaster();
        this.mouse = new THREE.Vector2();

        this.stateData = null;
        this.bodyPositions = new Map();

        this.dragState = {
            active: false,
            type: null,
            startPos: { x: 0, y: 0 },
            lastPos: { x: 0, y: 0 },
            startTime: 0,
            lastTime: 0
        };

        this.init();
    }

    async init() {
        this.setupThreeJS();
        this.createGroundAndLights();
        this.setupEventListeners();
        await this.initPhysicsWorker();
        this.animate();
    }

    setupThreeJS() {
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0x0f172a);
        this.scene.fog = new THREE.FogExp2(0x0f172a, 0.012);

        const container = document.getElementById('canvas-container');
        const width = window.innerWidth;
        const height = window.innerHeight;

        this.camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 500);
        this.renderer = new THREE.WebGLRenderer({ antialias: true });
        this.renderer.setSize(width, height);
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.15;
        container.appendChild(this.renderer.domElement);

        this.orbit = new OrbitCamera(this.camera, this.renderer.domElement);
        this.clock = new THREE.Clock();

        window.addEventListener('resize', () => this.onWindowResize());
    }

    createGroundAndLights() {
        const hemi = new THREE.HemisphereLight(0x818cf8, 0x0f172a, 0.55);
        this.scene.add(hemi);

        const dir = new THREE.DirectionalLight(0xffffff, 1.1);
        dir.position.set(20, 35, 18);
        dir.castShadow = true;
        dir.shadow.mapSize.set(2048, 2048);
        dir.shadow.camera.near = 1;
        dir.shadow.camera.far = 120;
        dir.shadow.camera.left = -50;
        dir.shadow.camera.right = 50;
        dir.shadow.camera.top = 50;
        dir.shadow.camera.bottom = -50;
        dir.shadow.bias = -0.0005;
        this.scene.add(dir);

        const fill = new THREE.DirectionalLight(0xa78bfa, 0.15);
        fill.position.set(-15, 10, -10);
        this.scene.add(fill);

        const starsGeo = new THREE.BufferGeometry();
        const starCount = 800;
        const positions = new Float32Array(starCount * 3);
        for (let i = 0; i < starCount; i++) {
            const r = 150 + Math.random() * 100;
            const theta = Math.random() * Math.PI * 2;
            const phi = Math.acos(2 * Math.random() - 1) * 0.5;
            positions[i*3]     = r * Math.sin(phi) * Math.cos(theta);
            positions[i*3 + 1] = r * Math.cos(phi) + 20;
            positions[i*3 + 2] = r * Math.sin(phi) * Math.sin(theta);
        }
        starsGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        const starsMat = new THREE.PointsMaterial({
            color: 0xf8fafc, size: 0.8, sizeAttenuation: true,
            transparent: true, opacity: 0.85
        });
        this.scene.add(new THREE.Points(starsGeo, starsMat));

        const groundGeo = new THREE.PlaneGeometry(120, 120, 60, 60);
        const pos = groundGeo.attributes.position;
        for (let i = 0; i < pos.count; i++) {
            const x = pos.getX(i), y = pos.getY(i);
            const h = Math.sin(x * 0.06) * 0.15 + Math.cos(y * 0.07) * 0.12
                    + Math.sin(x * 0.2 + y * 0.15) * 0.05;
            pos.setZ(i, h);
        }
        groundGeo.computeVertexNormals();

        const groundMat = new THREE.MeshStandardMaterial({
            color: 0x1e293b, roughness: 0.95, metalness: 0.0
        });
        this.groundPlane = new THREE.Mesh(groundGeo, groundMat);
        this.groundPlane.rotation.x = -Math.PI / 2;
        this.groundPlane.receiveShadow = true;
        this.scene.add(this.groundPlane);

        const grid = new THREE.GridHelper(120, 60, 0x334155, 0x1e293b);
        grid.position.y = 0.02;
        grid.material.opacity = 0.35;
        grid.material.transparent = true;
        this.scene.add(grid);

        this.createStaticPlatforms();
        this.createBoundaryWalls();
    }

    createStaticPlatforms() {
        const platforms = [
            { pos: [-10, 1, -6],   size: [5, 0.5, 5],   color: 0x475569 },
            { pos: [10,  2, -4],   size: [3.5, 1, 3.5], color: 0x334155 },
            { pos: [0,   0.8, 9],  size: [7, 0.5, 3],   color: 0x475569 },
            { pos: [-6,  3.5, 6],  size: [2, 0.3, 2],   color: 0x64748b },
            { pos: [5,   4, 2],    size: [1.8, 0.25, 1.8], color: 0x64748b }
        ];
        platforms.forEach(p => {
            const [x, y, z] = p.pos;
            const [hx, hy, hz] = p.size;
            const geo = new THREE.BoxGeometry(hx*2, hy*2, hz*2);
            const mat = new THREE.MeshStandardMaterial({ color: p.color, roughness: 0.85 });
            const mesh = new THREE.Mesh(geo, mat);
            mesh.position.set(x, y, z);
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            this.scene.add(mesh);
        });
    }

    createBoundaryWalls() {
        const h = 8;
        const t = 0.6;
        const fs = 50;
        const walls = [
            { pos: [0, h/2, -fs], size: [fs*2, h, t] },
            { pos: [0, h/2,  fs], size: [fs*2, h, t] },
            { pos: [-fs, h/2, 0], size: [t, h, fs*2] },
            { pos: [ fs, h/2, 0], size: [t, h, fs*2] }
        ];
        walls.forEach(w => {
            const [x, y, z] = w.pos;
            const [hx, hy, hz] = w.size;
            const geo = new THREE.BoxGeometry(hx*2, hy*2, hz*2);
            const mat = new THREE.MeshStandardMaterial({
                color: 0x0f172a, transparent: true, opacity: 0.0, side: THREE.DoubleSide
            });
            const mesh = new THREE.Mesh(geo, mat);
            mesh.position.set(x, y, z);
            this.scene.add(mesh);
        });
    }

    async initPhysicsWorker() {
        document.getElementById('wasm-status').textContent = '加载中';
        document.getElementById('hud-wasm').className = 'hud-item';

        try {
            this.worker = new Worker('./js/physics.worker.js');
            this.worker.onmessage = (e) => this.handleWorkerMessage(e.data);
            this.worker.onerror = (e) => {
                console.error('Worker error:', e);
                document.getElementById('wasm-status').textContent = '错误';
                document.getElementById('hud-wasm').className = 'hud-item err';
            };
        } catch (e) {
            console.error('Create worker failed:', e);
            document.getElementById('wasm-status').textContent = '失败';
            document.getElementById('hud-wasm').className = 'hud-item err';
        }
    }

    handleWorkerMessage(msg) {
        switch (msg.type) {
            case 'status':
                this.handleStatus(msg);
                break;
            case 'state':
                this.handleStateUpdate(msg);
                break;
            case 'pauseChanged':
                this.paused = msg.paused;
                const btn = document.getElementById('btn-pause');
                btn.querySelector('.emoji').textContent = this.paused ? '▶️' : '⏸️';
                btn.querySelectorAll('span')[1].textContent = this.paused ? '继续' : '暂停';
                break;
            case 'cleared':
                this.clearDynamicMeshes();
                break;
        }
    }

    handleStatus(msg) {
        const el = document.getElementById('wasm-status');
        const hud = document.getElementById('hud-wasm');
        if (msg.status === 'loading') {
            el.textContent = msg.message || '加载中';
            hud.className = 'hud-item';
        } else if (msg.status === 'ready') {
            el.textContent = '就绪';
            hud.className = 'hud-item ok';
            this.workerReady = true;
        } else if (msg.status === 'error') {
            el.textContent = '错误';
            hud.className = 'hud-item err';
            el.title = msg.message;
        }
    }

    handleStateUpdate(msg) {
        this.stateData = new Float32Array(msg.buffer, msg.byteOffset, msg.bodyCount * STRIDE_FLOATS);
        const currentIds = new Set();

        for (let i = 0; i < msg.bodyCount; i++) {
            const offset = i * STRIDE_FLOATS;
            const id = Math.round(this.stateData[offset]);
            const shape = Math.round(this.stateData[offset + 1]);
            const x = this.stateData[offset + 2];
            const y = this.stateData[offset + 3];
            const z = this.stateData[offset + 4];
            const size = this.stateData[offset + 5];

            currentIds.add(id);

            let mesh = this.meshes.get(id);
            if (!mesh) {
                mesh = this.createMeshForBody(id, shape, size);
                if (mesh) this.meshes.set(id, mesh);
            }

            if (mesh) {
                const prev = this.bodyPositions.get(id) || { x, y, z };
                prev.x = x; prev.y = y; prev.z = z;
                this.bodyPositions.set(id, prev);
            }
        }

        for (const [id, mesh] of this.meshes) {
            if (!currentIds.has(id)) {
                this.scene.remove(mesh);
                mesh.geometry.dispose();
                mesh.material.dispose();
                this.meshes.delete(id);
                this.bodyPositions.delete(id);
            }
        }

        document.getElementById('body-count').textContent = msg.bodyCount;
        if (msg.stats && msg.stats.simulationTime !== undefined) {
            document.getElementById('phys-fps-value').textContent = msg.stats.simulationTime.toFixed(1);
        }
    }

    createMeshForBody(id, shape, size) {
        const palette = [
            0xef4444, 0x06b6d4, 0xf59e0b, 0x8b5cf6, 0xec4899,
            0x10b981, 0x3b82f6, 0xf97316, 0x84cc16, 0x0ea5e9, 0xa855f7
        ];
        const color = palette[(id * 7 + 3) % palette.length];

        let geo, mat;
        if (shape === 0) {
            geo = new THREE.SphereGeometry(size, 32, 32);
            mat = new THREE.MeshStandardMaterial({
                color: color, roughness: 0.35, metalness: 0.2
            });
        } else if (shape === 1) {
            geo = new THREE.BoxGeometry(size*2, size*2, size*2);
            mat = new THREE.MeshStandardMaterial({
                color: color, roughness: 0.55, metalness: 0.05
            });
        } else {
            return null;
        }

        const mesh = new THREE.Mesh(geo, mat);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        this.scene.add(mesh);
        return mesh;
    }

    clearDynamicMeshes() {
        for (const [id, mesh] of this.meshes) {
            this.scene.remove(mesh);
            mesh.geometry.dispose();
            mesh.material.dispose();
        }
        this.meshes.clear();
        this.bodyPositions.clear();
        this.stateData = null;
        document.getElementById('body-count').textContent = '0';
    }

    setupEventListeners() {
        document.getElementById('gravity').addEventListener('input', (e) => {
            const val = parseFloat(e.target.value);
            this.currentGravity = val;
            this.gravityReversed = val > 0;
            this.updateGravityUI();
            if (this.worker && this.workerReady) {
                this.worker.postMessage({ action: 'setGravity', value: val });
            }
        });

        document.getElementById('throw-force').addEventListener('input', (e) => {
            document.getElementById('force-val').textContent = e.target.value;
        });

        document.getElementById('restitution').addEventListener('input', (e) => {
            document.getElementById('restitution-val').textContent = parseFloat(e.target.value).toFixed(2);
        });

        document.getElementById('btn-gravity-toggle').addEventListener('click', () => {
            this.toggleGravity();
        });

        document.getElementById('btn-pause').addEventListener('click', () => {
            if (this.worker && this.workerReady) {
                this.worker.postMessage({ action: 'togglePause' });
            }
        });

        document.getElementById('btn-reset').addEventListener('click', () => {
            if (this.worker && this.workerReady) {
                this.clearDynamicMeshes();
                this.worker.postMessage({ action: 'reset' });
            }
        });

        document.getElementById('btn-clear').addEventListener('click', () => {
            if (this.worker && this.workerReady) {
                this.worker.postMessage({ action: 'clear' });
            }
        });

        document.getElementById('btn-rain').addEventListener('click', () => {
            this.spawnRain();
        });

        document.querySelectorAll('.spawn-btn').forEach(btn => {
            btn.addEventListener('dragstart', (e) => this.onDragStart(e));
            btn.addEventListener('dragend', (e) => this.onDragEnd(e));
        });

        document.addEventListener('dragover', (e) => {
            e.preventDefault();
            if (this.dragState.active) {
                this.dragState.lastPos = { x: e.clientX, y: e.clientY };
                this.dragState.lastTime = performance.now();
                this.updateDragGhost(e.clientX, e.clientY);
            }
        });

        document.addEventListener('drop', (e) => {
            e.preventDefault();
            if (this.dragState.active) {
                this.throwObject(e.clientX, e.clientY);
            }
        });

        document.addEventListener('mousemove', (e) => {
            if (!this.dragState.active) {
                this.mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
                this.mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
            }
        });
    }

    toggleGravity() {
        const slider = document.getElementById('gravity');
        const absVal = Math.abs(parseFloat(slider.value));
        if (absVal < 0.01) {
            this.currentGravity = this.gravityReversed ? -9.81 : 9.81;
        } else {
            this.currentGravity = this.gravityReversed ? -absVal : absVal;
        }
        this.gravityReversed = !this.gravityReversed;

        slider.value = this.currentGravity;
        document.getElementById('gravity-val').textContent = this.currentGravity.toFixed(2);

        this.updateGravityUI();

        if (this.worker && this.workerReady) {
            this.worker.postMessage({ action: 'setGravity', value: this.currentGravity });
        }
    }

    updateGravityUI() {
        const btn = document.getElementById('btn-gravity-toggle');
        const emoji = btn.querySelector('.emoji');
        const label = btn.querySelectorAll('span')[1];

        if (this.currentGravity > 0.01) {
            btn.classList.add('reverse');
            emoji.textContent = '⬆️';
            label.textContent = '重力：反向';
        } else if (this.currentGravity < -0.01) {
            btn.classList.remove('reverse');
            emoji.textContent = '⬇️';
            label.textContent = '重力：正常';
        } else {
            btn.classList.remove('reverse');
            emoji.textContent = '➡️';
            label.textContent = '重力：零';
        }
    }

    spawnRain() {
        if (!this.worker || !this.workerReady) return;

        const count = 10;
        const restitution = parseFloat(document.getElementById('restitution').value);
        const types = ['sphere', 'box'];

        for (let i = 0; i < count; i++) {
            const type = types[Math.floor(Math.random() * types.length)];
            const x = (Math.random() - 0.5) * 24;
            const y = 10 + Math.random() * 8;
            const z = (Math.random() - 0.5) * 24;
            const vx = (Math.random() - 0.5) * 4;
            const vy = (Math.random() - 0.5) * 2;
            const vz = (Math.random() - 0.5) * 4;

            if (type === 'sphere') {
                const radius = 0.35 + Math.random() * 0.4;
                const mass = 4/3 * Math.PI * radius * radius * radius;
                this.worker.postMessage({
                    action: 'addSphere',
                    radius: radius, mass: Math.max(mass, 0.5),
                    x, y, z, restitution, friction: 0.4,
                    vx, vy, vz
                });
            } else {
                const h = 0.3 + Math.random() * 0.4;
                const mass = h * h * h * 8;
                this.worker.postMessage({
                    action: 'addBox',
                    hx: h, hy: h, hz: h, mass: Math.max(mass, 0.5),
                    x, y, z,
                    restitution: restitution * 0.8, friction: 0.6,
                    vx, vy, vz
                });
            }
        }
    }

    onDragStart(e) {
        this.dragState.type = e.currentTarget.dataset.type;
        this.dragState.active = true;
        this.dragState.startPos = { x: e.clientX, y: e.clientY };
        this.dragState.lastPos = { x: e.clientX, y: e.clientY };
        this.dragState.startTime = performance.now();
        this.dragState.lastTime = performance.now();

        const ghost = document.getElementById('drag-ghost');
        ghost.className = this.dragState.type;
        ghost.classList.add('show');
        this.updateDragGhost(e.clientX, e.clientY);

        document.getElementById('drag-hint').classList.add('show');

        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', this.dragState.type);
    }

    onDragEnd() {
        const ghost = document.getElementById('drag-ghost');
        ghost.classList.remove('show');
        document.getElementById('drag-hint').classList.remove('show');
    }

    updateDragGhost(x, y) {
        const ghost = document.getElementById('drag-ghost');
        ghost.style.left = x + 'px';
        ghost.style.top = y + 'px';
    }

    throwObject(screenX, screenY) {
        if (!this.worker || !this.workerReady) {
            this.dragState.active = false;
            this.dragState.type = null;
            return;
        }

        const force = parseFloat(document.getElementById('throw-force').value);
        const restitution = parseFloat(document.getElementById('restitution').value);

        this.mouse.x = (screenX / window.innerWidth) * 2 - 1;
        this.mouse.y = -(screenY / window.innerHeight) * 2 + 1;

        this.raycaster.setFromCamera(this.mouse, this.camera);
        const dir = this.raycaster.ray.direction.clone();
        const origin = this.raycaster.ray.origin.clone();

        const dist = 12;
        const spawnPos = origin.add(dir.multiplyScalar(dist));

        const velocity = this.raycaster.ray.direction.clone().multiplyScalar(force);
        velocity.y += force * 0.25;

        if (this.dragState.type === 'sphere') {
            const radius = 0.4 + Math.random() * 0.4;
            const mass = 4/3 * Math.PI * radius * radius * radius;
            this.worker.postMessage({
                action: 'addSphere',
                radius: radius, mass: Math.max(mass, 0.5),
                x: spawnPos.x, y: spawnPos.y, z: spawnPos.z,
                restitution, friction: 0.4,
                vx: velocity.x, vy: velocity.y, vz: velocity.z
            });
        } else {
            const h = 0.3 + Math.random() * 0.5;
            const mass = h * h * h * 8;
            this.worker.postMessage({
                action: 'addBox',
                hx: h, hy: h, hz: h, mass: Math.max(mass, 0.5),
                x: spawnPos.x, y: spawnPos.y, z: spawnPos.z,
                restitution: restitution * 0.8, friction: 0.6,
                vx: velocity.x, vy: velocity.y, vz: velocity.z
            });
        }

        this.dragState.active = false;
        this.dragState.type = null;
    }

    syncPhysicsToRender() {
        if (!this.stateData) return;

        const bodyCount = this.stateData.length / STRIDE_FLOATS;
        for (let i = 0; i < bodyCount; i++) {
            const offset = i * STRIDE_FLOATS;
            const id = Math.round(this.stateData[offset]);

            const mesh = this.meshes.get(id);
            const pos = this.bodyPositions.get(id);
            if (!mesh || !pos) continue;

            mesh.position.set(pos.x, pos.y, pos.z);
        }
    }

    updateFPS(dt) {
        this.frameCount++;
        this.fpsTime += dt;
        if (this.fpsTime >= 0.5) {
            this.currentFps = Math.round(this.frameCount / this.fpsTime);
            document.getElementById('fps').textContent = this.currentFps;
            this.frameCount = 0;
            this.fpsTime = 0;
        }
    }

    onWindowResize() {
        const w = window.innerWidth, h = window.innerHeight;
        this.camera.aspect = w / h;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(w, h);
    }

    animate() {
        requestAnimationFrame(() => this.animate());
        const dt = Math.min(this.clock.getDelta(), 1 / 30);

        this.orbit.update(dt);
        this.syncPhysicsToRender();
        this.updateFPS(dt);

        this.renderer.render(this.scene, this.camera);
    }
}

window.addEventListener('DOMContentLoaded', () => new PhysicsApp());
