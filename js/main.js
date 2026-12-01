import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

let camera, scene, renderer;
let clock = new THREE.Clock();

let playerModel, playerMixer;
let playerActions = {}; 
let currentAction = null;
let modelLoadedCount = 0;

// 조이스틱 및 물리 변수
let joyX = 0, joyY = 0; 
let moveSpeed = 0; 
const maxSpeed = 7.0; 
let isJumping = false;
let velocityY = 0;

// 키보드 상태 변수
const keys = { w: false, a: false, s: false, d: false, ctrl: false };
let isKeyboardActive = false;
let keyX = 0, keyY = 0;

let cameraTheta = Math.PI; 
let cameraPhi = Math.PI / 3; 
let cameraRadius = 8; 

let introState = 0; 
let introProgress = 0;

const ectCenter = new THREE.Vector3(0, 0, 0);
const playerStartPos = new THREE.Vector3(0, 0, 45); 
const flyStartPos = new THREE.Vector3(100, 150, 100);

// 충돌 및 상호작용 관련 배열
let collidableMeshes = []; // 벽, 바닥 등 충돌 가능한 객체들
let doors = [];            // 자동문 객체들
let upEscZone, downEscZone;
let upEscBox = new THREE.Box3(); 
let downEscBox = new THREE.Box3(); 

init();
animate();

