import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

let camera, scene, renderer;
let clock = new THREE.Clock();

// 캐릭터 관련 변수
let playerModel, playerMixer;
let playerActions = {}; // 애니메이션 저장소
let currentAction = null;
let modelLoadedCount = 0;

// 조작 및 이동 변수
let moveVector = new THREE.Vector3();
let moveSpeed = 0; // 조이스틱 강도에 따른 속도
const maxSpeed = 5.0; // 캐릭터 최대 이동 속도

// 3인칭 카메라 시점 각도 변수
let cameraTheta = Math.PI; // 좌우 회전각
let cameraPhi = Math.PI / 3; // 상하 회전각 (내려다보는 각도)
let cameraRadius = 8; // 캐릭터와 카메라 사이의 거리

// 인트로 상태 머신
// 0: 로딩 대기 / 1: 건물 비행 회전 / 2: 캐릭터 앞면 비추기 / 3: 1초 대기 / 4: 게임 시작 (TPS)
let introState = 0; 
let introProgress = 0;

// 위치 좌표 세팅
const ectCenter = new THREE.Vector3(0, 0, 0);
const playerStartPos = new THREE.Vector3(0, 0, 45); // 계단(Z:30) 보다 좀 더 뒤쪽
// 비행 시작 좌표 (건물 위)
const flyStartPos = new THREE.Vector3(100, 150, 100);

init();
animate();

function init() {
    // 1. 씬 구성
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x87ceeb);
    scene.fog = new THREE.Fog(0x87ceeb, 20, 500);

    camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.1, 1000);
    camera.position.copy(flyStartPos);

    // 2. 조명 구성
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
    scene.add(ambientLight);
    const dirLight = new THREE.DirectionalLight(0xffffff, 1.5);
    dirLight.position.set(50, 200, 100);
    scene.add(dirLight);

    // 3. 렌더러 구성
    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.setSize(window.innerWidth, window.innerHeight);
    document.body.appendChild(renderer.domElement);

    // 4. 모델 로드 (건물 & 캐릭터)
    const loader = new GLTFLoader();

    // 4-1. 건물(맵) 로드
    loader.load('assets/east_central_tower_gangdong_36F.glb', (gltf) => {
        scene.add(gltf.scene);
        checkLoading();
    }, undefined, (e) => console.error("맵 로드 에러:", e));

    // 4-2. 주인공 캐릭터 로드
    loader.load('assets/walk_roy.glb', (gltf) => {
        playerModel = gltf.scene;
        playerModel.position.copy(playerStartPos);
        // 플레이어가 건물 쪽(Z=0)을 바라보게 회전
        playerModel.lookAt(ectCenter); 
        scene.add(playerModel);

        // 애니메이션 세팅
        playerMixer = new THREE.AnimationMixer(playerModel);
        const anims = gltf.animations;
        if(anims && anims.length > 0) {
            // 모델 내부 애니메이션 이름이 정확하지 않을 수 있어, 순서대로 임의 매핑
            // (만약 이름이 'Walk', 'Run', 'Attack', 'Dance' 라면 이름으로 찾을 수도 있습니다)
            playerActions['Idle'] = playerMixer.clipAction(anims.find(a => a.name.toLowerCase().includes('idle')) || anims[0]);
            playerActions['Walk'] = playerMixer.clipAction(anims.find(a => a.name.toLowerCase().includes('walk')) || anims[1] || anims[0]);
            playerActions['Run'] = playerMixer.clipAction(anims.find(a => a.name.toLowerCase().includes('run')) || anims[2] || anims[0]);
            playerActions['Attack'] = playerMixer.clipAction(anims.find(a => a.name.toLowerCase().includes('attack')) || anims[3] || anims[0]);
            playerActions['Dance'] = playerMixer.clipAction(anims.find(a => a.name.toLowerCase().includes('dance')) || anims[4] || anims[0]);
            
            // 기본은 Idle(또는 첫번째) 재생
            playAnimation('Idle');
        }

        checkLoading();
    }, undefined, (e) => console.error("캐릭터 로드 에러:", e));

    window.addEventListener('resize', onWindowResize);
}

