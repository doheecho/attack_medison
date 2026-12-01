import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

let camera, scene, renderer;
let clock = new THREE.Clock();

let playerModel, playerMixer;
let playerActions = {}; 
let currentAction = null;
let modelLoadedCount = 0;

// 조이스틱의 X, Y 입력값 (-1.0 ~ 1.0)
let joyX = 0; 
let joyY = 0; 
let moveSpeed = 0; 
const maxSpeed = 7.0; 

let isJumping = false;
let velocityY = 0;

let cameraTheta = Math.PI; 
let cameraPhi = Math.PI / 3; 
let cameraRadius = 8; 

let introState = 0; 
let introProgress = 0;

const ectCenter = new THREE.Vector3(0, 0, 0);
const playerStartPos = new THREE.Vector3(0, 0, 45); 
const flyStartPos = new THREE.Vector3(100, 150, 100);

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

    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.setSize(window.innerWidth, window.innerHeight);
    document.body.appendChild(renderer.domElement);

    const loader = new GLTFLoader();

    loader.load('assets/east_central_tower_gangdong_36F.glb', (gltf) => {
        scene.add(gltf.scene);
        checkLoading();
    }, undefined, (e) => console.error(e));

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
        document.getElementById('loadingUI').style.display = 'none';
        introState = 1; 
        initJoysticks();
        initButtons();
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
        
        // 조이스틱의 순수 X/Y 값 추출 (위로 밀면 Y=1, 우로 밀면 X=1)
        joyX = Math.cos(data.angle.radian);
        joyY = Math.sin(data.angle.radian);
        
        const force = Math.min(data.force, 1);
        moveSpeed = force * maxSpeed;
        
        if (!isJumping) {
            if(force > 0.7) playAnimation('Run');
            else playAnimation('Walk');
        }
    });
    joyLeft.on('end', () => {
        joyX = 0; joyY = 0; moveSpeed = 0;
        if(introState === 4 && !isJumping) playAnimation('Idle');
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
            velocityY = 6.0; 
            playAnimation('Jump');
        } 
    });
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

function animate() {
    requestAnimationFrame(animate);
    const delta = clock.getDelta();

    if (playerMixer) playerMixer.update(delta);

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
    else if (introState === 4 && playerModel) {
        
        // 1) 점프 로직
        if (isJumping || playerModel.position.y > 0) {
            velocityY -= 15.0 * delta; 
            playerModel.position.y += velocityY * delta;
            
            if (playerModel.position.y <= 0) {
                playerModel.position.y = 0;
                isJumping = false;
                velocityY = 0;
                if (moveSpeed > 0) playAnimation(moveSpeed > 3 ? 'Run' : 'Walk');
                else playAnimation('Idle');
            }
        }

        // 2) 완벽히 리셋된 카메라 기준 물리적 이동 로직 (외적 방식)
        if (moveSpeed > 0) {
            // 카메라의 "절대 앞" 벡터를 구함
            const camForward = new THREE.Vector3();
            camera.getWorldDirection(camForward);
            camForward.y = 0; // 하늘/땅 바라보는 각도 무시
            camForward.normalize();
            
            // 카메라의 "절대 오른쪽" 벡터를 구함 (전방벡터와 위쪽벡터의 외적)
            const upVector = new THREE.Vector3(0, 1, 0);
            const camRight = new THREE.Vector3().crossVectors(camForward, upVector).normalize();

            // 최종 이동 벡터 = (앞벡터 * 조이스틱 상하) + (우벡터 * 조이스틱 좌우)
            // (위로 밀면 joyY 양수 -> 카메라 앞으로 / 우로 밀면 joyX 양수 -> 카메라 오른쪽으로)
            const moveDir = new THREE.Vector3();
            moveDir.addScaledVector(camForward, joyY);
            moveDir.addScaledVector(camRight, -joyX); // 좌우 방향 부호 일치 보정
            moveDir.normalize();

            // 위치 이동
            playerModel.position.addScaledVector(moveDir, moveSpeed * delta);

            // 3) 캐릭터 몸통 회전 (Three.js 내장 쿼터니언 스무딩 기능 사용)
            // 회전할 목표 지점 = 현재 위치 + 가고자 하는 방향
            const targetPos = playerModel.position.clone().add(moveDir);
            
            // 현재 회전값 임시 저장
            const currentQuat = playerModel.quaternion.clone();
            
            // 목표 지점을 즉시 바라보게 한 뒤, 그 회전값을 추출
            playerModel.lookAt(targetPos);
            const targetQuat = playerModel.quaternion.clone();
            
            // 다시 원래 회전값으로 되돌림
            playerModel.quaternion.copy(currentQuat);
            
            // slerp 함수를 통해 자연스럽게 목표 회전값으로 몸통 돌리기
            playerModel.quaternion.slerp(targetQuat, 10 * delta);
        }

        // 4) 카메라 추적 (항상 캐릭터 뒤통수 근처 궤도 유지)
        const targetCamPos = new THREE.Vector3(
            playerModel.position.x + cameraRadius * Math.sin(cameraPhi) * Math.sin(cameraTheta),
            playerModel.position.y + 1.5 + cameraRadius * Math.cos(cameraPhi), 
            playerModel.position.z + cameraRadius * Math.sin(cameraPhi) * Math.cos(cameraTheta)
        );
        camera.position.lerp(targetCamPos, 0.1);
        camera.lookAt(playerModel.position.clone().add(new THREE.Vector3(0, 1.5, 0)));
    }
    
    renderer.render(scene, camera);
}