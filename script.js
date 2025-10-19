const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

// --- 基本設定 ---
const fieldColor = '#ffffff';
const paletteHeight = 120;
let canvasWidth, canvasHeight, fieldWidth, fieldHeight;

// --- 音声設定 ---
let audioCtx;
function setupAudio() {
    if (!audioCtx) {
        try {
            audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        } catch (e) {
            console.error('Web Audio API is not supported in this browser');
        }
    }
}

function playSound(type) {
    if (!audioCtx) return;
    const oscillator = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();

    let freq = 0;
    let duration = 0.1;

    switch (type) {
        case 'wall':
            freq = 150;
            break;
        case 'block':
            freq = 300;
            break;
        case 'launch':
            freq = 440;
            duration = 0.05;
            break;
    }

    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(freq, audioCtx.currentTime);
    gainNode.gain.setValueAtTime(0.5, audioCtx.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);

    oscillator.connect(gainNode);
    gainNode.connect(audioCtx.destination);

    oscillator.start(audioCtx.currentTime);
    oscillator.stop(audioCtx.currentTime + duration);
}

// --- オブジェクトの管理 ---
let balls = [];
let blocks = [];
let paletteBlocks = [];

// --- マウス/タッチ操作の管理 ---
let isDragging = false;
let draggedItem = null;
let dragStartPos = { x: 0, y: 0 };
let dragStartTime = 0;
let lastDragPos = { x: 0, y: 0 };
let draggedItemOriginalIndex = -1; // 移動するブロックの元のインデックス

// --- 初期化処理 ---
function init() {
    // キャンバスのサイズ設定
    canvasWidth = window.innerWidth * 0.9;
    canvasHeight = window.innerHeight * 0.8;
    fieldWidth = canvasWidth;
    fieldHeight = canvasHeight - paletteHeight;
    canvas.width = canvasWidth;
    canvas.height = canvasHeight;

    // パレットのブロックを生成
    paletteBlocks = [
        { type: 'ball', x: 60, y: fieldHeight + 60, radius: 20, color: 'grey' },
        { type: 'square', x: 130, y: fieldHeight + 60, width: 40, height: 40, color: '#ff5733' },
        { type: 'triangle', x: 200, y: fieldHeight + 60, width: 45, height: 45, color: '#33c4ff' },
        { type: 'rectangle', x: 280, y: fieldHeight + 60, width: 80, height: 40, color: '#33ff57' },
        { type: 'trapezoid', x: 380, y: fieldHeight + 60, width: 80, height: 40, topWidth: 40, color: '#f9a825' },
        { type: 'square', x: 490, y: fieldHeight + 60, width: 80, height: 80, color: '#9b59b6' },
        { type: 'rectangle', x: 620, y: fieldHeight + 60, width: 120, height: 50, color: '#e74c3c' },
    ];

    // イベントリスナーの設定
    canvas.addEventListener('mousedown', onDown);
    canvas.addEventListener('mousemove', onMove);
    canvas.addEventListener('mouseup', onUp);
    canvas.addEventListener('mouseout', onUp); // キャンバス外でもドラッグ終了

    canvas.addEventListener('touchstart', onDown);
    canvas.addEventListener('touchmove', onMove);
    canvas.addEventListener('touchend', onUp);

    // ゲームループ開始
    gameLoop();
}

// --- ゲームループ ---
function gameLoop() {
    updateBalls();
    draw();
    requestAnimationFrame(gameLoop);
}

// --- 更新処理 ---
function updateBalls() {
    balls.forEach(ball => {
        ball.x += ball.vx;
        ball.y += ball.vy;

        // 壁との衝突判定
        if (ball.x - ball.radius < 0 || ball.x + ball.radius > fieldWidth) {
            ball.vx *= -1;
            ball.x = Math.max(ball.radius, Math.min(fieldWidth - ball.radius, ball.x));
            playSound('wall');
        }
        if (ball.y - ball.radius < 0 || ball.y + ball.radius > fieldHeight) {
            ball.vy *= -1;
            ball.y = Math.max(ball.radius, Math.min(fieldHeight - ball.radius, ball.y));
            playSound('wall');
        }

        // ブロックとの衝突判定
        blocks.forEach(block => {
            // 無視対象のブロックかチェック
            if (ball.ignoreBlock === block) {
                if (!isColliding(ball, block)) {
                    // ブロックから離れたら、無視対象から外す
                    ball.ignoreBlock = null;
                }
                return; // 衝突処理をスキップ
            }

            if (isColliding(ball, block)) {
                const dx = ball.x - block.x;
                const dy = ball.y - block.y;
                if (Math.abs(dx) > Math.abs(dy)) {
                    ball.vx *= -1;
                } else {
                    ball.vy *= -1;
                }
                ball.color = block.color;
                ball.ignoreBlock = block; // このブロックを一時的に無視する対象として設定
                playSound('block');
            }
        });
    });
}

// --- 描画処理 ---
function draw() {
    ctx.fillStyle = fieldColor;
    ctx.fillRect(0, 0, canvasWidth, canvasHeight);

    ctx.fillStyle = '#e0e0e0';
    ctx.fillRect(0, fieldHeight, canvasWidth, paletteHeight);
    ctx.strokeStyle = '#cccccc';
    ctx.beginPath();
    ctx.moveTo(0, fieldHeight);
    ctx.lineTo(canvasWidth, fieldHeight);
    ctx.stroke();

    blocks.forEach(b => drawBlock(b));
    balls.forEach(b => drawBall(b));
    paletteBlocks.forEach(b => drawBlock(b));

    if (isDragging && draggedItem) {
        drawBlock(draggedItem, 0.7);
    }
}