function init() {
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x87ceeb);
    scene.fog = new THREE.Fog(0x87ceeb, 20, 500);

    camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.1, 1000);
    camera.position.copy(flyStartPos);

    const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
    scene.add(ambientLight);
    const dirLight = new THREE.DirectionalLight(0xffffff, 1.5);
    dirLight.position.set(50, 200, 100);
    scene.add(dirLight);

    // 에스컬레이터 탑승 구역 (투명 처리하여 표시선 제거 유지)
    const escGeo = new THREE.BoxGeometry(1.5, 8, 8);
    const escMatUp = new THREE.MeshBasicMaterial({ visible: false });
    const escMatDown = new THREE.MeshBasicMaterial({ visible: false });
    
    // Z: 4.15 부터 시작해 건물 안쪽(-Z)으로 들어간다고 가정하여 중심점 Z를 0.5로 설정
    upEscZone = new THREE.Mesh(escGeo, escMatUp);
    upEscZone.position.set(-0.11, 4.0, 0.5); 
    scene.add(upEscZone);

    downEscZone = new THREE.Mesh(escGeo, escMatDown);
    downEscZone.position.set(-2.44, 4.0, 0.5); 
    scene.add(downEscZone);

    // ==========================================
    // [추가] 2층 웰컴보드 및 삼성메디슨 게이트 생성 (사진 고증 바탕 절차적 모델링)
    // ==========================================
    
    // 1. 웰컴보드 (동선5: 벽면에 밀착된 얇은 디스플레이 형태)
    const boardGroup = new THREE.Group();
    // 튀어나온 가벽 제거, Z축을 기존 건물 벽면 근처(-18.5)로 바짝 밀착
    boardGroup.position.set(2.0, 4.0, -18.5); 

    // 스크린 (얇은 보드 형태)
    const screenGeo = new THREE.BoxGeometry(6, 3.5, 0.1);
    const screenMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x88ccff, emissiveIntensity: 0.5 });
    const screenMesh = new THREE.Mesh(screenGeo, screenMat);
    screenMesh.position.set(0, 2.5, 0); 
    boardGroup.add(screenMesh);
    collidableMeshes.push(screenMesh); // 얇은 보드 자체만 충돌체로
    scene.add(boardGroup);

    // 2. 삼성메디슨 출입 게이트 및 검색대 (동선6: 사진 참고)
    const gateGroup = new THREE.Group();
    gateGroup.position.set(0, 4.0, 0); 

    // 2-1. 문형 금속 탐지기(Walk-through Metal Detector) 생성
    function createMetalDetector(xPos, zPos) {
        const group = new THREE.Group();
        const mat = new THREE.MeshStandardMaterial({ color: 0xdddddd, roughness: 0.4 }); // 밝은 회색
        
        // 양쪽 기둥 (사람이 +X 방향으로 지나가므로 기둥은 Z축으로 벌어짐)
        const sideGeo = new THREE.BoxGeometry(0.6, 2.4, 0.8);
        const side1 = new THREE.Mesh(sideGeo, mat);
        side1.position.set(0, 1.2, 0.65);
        const side2 = new THREE.Mesh(sideGeo, mat);
        side2.position.set(0, 1.2, -0.65);
        
        // 상단 헤드
        const topGeo = new THREE.BoxGeometry(0.6, 0.4, 2.1);
        const top = new THREE.Mesh(topGeo, mat);
        top.position.set(0, 2.6, 0);

        group.add(side1, side2, top);
        group.position.set(xPos, 0, zPos);
        
        collidableMeshes.push(side1, side2);
        gateGroup.add(group);
    }

    // 금속탐지기 2대 배치 (에스컬레이터 하차 후 우측 +X 방향)
    createMetalDetector(6.0, -7.0);
    createMetalDetector(6.0, -10.0);

    // 2-2. 스피드 게이트 출입구 (금속탐지기 바로 뒤쪽)
    function createSpeedGatePillar(xPos, zPos) {
        // 본체 (어두운 대리석 느낌의 기둥)
        const geo = new THREE.BoxGeometry(1.2, 1.1, 0.4); 
        const mat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.1, metalness: 0.5 });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(xPos, 0.55, zPos);

        // 상단 (은색 포인트 덮개)
        const topGeo = new THREE.BoxGeometry(1.2, 0.05, 0.4);
        const topMat = new THREE.MeshStandardMaterial({ color: 0x888888, metalness: 0.7 });
        const topMesh = new THREE.Mesh(topGeo, topMat);
        topMesh.position.set(0, 0.55, 0);
        mesh.add(topMesh);

        // 파란색/초록색 LED 포인트 (진입 가능 표시)
        const ledGeo = new THREE.BoxGeometry(0.1, 0.1, 0.1);
        const ledMat = new THREE.MeshBasicMaterial({ color: 0x0044ff });
        const ledMesh = new THREE.Mesh(ledGeo, ledMat);
        ledMesh.position.set(-0.55, 0.55, 0); // 플레이어를 향하는 앞면
        mesh.add(ledMesh);

        gateGroup.add(mesh);
        collidableMeshes.push(mesh);
    }
    
    // 기둥 3개로 2개 레인(통로) 구성
    // 금속탐지기(X=6.0)를 통과한 직후(X=8.0) 위치
    createSpeedGatePillar(8.0, -5.5);
    createSpeedGatePillar(8.0, -8.5);
    createSpeedGatePillar(8.0, -11.5);

    // 파란 유리 플랩
    function createGlassFlap(xPos, zPos) {
        const glassGeo = new THREE.BoxGeometry(0.1, 0.7, 2.6); 
        const glassMat = new THREE.MeshStandardMaterial({ color: 0x4488ff, transparent: true, opacity: 0.4 });
        const glass = new THREE.Mesh(glassGeo, glassMat);
        // 기둥 상단 높이에 맞춤
        glass.position.set(xPos, 0.75, zPos); 
        gateGroup.add(glass);
        collidableMeshes.push(glass);
    }
    
    // 레인 중앙 플랩 배치
    createGlassFlap(8.0, -7.0);
    createGlassFlap(8.0, -10.0);

    // 2-3. 우측에 서있는 검은색 스탠드(키오스크) 오브젝트 (사진 우측 전경)
    const kioskGeo = new THREE.BoxGeometry(0.4, 2.0, 0.6);
    const kioskMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.3 });
    const kioskMesh = new THREE.Mesh(kioskGeo, kioskMat);
    // 게이트 앞쪽 우측에 배치
    kioskMesh.position.set(4.0, 1.0, -12.5);
    gateGroup.add(kioskMesh);
    collidableMeshes.push(kioskMesh);

    scene.add(gateGroup);

    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.setSize(window.innerWidth, window.innerHeight);
    document.body.appendChild(renderer.domElement);

    const loader = new GLTFLoader();

    // 1. 건물 모델 로드 (충돌체 및 문 분류)
    loader.load('assets/east_central_tower_gangdong_36F.glb', (gltf) => {
        const building = gltf.scene;
        scene.add(building);
        
        // 맵 내부의 모든 Mesh를 뒤져서 분류
        building.traverse((child) => {
            if (child.isMesh) {
                const name = child.name.toLowerCase();
                // 모델 이름에 문/door/유리 등이 들어가면 '자동문'으로 처리
                if (name.includes('door') || name.includes('문') || name.includes('gate') || name.includes('glass')) {
                    doors.push({ mesh: child, initialRot: child.rotation.y });
                    // 문은 열리면 통과해야 하므로 충돌체(collidableMeshes)에서 제외
                } else {
                    collidableMeshes.push(child); // 나머지는 전부 벽/바닥으로 인식
                }
            }
        });
        checkLoading();
    }, undefined, (e) => console.error(e));

    // 2. 캐릭터 모델 로드
    loader.load('assets/walk_roy.glb', (gltf) => {
        playerModel = gltf.scene;
        playerModel.position.copy(playerStartPos);
        playerModel.lookAt(ectCenter); 
        scene.add(playerModel);

        playerMixer = new THREE.AnimationMixer(playerModel);
        const anims = gltf.animations;
        if(anims && anims.length > 0) {
            playerActions['Idle'] = playerMixer.clipAction(anims.find(a => a.name.toLowerCase().includes('idle')) || anims[0]);
            playerActions['Walk'] = playerMixer.clipAction(anims.find(a => a.name.toLowerCase().includes('walk')) || anims[1] || anims[0]);
            playerActions['Run'] = playerMixer.clipAction(anims.find(a => a.name.toLowerCase().includes('run')) || anims[2] || anims[0]);
            playerActions['Attack'] = playerMixer.clipAction(anims.find(a => a.name.toLowerCase().includes('attack')) || anims[3] || anims[0]);
            playerActions['Dance'] = playerMixer.clipAction(anims.find(a => a.name.toLowerCase().includes('dance')) || anims[4] || anims[0]);
            playerActions['Jump'] = playerMixer.clipAction(anims.find(a => a.name.toLowerCase().includes('jump')) || anims[0]);
            playAnimation('Idle');
        }
        checkLoading();
    }, undefined, (e) => console.error(e));

    window.addEventListener('resize', onWindowResize);
}