function checkLoading() {
    modelLoadedCount++;
    // 건물과 캐릭터 두 개가 모두 로드되면 인트로 시작
    if (modelLoadedCount >= 2) {
        document.getElementById('loadingUI').style.display = 'none';
        introState = 1; // 1단계: 비행 시작
        initJoysticks();
        initButtons();
    }
}

function playAnimation(name) {
    const action = playerActions[name];
    if (!action || currentAction === action) return;
    
    if (currentAction) {
        currentAction.fadeOut(0.2); // 자연스러운 전환
    }
    action.reset().fadeIn(0.2).play();
    currentAction = action;
}

// 5. 가상 조이스틱 (Nipple.js) 설정
function initJoysticks() {
    // 좌측: 이동
    const joyLeft = nipplejs.create({
        zone: document.getElementById('joystick-left'),
        mode: 'dynamic',
        color: 'white',
        size: 120
    });
    
    joyLeft.on('move', (evt, data) => {
        if(introState !== 4) return; // 게임 시작 전엔 조작 불가
        // data.angle.radian 은 오른쪽이 0, 위가 PI/2
        // Three.js 좌표계(Z축 앞뒤, X축 좌우)와 맞추기 위한 변환
        const force = Math.min(data.force, 1);
        moveSpeed = force * maxSpeed;
        
        // 조이스틱의 각도 (화면 기준)
        const angle = data.angle.radian;
        moveVector.set(Math.cos(angle), 0, -Math.sin(angle));

        // 걷기/뛰기 애니메이션 자동 전환 (조이스틱을 강하게 밀면 뛰기)
        if(force > 0.7) playAnimation('Run');
        else playAnimation('Walk');
    });

    joyLeft.on('end', () => {
        moveSpeed = 0;
        moveVector.set(0,0,0);
        if(introState === 4) playAnimation('Idle');
    });

    // 우측: 시점(카메라) 회전
    const joyRight = nipplejs.create({
        zone: document.getElementById('joystick-right'),
        mode: 'dynamic',
        color: 'gray',
        size: 120
    });

    joyRight.on('move', (evt, data) => {
        if(introState !== 4) return;
        // 조이스틱을 꺾은 양만큼 카메라 각도 변화
        const dx = Math.cos(data.angle.radian) * data.force;
        const dy = Math.sin(data.angle.radian) * data.force;
        
        cameraTheta -= dx * 0.05; // 좌우 회전
        cameraPhi -= dy * 0.05;   // 상하 회전
        
        // 상하 회전 한계치 설정 (땅을 뚫지 않게)
        cameraPhi = Math.max(0.1, Math.min(Math.PI / 2 - 0.1, cameraPhi));
    });
}

// 6. 우측 하단 액션 버튼 이벤트 연결
function initButtons() {
    document.getElementById('btn-walk').addEventListener('click', () => { if(introState===4) playAnimation('Walk'); });
    document.getElementById('btn-run').addEventListener('click', () => { if(introState===4) playAnimation('Run'); });
    document.getElementById('btn-attack').addEventListener('click', () => { if(introState===4) playAnimation('Attack'); });
    document.getElementById('btn-dance').addEventListener('click', () => { if(introState===4) playAnimation('Dance'); });
}

function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}

