import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

let camera, scene, renderer;
let clock = new THREE.Clock();

let playerModel, playerMixer;
let playerActions = {}; 
let currentAction = null;
let modelLoadedCount = 0;

let joyRawX = 0;
let joyRawY = 0;
let moveSpeed = 0; 
const maxSpeed = 7.0; 

let isJumping = false;
let velocityY = 0;

let cameraTheta = 0; 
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
        
        // Nipple.js의 각도(radian)를 직접 사용하여 좌/우 이동 벡터 생성
        // Nipple.js 각도 기준: 오른쪽(0), 위쪽(PI/2), 왼쪽(PI), 아래쪽(3*PI/2)
        const angle = data.angle.radian;
        // 조이스틱 벡터: x축(좌우), y축(앞뒤, Nipple은 위가 양수이므로 앞으로 갈 땐 y가 양수)
        joyRawX = Math.cos(angle);
        joyRawY = Math.sin(angle);
        
        const force = Math.min(data.force, 1);
        moveSpeed = force * maxSpeed;
        
        if (!isJumping) {
            if(force > 0.7) playAnimation('Run');
            else playAnimation('Walk');
        }
    });
    joyLeft.on('end', () => {
        joyRawX = 0; joyRawY = 0; moveSpeed = 0;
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

        if (moveSpeed > 0) {
            // [가장 중요한 부분] : 현재 뷰(카메라)가 어디를 보고 있는지 구함
            // Three.js 에서 getWorldDirection은 카메라가 바라보는 "앞(Z축 음수)" 방향을 알려줌
            const camForward = new THREE.Vector3();
            camera.getWorldDirection(camForward);
            camForward.y = 0; // 높낮이(하늘/땅) 방향은 무시하고 평면 이동만 처리
            camForward.normalize();
            
            // 카메라가 바라보는 방향을 기준으로 오른쪽(X축 양수) 벡터를 구함
            const camRight = new THREE.Vector3(-camForward.z, 0, camForward.x).normalize();

            // 조이스틱 입력을 조합함
            // 조이스틱 위로 밀면 joyRawY(Math.sin) 가 양수, 아래면 음수
            // 조이스틱 우로 밀면 joyRawX(Math.cos) 가 양수, 좌면 음수
            const moveDir = new THREE.Vector3();
            // 앞으로 가는 힘(joyRawY) * 카메라의 앞(camForward)
            moveDir.addScaledVector(camForward, joyRawY);
            // 오른쪽으로 가는 힘(joyRawX) * 카메라의 오른쪽(camRight)
            moveDir.addScaledVector(camRight, joyRawX);
            moveDir.normalize();

            // 계산된 최종 뷰 기준 방향으로 이동!
            playerModel.position.addScaledVector(moveDir, moveSpeed * delta);

            // 캐릭터의 몸(회전)도 이동하는 방향을 바라보도록 돌림
            const targetRotation = Math.atan2(moveDir.x, moveDir.z);
            let diff = targetRotation - playerModel.rotation.y;
            while (diff < -Math.PI) diff += Math.PI * 2;
            while (diff > Math.PI) diff -= Math.PI * 2;
            playerModel.rotation.y += diff * 10 * delta;
        }

        // [카메라 추적 로직] : 카메라는 항상 캐릭터를 중심으로 구면 좌표계(Theta, Phi)에 위치함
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