function checkLoading() {
    modelLoadedCount++;
    if (modelLoadedCount >= 2) {
        // 로딩 완료 시 UI 숨김 (자동 투어 자막 롤백)
        const ui = document.getElementById('loadingUI');
        if (ui) ui.style.display = 'none';
        
        introState = 1; 
        initJoysticks();
        initButtons();
        initKeyboard(); // 키보드 조작 초기화 추가
    }
}

function playAnimation(name) {
    const action = playerActions[name];
    if (!action || currentAction === action) return;
    if (currentAction) currentAction.fadeOut(0.2);
    action.reset().fadeIn(0.2).play();
    currentAction = action;
}

function initJoysticks() {
    const joyLeft = nipplejs.create({ zone: document.getElementById('joystick-left'), mode: 'dynamic', color: 'white', size: 120 });
    joyLeft.on('move', (evt, data) => {
        if(introState !== 4) return;
        joyX = Math.cos(data.angle.radian);
        joyY = Math.sin(data.angle.radian);
        const force = Math.min(data.force, 1);
        moveSpeed = force * maxSpeed;
        if (!isJumping && !isKeyboardActive) {
            if(force > 0.7) playAnimation('Run');
            else playAnimation('Walk');
        }
    });
    joyLeft.on('end', () => {
        joyX = 0; joyY = 0; moveSpeed = 0;
        if(introState === 4 && !isJumping && !isKeyboardActive) playAnimation('Idle');
    });

    const joyRight = nipplejs.create({ zone: document.getElementById('joystick-right'), mode: 'dynamic', color: 'gray', size: 120 });
    joyRight.on('move', (evt, data) => {
        if(introState !== 4) return;
        const dx = Math.cos(data.angle.radian) * data.force;
        const dy = Math.sin(data.angle.radian) * data.force;
        cameraTheta -= dx * 0.05; 
        cameraPhi -= dy * 0.05;   
        cameraPhi = Math.max(0.1, Math.min(Math.PI / 2 - 0.1, cameraPhi));
    });
}

function initButtons() {
    document.getElementById('btn-jump').addEventListener('click', () => { 
        if(introState===4 && !isJumping) {
            isJumping = true;
            velocityY = 8.0; 
            playAnimation('Jump');
        } 
    });
    document.getElementById('btn-walk').addEventListener('click', () => { if(introState===4) playAnimation('Walk'); });
    document.getElementById('btn-run').addEventListener('click', () => { if(introState===4) playAnimation('Run'); });
    document.getElementById('btn-attack').addEventListener('click', () => { if(introState===4) playAnimation('Attack'); });
    document.getElementById('btn-dance').addEventListener('click', () => { if(introState===4) playAnimation('Dance'); });
}