// 7. 메인 루프
function animate() {
    requestAnimationFrame(animate);
    const delta = clock.getDelta();
    const time = clock.getElapsedTime();

    // 애니메이션 믹서 업데이트
    if (playerMixer) playerMixer.update(delta);

    // ==========================================
    // [인트로 상태 머신]
    // ==========================================
    if (introState === 1) {
        // [1단계] 하늘에서 둥글게 나선형으로 내려옴 (약 6초 소요)
        introProgress += delta * 0.15;
        if (introProgress >= 1) {
            introProgress = 0;
            introState = 2; // 캐릭터 정면 비추기로 전환
        } else {
            // 반지름이 줄어들며 고도가 낮아지는 나선형 함수
            const radius = 150 - (100 * introProgress);
            const height = 150 - (148 * introProgress);
            const angle = introProgress * Math.PI * 2; // 한 바퀴 회전
            
            camera.position.x = Math.sin(angle) * radius;
            camera.position.z = Math.cos(angle) * radius;
            camera.position.y = height;
            
            // 시선은 건물을 향함
            camera.lookAt(ectCenter);
        }
    } 
    else if (introState === 2) {
        // [2단계] 캐릭터의 정면 얼굴 비추기 (줌인 효과)
        introProgress += delta * 0.5; // 약 2초 소요
        
        // 캐릭터의 약간 앞쪽(Z축 음수 방향), 약간 위(Y=2) 목표
        const faceTargetPos = playerStartPos.clone().add(new THREE.Vector3(0, 1.5, -4));
        const faceTargetLook = playerStartPos.clone().add(new THREE.Vector3(0, 1.5, 0));

        // 현재 카메라 위치에서 얼굴 앞 위치로 부드럽게 이동
        camera.position.lerp(faceTargetPos, 0.05);
        
        // 룩앳도 부드럽게 캐릭터 얼굴 쪽으로 변경
        const currentLook = new THREE.Vector3(0, 50, 0).lerp(faceTargetLook, introProgress);
        camera.lookAt(currentLook);

        if (introProgress >= 1) {
            introState = 3;
            setTimeout(() => {
                introState = 4; // 1초 대기 후 TPS 모드로 전환
                document.getElementById('gameUI').style.display = 'block'; // UI 표시
            }, 1000);
        }
    }
    // ==========================================
    // [게임 조작 상태 (TPS 3인칭 모드)]
    // ==========================================
    else if (introState === 4 && playerModel) {
        
        // 1) 캐릭터 이동 처리 (왼쪽 조이스틱)
        if (moveSpeed > 0) {
            // 카메라가 바라보는 방향(Theta)을 기준으로 이동 벡터 회전
            // 화면 위로 밀면 카메라가 보는 방향으로 전진
            const moveDir = moveVector.clone();
            moveDir.applyAxisAngle(new THREE.Vector3(0, 1, 0), cameraTheta + Math.PI/2);
            moveDir.normalize();

            // 위치 이동
            playerModel.position.addScaledVector(moveDir, moveSpeed * delta);

            // 캐릭터가 걷는 방향으로 부드럽게 몸 돌리기
            const targetRotation = Math.atan2(moveDir.x, moveDir.z);
            // 각도 보정 (최단 거리 회전)
            let diff = targetRotation - playerModel.rotation.y;
            while (diff < -Math.PI) diff += Math.PI * 2;
            while (diff > Math.PI) diff -= Math.PI * 2;
            playerModel.rotation.y += diff * 10 * delta;
        }

        // 2) 카메라 추적 (오른쪽 조이스틱에 의한 Theta, Phi 기반)
        // 구면 좌표계를 이용해 캐릭터 주변 궤도 계산
        const targetCamPos = new THREE.Vector3(
            playerModel.position.x + cameraRadius * Math.sin(cameraPhi) * Math.sin(cameraTheta),
            playerModel.position.y + 1.5 + cameraRadius * Math.cos(cameraPhi), // 눈높이 기준
            playerModel.position.z + cameraRadius * Math.sin(cameraPhi) * Math.cos(cameraTheta)
        );

        // 카메라 위치와 시선을 부드럽게 따라가도록 lerp 적용 (지연 추적 효과)
        camera.position.lerp(targetCamPos, 0.1);
        
        // 카메라는 항상 주인공의 약간 위쪽을 바라봄
        const lookTarget = playerModel.position.clone().add(new THREE.Vector3(0, 1.5, 0));
        camera.lookAt(lookTarget);
    }

    renderer.render(scene, camera);
}