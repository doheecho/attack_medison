import * as THREE from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

let camera, scene, renderer, controls;
let moveForward = false, moveBackward = false, moveLeft = false, moveRight = false;
let prevTime = performance.now();
const velocity = new THREE.Vector3();
const direction = new THREE.Vector3();

// 인트로 연출 관련 변수
let isIntroPlaying = false;
let introFinished = false;
let introProgress = 0;

// 시작 위치 (하늘 높이)
const startPos = new THREE.Vector3(0, 150, 100); 
// 목표 위치 (이스트센트럴타워 계단 앞 - 좌표는 맵에 따라 미세 조정 필요)
const endPos = new THREE.Vector3(0, 1.6, 30); 

// 시선 목표 (초기: 건물 옥상 중심 / 최종: 지상 정면)
const lookAtStart = new THREE.Vector3(0, 50, 0); 
const lookAtEnd = new THREE.Vector3(0, 1.6, 0);

init();
animate();

function init() {
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x87ceeb); // 하늘색 배경
    scene.fog = new THREE.Fog(0x87ceeb, 0, 750);

    camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
    // 초기에는 하늘 위치에 배치
    camera.position.copy(startPos);
    camera.lookAt(lookAtStart);

    const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
    scene.add(ambientLight);
    const dirLight = new THREE.DirectionalLight(0xffffff, 1.5);
    dirLight.position.set(50, 200, 100);
    scene.add(dirLight);

    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.setSize(window.innerWidth, window.innerHeight);
    document.body.appendChild(renderer.domElement);

    controls = new PointerLockControls(camera, document.body);
    const blocker = document.getElementById('blocker');
    const instructions = document.getElementById('instructions');
    const loadingUI = document.getElementById('loadingUI');

    // 인트로가 완전히 끝나야만 클릭 시 게임 시작 가능
    instructions.addEventListener('click', function () { 
        if(introFinished) controls.lock(); 
    });
    controls.addEventListener('lock', function () { blocker.style.display = 'none'; });
    controls.addEventListener('unlock', function () { 
        if(introFinished) blocker.style.display = 'flex'; 
    });
    scene.add(controls.getObject());

    const onKeyDown = function (event) {
        if(!introFinished) return; // 인트로 중에는 조작 금지
        switch (event.code) {
            case 'ArrowUp': case 'KeyW': moveForward = true; break;
            case 'ArrowLeft': case 'KeyA': moveLeft = true; break;
            case 'ArrowDown': case 'KeyS': moveBackward = true; break;
            case 'ArrowRight': case 'KeyD': moveRight = true; break;
        }
    };
    const onKeyUp = function (event) {
        if(!introFinished) return;
        switch (event.code) {
            case 'ArrowUp': case 'KeyW': moveForward = false; break;
            case 'ArrowLeft': case 'KeyA': moveLeft = false; break;
            case 'ArrowDown': case 'KeyS': moveBackward = false; break;
            case 'ArrowRight': case 'KeyD': moveRight = false; break;
        }
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('keyup', onKeyUp);

    // GLTF 모델 로드
    const loader = new GLTFLoader();
    loader.load('assets/east_central_tower_gangdong_36F.glb', function (gltf) {
        const model = gltf.scene;
        scene.add(model);
        console.log("모델 로드 성공!");
        
        // 모델 로딩이 완료되면 로딩 UI를 숨기고 인트로 애니메이션 시작
        loadingUI.style.display = 'none';
        isIntroPlaying = true;
        
    }, undefined, function (error) {
        console.error("모델 로드 에러:", error);
    });

    window.addEventListener('resize', onWindowResize);
}

function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}

function animate() {
    requestAnimationFrame(animate);
    const time = performance.now();
    const delta = (time - prevTime) / 1000;
    prevTime = time;

    // 1. 인트로 애니메이션 재생 중
    if (isIntroPlaying) {
        introProgress += delta * 0.2; // 약 5초에 걸쳐 내려옴 (숫자가 작을수록 느림)
        
        if (introProgress >= 1) {
            // 인트로 종료
            introProgress = 1;
            isIntroPlaying = false;
            introFinished = true;
            
            // 인트로가 끝나면 클릭 유도 화면 띄우기
            document.getElementById('blocker').style.display = 'flex';
        } else {
            // Easing 함수를 사용해 부드럽게 위치(Position) 이동
            camera.position.lerpVectors(startPos, endPos, introProgress);
            
            // 시선(LookAt)도 옥상 중심에서 지상 정면으로 서서히 변경
            const currentLookAt = new THREE.Vector3().lerpVectors(lookAtStart, lookAtEnd, introProgress);
            camera.lookAt(currentLookAt);
        }
    } 
    // 2. 인트로 종료 후 플레이어 조작 상태
    else if (controls.isLocked === true) {
        velocity.x -= velocity.x * 10.0 * delta;
        velocity.z -= velocity.z * 10.0 * delta;
        
        direction.z = Number(moveForward) - Number(moveBackward);
        direction.x = Number(moveRight) - Number(moveLeft);
        direction.normalize(); 

        const speed = 40.0; 
        if (moveForward || moveBackward) velocity.z -= direction.z * speed * delta;
        if (moveLeft || moveRight) velocity.x -= direction.x * speed * delta;

        controls.moveRight(-velocity.x * delta);
        controls.moveForward(-velocity.z * delta);
    }
    
    renderer.render(scene, camera);
}