function updateKeyMove() {
    keyX = (keys.d ? 1 : 0) - (keys.a ? 1 : 0);
    keyY = (keys.w ? 1 : 0) - (keys.s ? 1 : 0);
    
    if (keyX !== 0 || keyY !== 0) {
        isKeyboardActive = true;
        // 대각선 이동 시 속도 정규화 (1.0)
        const len = Math.sqrt(keyX * keyX + keyY * keyY);
        keyX /= len; 
        keyY /= len;
        if (!isJumping) playAnimation(keys.ctrl ? 'Run' : 'Walk');
    } else {
        isKeyboardActive = false;
        if (!isJumping && moveSpeed === 0) playAnimation('Idle');
    }
}

function initKeyboard() {
    window.addEventListener('keydown', (e) => {
        if (introState !== 4) return;
        switch(e.code) {
            case 'KeyW': case 'ArrowUp': keys.w = true; updateKeyMove(); break;
            case 'KeyS': case 'ArrowDown': keys.s = true; updateKeyMove(); break;
            case 'KeyA': case 'ArrowLeft': keys.a = true; updateKeyMove(); break;
            case 'KeyD': case 'ArrowRight': keys.d = true; updateKeyMove(); break;
            case 'ControlLeft': case 'ControlRight': keys.ctrl = true; updateKeyMove(); break;
            case 'Space': 
                if(!isJumping) {
                    isJumping = true; 
                    velocityY = 8.0; 
                    playAnimation('Jump');
                }
                break;
            case 'KeyZ':
                playAnimation('Attack');
                break;
        }
    });

    window.addEventListener('keyup', (e) => {
        if (introState !== 4) return;
        switch(e.code) {
            case 'KeyW': case 'ArrowUp': keys.w = false; updateKeyMove(); break;
            case 'KeyS': case 'ArrowDown': keys.s = false; updateKeyMove(); break;
            case 'KeyA': case 'ArrowLeft': keys.a = false; updateKeyMove(); break;
            case 'KeyD': case 'ArrowRight': keys.d = false; updateKeyMove(); break;
            case 'ControlLeft': case 'ControlRight': keys.ctrl = false; updateKeyMove(); break;
        }
    });
}

function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}