function drawBlock(b, alpha = 1) {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = b.color;
    ctx.strokeStyle = 'black';
    ctx.lineWidth = 2;
    switch (b.type) {
        case 'ball':
            drawBall(b);
            break;
        case 'square':
        case 'rectangle':
            ctx.fillRect(b.x - b.width / 2, b.y - b.height / 2, b.width, b.height);
            ctx.strokeRect(b.x - b.width / 2, b.y - b.height / 2, b.width, b.height);
            break;
        case 'triangle':
            ctx.beginPath();
            ctx.moveTo(b.x, b.y - b.height / 2);
            ctx.lineTo(b.x - b.width / 2, b.y + b.height / 2);
            ctx.lineTo(b.x + b.width / 2, b.y + b.height / 2);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            break;
        case 'trapezoid':
            const topW = b.topWidth / 2;
            const bottomW = b.width / 2;
            const h = b.height / 2;
            ctx.beginPath();
            ctx.moveTo(b.x - topW, b.y - h);
            ctx.lineTo(b.x + topW, b.y - h);
            ctx.lineTo(b.x + bottomW, b.y + h);
            ctx.lineTo(b.x - bottomW, b.y + h);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            break;
    }
    ctx.globalAlpha = 1;
}

function drawBall(b) {
    ctx.fillStyle = b.color;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'black';
    ctx.lineWidth = 1;
    ctx.stroke();
}

// --- イベントハンドラ ---
function getPos(e) {
    const rect = canvas.getBoundingClientRect();
    const touch = e.touches ? e.touches[0] : e;
    return { x: touch.clientX - rect.left, y: touch.clientY - rect.top };
}

function onDown(e) {
    e.preventDefault();
    setupAudio();
    const pos = getPos(e);

    // フィールド内のブロックをチェック
    for (let i = blocks.length - 1; i >= 0; i--) {
        if (isInside(pos, blocks[i])) {
            isDragging = true;
            draggedItem = blocks[i]; // 参照を保持
            draggedItemOriginalIndex = i;
            return;
        }
    }

    // パレットのアイテムをチェック
    for (const item of [...paletteBlocks].reverse()) {
        if (isInside(pos, item)) {
            isDragging = true;
            dragStartPos = pos;
            lastDragPos = pos;
            dragStartTime = Date.now();
            draggedItem = { ...item, x: pos.x, y: pos.y, isFromPalette: true }; // コピーをドラッグ
            return;
        }
    }
}

function onMove(e) {
    if (!isDragging) return;
    e.preventDefault();
    const pos = getPos(e);
    draggedItem.x = pos.x;
    draggedItem.y = pos.y;
    lastDragPos = pos;
}

function onUp(e) {
    if (!isDragging) return;
    
    // アイテムがパレットから来たものか
    if (draggedItem.isFromPalette) {
        // フィールド内にドロップ
        if (draggedItem.y < fieldHeight - (draggedItem.height || draggedItem.radius || 0) / 2) {
            if (draggedItem.type === 'ball') {
                const dragDuration = (Date.now() - dragStartTime) / 1000;
                const dx = lastDragPos.x - dragStartPos.x;
                const dy = lastDragPos.y - dragStartPos.y;
                
                let vx = (dragDuration > 0.05) ? dx / (dragDuration * 40) : 0; // 係数を20から40に変更して速度を半分に
                let vy = (dragDuration > 0.05) ? dy / (dragDuration * 40) : -5; // 係数を20から40に変更して速度を半分に

                const maxSpeed = 15;
                vx = Math.max(-maxSpeed, Math.min(maxSpeed, vx));
                vy = Math.max(-maxSpeed, Math.min(maxSpeed, vy));

                balls.push({ ...draggedItem, color: `hsl(${Math.random() * 360}, 80%, 60%)`, vx, vy, ignoreBlock: null });
                playSound('launch');
            } else {
                blocks.push({ ...draggedItem });
            }
        }
    } else { // フィールド内のブロックを移動した場合
        // パレットエリアにドロップしたら削除
        if (draggedItem.y > fieldHeight) {
            if (draggedItemOriginalIndex > -1) {
                blocks.splice(draggedItemOriginalIndex, 1);
            }
        }
    }

    isDragging = false;
    draggedItem = null;
    draggedItemOriginalIndex = -1;
}

// --- ユーティリティ関数 ---
function isInside(pos, item) {
    switch (item.type) {
        case 'ball':
            const dist = Math.sqrt((pos.x - item.x) ** 2 + (pos.y - item.y) ** 2);
            return dist < item.radius;
        case 'square':
        case 'rectangle':
        case 'trapezoid': // AABB for picking
        case 'triangle': // AABB for picking
            return pos.x > item.x - item.width / 2 && pos.x < item.x + item.width / 2 &&
                   pos.y > item.y - item.height / 2 && pos.y < item.y + item.height / 2;
    }
    return false;
}

function isColliding(ball, block) {
    // AABB (Axis-Aligned Bounding Box) for simplicity for all shapes
    const halfWidth = block.width / 2;
    const halfHeight = block.height / 2;
    const closestX = Math.max(block.x - halfWidth, Math.min(ball.x, block.x + halfWidth));
    const closestY = Math.max(block.y - halfHeight, Math.min(ball.y, block.y + halfHeight));
    const distanceX = ball.x - closestX;
    const distanceY = ball.y - closestY;
    const distanceSquared = (distanceX * distanceX) + (distanceY * distanceY);
    return distanceSquared < (ball.radius * ball.radius);
}

// --- 実行開始 ---
init();