function animate() {
    requestAnimationFrame(animate);
    const delta = Math.min(clock.getDelta(), 0.1);

    if (playerMixer) playerMixer.update(delta);

    // ==========================================
    // [인트로 상태 머신]
    // ==========================================
    if (introState === 1) {
        introProgress += delta * 0.15;
        if (introProgress >= 1) {
            introProgress = 0; introState = 2; 
        } else {
            const radius = 150 - (100 * introProgress);
            const height = 150 - (148 * introProgress);
            const angle = introProgress * Math.PI * 2; 
            camera.position.set(Math.sin(angle) * radius, height, Math.cos(angle) * radius);
            camera.lookAt(ectCenter);
        }
    } 
    else if (introState === 2) {
        introProgress += delta * 0.5; 
        const faceTargetPos = playerStartPos.clone().add(new THREE.Vector3(0, 1.5, -4));
        const faceTargetLook = playerStartPos.clone().add(new THREE.Vector3(0, 1.5, 0));
        camera.position.lerp(faceTargetPos, 0.05);
        camera.lookAt(new THREE.Vector3(0, 50, 0).lerp(faceTargetLook, introProgress));
        if (introProgress >= 1) {
            introState = 3;
            setTimeout(() => { introState = 4; document.getElementById('gameUI').style.display = 'block'; }, 1000);
        }
    }
    // ==========================================
    // [게임 조작 및 물리엔진 (TPS)]
    // ==========================================
    else if (introState === 4 && playerModel) {
        
        // 1. 자동문 상호작용 로직
        doors.forEach(doorObj => {
            const door = doorObj.mesh;
            const dist = playerModel.position.distanceTo(door.position);
            if (dist < 4.0) {
                door.rotation.y = THREE.MathUtils.lerp(door.rotation.y, doorObj.initialRot + Math.PI / 2, 5 * delta);
            } else {
                door.rotation.y = THREE.MathUtils.lerp(door.rotation.y, doorObj.initialRot, 5 * delta);
            }
        });

        // 2. 에스컬레이터 탑승 감지 (자동 Z축 이동)
        upEscBox.setFromObject(upEscZone);
        downEscBox.setFromObject(downEscZone);
        
        if (upEscBox.containsPoint(playerModel.position)) {
            playerModel.position.z -= 1.5 * delta; // 상행: 건물 안쪽으로 자동 이동
        } else if (downEscBox.containsPoint(playerModel.position)) {
            playerModel.position.z += 1.5 * delta; // 하행: 건물 바깥쪽으로 자동 이동
        }

        // 3. 중력 및 바닥(Floor) 충돌 인식 (에스컬레이터 계단 물리적 인식 포함)
        velocityY -= 20.0 * delta; // 중력 가속도
        playerModel.position.y += velocityY * delta;
        
        // 공중에서 바닥을 향해 레이저 발사
        const rayDown = new THREE.Raycaster(
            new THREE.Vector3(playerModel.position.x, playerModel.position.y + 1.0, playerModel.position.z),
            new THREE.Vector3(0, -1, 0)
        );
        const floorHits = rayDown.intersectObjects(collidableMeshes, false);
        
        let floorY = 0; // 지상 0층 (기본값)
        if (floorHits.length > 0) {
            floorY = floorHits[0].point.y; 
        }

        // 캐릭터가 바닥(또는 계단) 높이보다 아래로 떨어지면 착지
        if (playerModel.position.y <= floorY) {
            playerModel.position.y = floorY;
            if (isJumping) {
                isJumping = false;
                // 착지 시 조이스틱 또는 키보드 조작 여부에 따라 애니메이션 복구
                const currentMoveSpeed = isKeyboardActive ? maxSpeed : moveSpeed;
                if (currentMoveSpeed > 0) playAnimation(currentMoveSpeed > 3 ? 'Run' : 'Walk');
                else playAnimation('Idle');
            }
            velocityY = 0;
        }

        // 4. 캐릭터 이동 (전후좌우) 및 벽 충돌 처리 (조이스틱 & 키보드 통합)
        let currentMoveSpeed = 0;
        if (isKeyboardActive) {
            currentMoveSpeed = keys.ctrl ? maxSpeed * 1.5 : maxSpeed;
        } else {
            currentMoveSpeed = moveSpeed;
        }
        
        const currentJoyX = isKeyboardActive ? keyX : joyX;
        const currentJoyY = isKeyboardActive ? keyY : joyY;

        if (currentMoveSpeed > 0) {
            const camForward = new THREE.Vector3();
            camera.getWorldDirection(camForward);
            camForward.y = 0; 
            camForward.normalize();
            
            const upVector = new THREE.Vector3(0, 1, 0);
            const camRight = new THREE.Vector3().crossVectors(camForward, upVector).normalize();

            const moveDir = new THREE.Vector3();
            moveDir.addScaledVector(camForward, currentJoyY);
            moveDir.addScaledVector(camRight, currentJoyX); 
            moveDir.normalize();

            // --- 벽 충돌(Wall Collision) 체크 ---
            const rayWall = new THREE.Raycaster(
                new THREE.Vector3(playerModel.position.x, playerModel.position.y + 1.0, playerModel.position.z), // 배꼽 높이
                moveDir
            );
            const wallHits = rayWall.intersectObjects(collidableMeshes, false);
            
            // 가려는 방향 0.6m 이내에 벽이 없으면(안 부딪히면) 이동 승인
            if (wallHits.length === 0 || wallHits[0].distance > 0.6) {
                playerModel.position.addScaledVector(moveDir, currentMoveSpeed * delta);
            }

            // 캐릭터 몸통 부드러운 회전
            const targetPos = playerModel.position.clone().add(moveDir);
            const currentQuat = playerModel.quaternion.clone();
            
            playerModel.lookAt(targetPos);
            const targetQuat = playerModel.quaternion.clone();
            
            playerModel.quaternion.copy(currentQuat);
            playerModel.quaternion.slerp(targetQuat, 10 * delta);
        }

        // 5. 카메라 추적
        const targetCamPos = new THREE.Vector3(
            playerModel.position.x + cameraRadius * Math.sin(cameraPhi) * Math.sin(cameraTheta),
            playerModel.position.y + 1.5 + cameraRadius * Math.cos(cameraPhi), 
            playerModel.position.z + cameraRadius * Math.sin(cameraPhi) * Math.cos(cameraTheta)
        );
        camera.position.lerp(targetCamPos, 0.1);
        camera.lookAt(playerModel.position.clone().add(new THREE.Vector3(0, 1.5, 0)));

        // [현재 좌표 확인용 디버그 출력]
        document.getElementById('debug-ui').innerText = 
            `X: ${playerModel.position.x.toFixed(2)} | Y: ${playerModel.position.y.toFixed(2)} | Z: ${playerModel.position.z.toFixed(2)}`;
    }
    
    renderer.render(scene, camera);
}