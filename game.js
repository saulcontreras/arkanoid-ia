import * as THREE from 'three';

class ArkanoidGame {
    constructor() {
        // Configuración del juego
        this.width = 800;
        this.height = 600;
        this.lives = 3;
        this.score = 0;
        this.level = 1;
        this.gameRunning = false;
        this.gameWon = false;

        // Velocidad de la pelota
        this.ballSpeed = 5;

        // Sonidos
        this.soundPaddle = new Audio('pelotita.mp3');
        this.soundBrick = new Audio('ladrillo.mp3');
        this.soundPaddle.volume = 0.5;
        this.soundBrick.volume = 0.5;
        
        // Música de fondo
        this.backgroundMusic = new Audio('background.mp3');
        this.backgroundMusic.volume = 0.28; // Volumen reducido 30% (de 0.4 a 0.28)
        this.backgroundMusic.loop = true; // Loop infinito

        // Inicializar Three.js
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0x000000);

        // Cámara ortográfica para vista 2D
        this.camera = new THREE.OrthographicCamera(
            -this.width / 2,
            this.width / 2,
            this.height / 2,
            -this.height / 2,
            0.1,
            1000
        );
        this.camera.position.z = 100;

        // Renderer
        this.renderer = new THREE.WebGLRenderer({ antialias: true });
        this.renderer.setSize(this.width, this.height);
        this.renderer.shadowMap.enabled = true;
        document.getElementById('gameContainer').appendChild(this.renderer.domElement);

        // Agregar iluminación para el material metálico
        const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
        this.scene.add(ambientLight);
        const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
        directionalLight.position.set(0, 0, 100);
        this.scene.add(directionalLight);

        // Elementos del juego
        this.paddle = null;
        this.ball = null;
        this.blocks = [];
        this.walls = [];

        // Controles
        this.keys = {};
        this.paddleSpeed = 6; // Reducido 25% (de 8 a 6)

        // Sistema de power-ups
        this.powerUps = []; // Power-ups cayendo
        this.activePowerUps = {}; // Power-ups activos con temporizadores
        this.projectiles = []; // Proyectiles disparados
        this.balls = []; // Array de pelotas (para multi-ball)
        this.originalPaddleWidth = 120;
        this.paddleWidth = 120;
        this.stickyPaddle = false;
        this.ballStuckToPaddle = false;
        this.stuckBall = null;
        this.stuckBallOffsetX = 0; // Offset X de la pelota relativo al centro del paddle

        // Inicializar
        this.init();
        this.setupEventListeners();
        this.animate();
        this.startBackgroundMusic();
    }
    
    startBackgroundMusic() {
        // Intentar reproducir la música de fondo
        this.backgroundMusic.play().catch(e => {
            console.log('Error iniciando música de fondo (puede requerir interacción del usuario):', e);
            // Si falla (por ejemplo, por políticas del navegador), intentar cuando el usuario interactúe
            const startMusicOnInteraction = () => {
                this.backgroundMusic.play().catch(err => console.log('Error reproduciendo música:', err));
            };
            // Intentar con cualquier interacción del usuario
            document.addEventListener('keydown', startMusicOnInteraction, { once: true });
            document.addEventListener('click', startMusicOnInteraction, { once: true });
        });
    }

    init() {
        // Crear paddle
        this.createPaddle();

        // Crear pelota
        this.createBall();
        this.balls.push(this.ball); // Agregar pelota principal al array

        // Crear bordes
        this.createWalls();

        // Crear bloques del nivel
        this.createLevel(this.level);

        // Actualizar UI
        this.updateUI();
    }

    createPaddle() {
        const paddleHeight = 20;
        const paddleDepth = 10;

        const geometry = new THREE.BoxGeometry(this.paddleWidth, paddleHeight, paddleDepth);
        // Material metálico con MeshStandardMaterial para mejor efecto
        const material = new THREE.MeshStandardMaterial({ 
            color: 0x888888,
            metalness: 0.9,
            roughness: 0.1,
            emissive: 0x222222
        });
        this.paddle = new THREE.Mesh(geometry, material);
        this.paddle.position.y = -this.height / 2 + 50;
        this.paddle.position.z = 0;
        this.scene.add(this.paddle);
    }

    resizePaddle(newWidth) {
        // Guardar la posición X actual del paddle antes de recrearlo
        const currentX = this.paddle.position.x;
        this.paddleWidth = newWidth;
        const paddleHeight = 20;
        const paddleDepth = 10;
        
        // Remover paddle anterior
        this.scene.remove(this.paddle);
        
        // Crear nuevo paddle con nuevo tamaño y material metálico
        const geometry = new THREE.BoxGeometry(this.paddleWidth, paddleHeight, paddleDepth);
        const material = new THREE.MeshStandardMaterial({ 
            color: 0x888888,
            metalness: 0.9,
            roughness: 0.1,
            emissive: 0x222222
        });
        this.paddle = new THREE.Mesh(geometry, material);
        // Restaurar posición X y Y
        this.paddle.position.x = currentX;
        this.paddle.position.y = -this.height / 2 + 50;
        this.paddle.position.z = 0;
        this.scene.add(this.paddle);
        
        // Asegurar que la posición X esté dentro de los límites con el nuevo ancho
        const paddleHalfWidth = this.paddleWidth / 2;
        const leftBound = -this.width / 2 + paddleHalfWidth;
        const rightBound = this.width / 2 - paddleHalfWidth;
        this.paddle.position.x = Math.max(leftBound, Math.min(rightBound, this.paddle.position.x));
    }

    createBall() {
        const radius = 10;
        const geometry = new THREE.SphereGeometry(radius, 16, 16);
        const material = new THREE.MeshBasicMaterial({ color: 0xffffff });
        this.ball = new THREE.Mesh(geometry, material);
        this.resetBall();
        this.scene.add(this.ball);
    }

    createNewBall(x, y) {
        const radius = 10;
        const geometry = new THREE.SphereGeometry(radius, 16, 16);
        const material = new THREE.MeshBasicMaterial({ color: 0xffffff });
        const newBall = new THREE.Mesh(geometry, material);
        newBall.position.x = x;
        newBall.position.y = y;
        newBall.position.z = 0;
        
        const velocity = new THREE.Vector2(
            (Math.random() > 0.5 ? 1 : -1) * this.ballSpeed,
            this.ballSpeed
        );
        newBall.userData = {
            velocity: velocity,
            stuck: false
        };
        
        this.scene.add(newBall);
        this.balls.push(newBall);
        return newBall;
    }

    resetBall() {
        // Asegurarse de que la pelota esté en la escena
        if (!this.scene.children.includes(this.ball)) {
            this.scene.add(this.ball);
        }
        
        // La pelota inicia sobre el paddle, siguiéndolo
        this.ball.position.x = this.paddle.position.x;
        this.ball.position.y = -this.height / 2 + 100;
        this.ball.position.z = 0;
        this.ball.userData = {
            velocity: new THREE.Vector2(0, 0), // Sin velocidad inicial, espera a que se lance
            stuck: false,
            followingPaddle: true // Nueva propiedad para indicar que sigue al paddle
        };
        this.gameRunning = false;
        this.ballStuckToPaddle = false;
        this.stuckBall = null;
        this.stuckBallOffsetX = 0;
        
        // Asegurarse de que la pelota sea visible
        this.ball.visible = true;
    }

    createWalls() {
        const wallThickness = 20;
        const wallDepth = 10;

        // Pared superior
        const topWall = new THREE.Mesh(
            new THREE.BoxGeometry(this.width, wallThickness, wallDepth),
            new THREE.MeshBasicMaterial({ color: 0x444444, visible: false })
        );
        topWall.position.y = this.height / 2 - wallThickness / 2;
        this.scene.add(topWall);
        this.walls.push(topWall);

        // Pared izquierda
        const leftWall = new THREE.Mesh(
            new THREE.BoxGeometry(wallThickness, this.height, wallDepth),
            new THREE.MeshBasicMaterial({ color: 0x444444, visible: false })
        );
        leftWall.position.x = -this.width / 2 + wallThickness / 2;
        this.scene.add(leftWall);
        this.walls.push(leftWall);

        // Pared derecha
        const rightWall = new THREE.Mesh(
            new THREE.BoxGeometry(wallThickness, this.height, wallDepth),
            new THREE.MeshBasicMaterial({ color: 0x444444, visible: false })
        );
        rightWall.position.x = this.width / 2 - wallThickness / 2;
        this.scene.add(rightWall);
        this.walls.push(rightWall);
    }

    createLevel(level) {
        // Eliminar bloques anteriores
        this.blocks.forEach(block => {
            this.scene.remove(block);
        });
        this.blocks = [];

        const blockWidth = 70;
        const blockHeight = 30;
        const blockDepth = 10;
        const blockSpacing = 5;
        const startX = -this.width / 2 + 50;
        const startY = this.height / 2 - 100;

        let levelLayout = [];

        // Diseños de niveles
        switch (level) {
            case 1:
                // Nivel 1: Patrón simple
                levelLayout = [
                    [1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
                    [1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
                    [1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
                ];
                break;
            case 2:
                // Nivel 2: Patrón con huecos
                levelLayout = [
                    [1, 1, 1, 0, 0, 0, 0, 1, 1, 1],
                    [1, 1, 0, 1, 1, 1, 1, 0, 1, 1],
                    [1, 0, 1, 1, 1, 1, 1, 1, 0, 1],
                    [0, 1, 1, 1, 1, 1, 1, 1, 1, 0],
                    [1, 0, 1, 1, 1, 1, 1, 1, 0, 1],
                    [1, 1, 0, 1, 1, 1, 1, 0, 1, 1],
                ];
                break;
            case 3:
                // Nivel 3: Patrón complejo
                levelLayout = [
                    [1, 0, 1, 0, 1, 1, 0, 1, 0, 1],
                    [0, 1, 1, 1, 0, 0, 1, 1, 1, 0],
                    [1, 1, 0, 1, 1, 1, 1, 0, 1, 1],
                    [1, 0, 1, 1, 1, 1, 1, 1, 0, 1],
                    [0, 1, 1, 0, 1, 1, 0, 1, 1, 0],
                    [1, 1, 0, 1, 0, 0, 1, 0, 1, 1],
                    [1, 0, 1, 1, 1, 1, 1, 1, 0, 1],
                ];
                break;
        }

        // Colores para los bloques
        const colors = [
            0xff0000, // Rojo
            0xff8800, // Naranja
            0xffff00, // Amarillo
            0x00ff00, // Verde
            0x0088ff, // Azul
            0x8800ff, // Morado
        ];

        // Crear bloques según el layout
        for (let row = 0; row < levelLayout.length; row++) {
            for (let col = 0; col < levelLayout[row].length; col++) {
                if (levelLayout[row][col] === 1) {
                    const geometry = new THREE.BoxGeometry(
                        blockWidth,
                        blockHeight,
                        blockDepth
                    );
                    const colorIndex = row % colors.length;
                    const material = new THREE.MeshBasicMaterial({
                        color: colors[colorIndex]
                    });
                    const block = new THREE.Mesh(geometry, material);

                    block.position.x = startX + col * (blockWidth + blockSpacing);
                    block.position.y = startY - row * (blockHeight + blockSpacing);
                    block.position.z = 0;

                    // Guardar dimensiones para colisiones
                    block.userData = {
                        width: blockWidth,
                        height: blockHeight,
                        destroyed: false,
                        hasPowerUp: Math.random() < 0.3 // 30% de probabilidad de tener power-up
                    };

                    this.scene.add(block);
                    this.blocks.push(block);
                }
            }
        }
    }

    setupEventListeners() {
        // Teclado
        document.addEventListener('keydown', (e) => {
            this.keys[e.key.toLowerCase()] = true;
            if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
                this.keys['arrowleft'] = true;
            }
            if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
                this.keys['arrowright'] = true;
            }
            if (e.key === ' ') {
                if (this.ballStuckToPaddle && this.stuckBall) {
                    // Lanzar pelota pegada
                    this.launchStuckBall();
                } else if (!this.gameRunning && this.lives > 0) {
                    // Lanzar pelota que está siguiendo al paddle
                    this.balls.forEach(ball => {
                        if (ball.userData.followingPaddle) {
                            ball.userData.followingPaddle = false;
                            const ballSpeed = this.activePowerUps['FAST_BALL'] ? this.ballSpeed * 1.5 : this.ballSpeed;
                            ball.userData.velocity.x = (Math.random() > 0.5 ? 1 : -1) * ballSpeed * 0.3;
                            ball.userData.velocity.y = ballSpeed;
                        }
                    });
                    this.gameRunning = true;
                }
            }
            // Disparar proyectiles con tecla Ctrl
            if ((e.key === 'Control' || e.ctrlKey) && this.activePowerUps['SHOOTING']) {
                // Solo disparar si Ctrl no estaba presionado antes (evitar disparos múltiples)
                if (!this.keys['ctrl']) {
                    this.keys['ctrl'] = true;
                    this.shootProjectile();
                }
            }
        });

        document.addEventListener('keyup', (e) => {
            this.keys[e.key.toLowerCase()] = false;
            if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
                this.keys['arrowleft'] = false;
            }
            if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
                this.keys['arrowright'] = false;
            }
            // Liberar Ctrl cuando se suelta
            if (e.key === 'Control') {
                this.keys['ctrl'] = false;
            }
        });

        // Botón de reinicio
        document.getElementById('restartButton').addEventListener('click', () => {
            this.restartGame();
        });
    }

    launchStuckBall() {
        if (!this.ballStuckToPaddle || !this.stuckBall) return;

        const ball = this.stuckBall;
        const ballSpeed = this.activePowerUps['FAST_BALL'] ? this.ballSpeed * 1.5 : this.ballSpeed;
        const paddleHalfWidth = this.paddleWidth / 2;
        
        // Calcular ángulo basado en la posición de la pelota en el paddle
        // hitPos está normalizado de -1 (izquierda) a 1 (derecha)
        const hitPos = this.stuckBallOffsetX / paddleHalfWidth;
        const angle = hitPos * Math.PI / 3; // Máximo 60 grados
        
        // Restaurar estado de la pelota con el ángulo correcto
        ball.userData.stuck = false;
        ball.userData.velocity.x = Math.sin(angle) * ballSpeed;
        ball.userData.velocity.y = Math.abs(Math.cos(angle) * ballSpeed);
        
        // Ajustar posición para que no colisione inmediatamente con el paddle
        ball.position.y = this.paddle.position.y + 25;
        
        // Limpiar referencias
        this.ballStuckToPaddle = false;
        this.stuckBall = null;
        this.stuckBallOffsetX = 0;
        this.gameRunning = true;
    }

    updatePaddle() {
        const paddleHalfWidth = this.paddleWidth / 2;
        const leftBound = -this.width / 2 + paddleHalfWidth;
        const rightBound = this.width / 2 - paddleHalfWidth;

        if (this.keys['arrowleft'] || this.keys['a']) {
            this.paddle.position.x -= this.paddleSpeed;
        }
        if (this.keys['arrowright'] || this.keys['d']) {
            this.paddle.position.x += this.paddleSpeed;
        }

        // Limitar movimiento del paddle
        this.paddle.position.x = Math.max(leftBound, Math.min(rightBound, this.paddle.position.x));

        // Si la pelota está pegada, moverla con el paddle manteniendo su posición relativa
        if (this.ballStuckToPaddle && this.stuckBall) {
            this.stuckBall.position.x = this.paddle.position.x + this.stuckBallOffsetX;
            this.stuckBall.position.y = this.paddle.position.y + 25;
        }
        
        // Si la pelota está siguiendo al paddle (antes de iniciar), moverla con el paddle
        this.balls.forEach(ball => {
            if (ball.userData.followingPaddle && !this.gameRunning) {
                ball.position.x = this.paddle.position.x;
                ball.position.y = -this.height / 2 + 100;
            }
        });

        // Actualizar temporizadores de power-ups
        this.updatePowerUpTimers();
    }

    updateBall() {
        if (!this.gameRunning && !this.ballStuckToPaddle) {
            // Aunque no esté corriendo, actualizar pelotas que siguen al paddle
            return;
        }

        // Actualizar todas las pelotas
        this.balls.forEach(ball => {
            if (ball.userData.stuck) return; // Saltar pelotas pegadas
            
            const ballVelocity = ball.userData.velocity;
            const ballSpeed = this.activePowerUps['FAST_BALL'] ? this.ballSpeed * 1.5 : this.ballSpeed;
            
            // Normalizar velocidad y aplicar velocidad actual
            const speed = Math.sqrt(ballVelocity.x ** 2 + ballVelocity.y ** 2);
            if (speed > 0) {
                ballVelocity.x = (ballVelocity.x / speed) * ballSpeed;
                ballVelocity.y = (ballVelocity.y / speed) * ballSpeed;
            }

            // Mover pelota
            ball.position.x += ballVelocity.x;
            ball.position.y += ballVelocity.y;

            this.checkBallCollisions(ball, ballVelocity);
        });

        // Actualizar power-ups cayendo
        this.updateFallingPowerUps();

        // Actualizar proyectiles
        this.updateProjectiles();
    }

    checkBallCollisions(ball, ballVelocity) {
        const ballRadius = 10;
        const paddleHalfWidth = this.paddleWidth / 2;
        const paddleHalfHeight = 10;

        // Colisión con paddle
        if (
            ball.position.y - ballRadius < this.paddle.position.y + paddleHalfHeight &&
            ball.position.y - ballRadius > this.paddle.position.y - paddleHalfHeight &&
            ball.position.x + ballRadius > this.paddle.position.x - paddleHalfWidth &&
            ball.position.x - ballRadius < this.paddle.position.x + paddleHalfWidth &&
            ballVelocity.y < 0
        ) {
            // Si el paddle es pegajoso, pegar la pelota
            if (this.activePowerUps['STICKY_PADDLE'] && !this.ballStuckToPaddle) {
                this.ballStuckToPaddle = true;
                this.stuckBall = ball;
                // Guardar el offset X relativo al centro del paddle
                this.stuckBallOffsetX = ball.position.x - this.paddle.position.x;
                // Limitar el offset al ancho del paddle
                const paddleHalfWidth = this.paddleWidth / 2;
                this.stuckBallOffsetX = Math.max(-paddleHalfWidth + ballRadius, 
                                                 Math.min(paddleHalfWidth - ballRadius, 
                                                         this.stuckBallOffsetX));
                ball.userData.stuck = true;
                ball.userData.stuckVelocity = new THREE.Vector2(ballVelocity.x, ballVelocity.y); // Guardar velocidad de llegada
                ballVelocity.x = 0;
                ballVelocity.y = 0;
                this.gameRunning = false;
                return;
            }

            // Calcular punto de impacto en el paddle (normalizado -1 a 1)
            const hitPos = (ball.position.x - this.paddle.position.x) / paddleHalfWidth;
            const angle = hitPos * Math.PI / 3; // Máximo 60 grados
            const ballSpeed = this.activePowerUps['FAST_BALL'] ? this.ballSpeed * 1.5 : this.ballSpeed;

            ballVelocity.x = Math.sin(angle) * ballSpeed;
            ballVelocity.y = Math.abs(Math.cos(angle) * ballSpeed);
            ball.position.y = this.paddle.position.y + paddleHalfHeight + ballRadius;

            // Reproducir sonido
            this.soundPaddle.currentTime = 0;
            this.soundPaddle.play().catch(e => console.log('Error reproduciendo sonido:', e));
        }

        // Colisión con paredes laterales
        if (
            ball.position.x - ballRadius < -this.width / 2 + 20 ||
            ball.position.x + ballRadius > this.width / 2 - 20
        ) {
            ballVelocity.x = -ballVelocity.x;
            ball.position.x = Math.max(
                -this.width / 2 + 20 + ballRadius,
                Math.min(this.width / 2 - 20 - ballRadius, ball.position.x)
            );

            // Reproducir sonido
            this.soundPaddle.currentTime = 0;
            this.soundPaddle.play().catch(e => console.log('Error reproduciendo sonido:', e));
        }

        // Colisión con pared superior
        if (ball.position.y + ballRadius > this.height / 2 - 20) {
            ballVelocity.y = -ballVelocity.y;
            ball.position.y = this.height / 2 - 20 - ballRadius;

            // Reproducir sonido
            this.soundPaddle.currentTime = 0;
            this.soundPaddle.play().catch(e => console.log('Error reproduciendo sonido:', e));
        }

        // Colisión con bloques
        this.blocks.forEach((block, index) => {
            if (block.userData.destroyed) return;

            const blockLeft = block.position.x - block.userData.width / 2;
            const blockRight = block.position.x + block.userData.width / 2;
            const blockTop = block.position.y + block.userData.height / 2;
            const blockBottom = block.position.y - block.userData.height / 2;

            if (
                ball.position.x + ballRadius > blockLeft &&
                ball.position.x - ballRadius < blockRight &&
                ball.position.y + ballRadius > blockBottom &&
                ball.position.y - ballRadius < blockTop
            ) {
                // Determinar qué lado fue golpeado
                const overlapX = Math.min(
                    ball.position.x + ballRadius - blockLeft,
                    blockRight - (ball.position.x - ballRadius)
                );
                const overlapY = Math.min(
                    ball.position.y + ballRadius - blockBottom,
                    blockTop - (ball.position.y - ballRadius)
                );

                if (overlapX < overlapY) {
                    // Colisión horizontal
                    ballVelocity.x = -ballVelocity.x;
                } else {
                    // Colisión vertical
                    ballVelocity.y = -ballVelocity.y;
                }

                // Destruir bloque
                this.destroyBlock(block);
            }
        });

        // Pelota cayó (perder vida)
        if (ball.position.y - ballRadius < -this.height / 2) {
            // Remover pelota
            this.scene.remove(ball);
            const index = this.balls.indexOf(ball);
            if (index > -1) {
                this.balls.splice(index, 1);
            }

            // Si no quedan pelotas, perder vida
            if (this.balls.length === 0) {
                this.lives--;
                this.updateUI();

                if (this.lives > 0) {
                    // Asegurarse de que la pelota principal esté en la escena
                    // Si fue removida, volver a agregarla
                    if (!this.scene.children.includes(this.ball)) {
                        this.scene.add(this.ball);
                    }
                    this.resetBall();
                    this.balls.push(this.ball);
                } else {
                    this.gameOver(false);
                }
            }
        }
    }

    destroyBlock(block) {
        block.userData.destroyed = true;
        this.scene.remove(block);
        this.score += 10;
        this.updateUI();

        // Reproducir sonido
        this.soundBrick.currentTime = 0;
        this.soundBrick.play().catch(e => console.log('Error reproduciendo sonido:', e));

        // Crear power-up si el bloque tenía uno
        if (block.userData.hasPowerUp) {
            this.createPowerUp(block.position.x, block.position.y);
        }

        // Verificar si se completó el nivel
        const remainingBlocks = this.blocks.filter(b => !b.userData.destroyed).length;
        if (remainingBlocks === 0) {
            this.nextLevel();
        }
    }

    nextLevel() {
        this.level++;
        if (this.level > 3) {
            this.gameOver(true);
            return;
        }

        // Limpiar power-ups y proyectiles
        this.powerUps.forEach(pu => this.scene.remove(pu));
        this.powerUps = [];
        this.projectiles.forEach(proj => this.scene.remove(proj));
        this.projectiles = [];
        this.activePowerUps = {};
        
        // Limpiar pelotas extra y mantener solo la principal
        this.balls.forEach(ball => {
            if (ball !== this.ball) {
                this.scene.remove(ball);
            }
        });
        this.balls = [this.ball];

        // Resetear paddle
        this.paddleWidth = this.originalPaddleWidth;
        this.resizePaddle(this.paddleWidth);
        this.ballStuckToPaddle = false;
        this.stuckBall = null;
        this.stuckBallOffsetX = 0;

        this.resetBall();
        this.createLevel(this.level);
        this.updateUI();
    }

    gameOver(won) {
        this.gameRunning = false;
        this.gameWon = won;

        // Detener música de fondo cuando se pierden todas las vidas
        if (!won) {
            this.backgroundMusic.pause();
            this.backgroundMusic.currentTime = 0;
        }

        const gameOverScreen = document.getElementById('gameOverScreen');
        const title = document.getElementById('gameOverTitle');
        const message = document.getElementById('gameOverMessage');

        if (won) {
            title.textContent = '¡Felicidades!';
            message.textContent = `Has completado todos los niveles con ${this.score} puntos.`;
        } else {
            title.textContent = '¡Juego Terminado!';
            message.textContent = `Puntuación final: ${this.score}`;
        }

        gameOverScreen.style.display = 'block';
    }

    restartGame() {
        this.lives = 3;
        this.score = 0;
        this.level = 1;
        this.gameRunning = false;
        this.gameWon = false;

        // Limpiar escena
        this.scene.remove(this.ball);
        this.blocks.forEach(block => this.scene.remove(block));
        this.blocks = [];

        // Limpiar power-ups y proyectiles
        this.powerUps.forEach(pu => this.scene.remove(pu));
        this.powerUps = [];
        this.projectiles.forEach(proj => this.scene.remove(proj));
        this.projectiles = [];
        this.activePowerUps = {};
        this.balls = [];
        this.ballStuckToPaddle = false;
        this.stuckBall = null;
        this.stuckBallOffsetX = 0;

        // Reinicializar
        this.createBall();
        this.balls.push(this.ball);
        this.paddleWidth = this.originalPaddleWidth;
        this.resizePaddle(this.paddleWidth);
        this.createLevel(this.level);
        this.updateUI();

        // Reiniciar música de fondo
        this.backgroundMusic.currentTime = 0;
        this.startBackgroundMusic();

        document.getElementById('gameOverScreen').style.display = 'none';
    }

    updateUI() {
        document.getElementById('lives').textContent = this.lives;
        document.getElementById('score').textContent = this.score.toLocaleString();
        document.getElementById('level').textContent = this.level;
        
        // Mostrar power-ups activos
        const powerUpNames = {
            'ENLARGE_PADDLE': 'Pala Grande',
            'SHRINK_PADDLE': 'Pala Pequeña',
            'SHOOTING': 'Disparos',
            'FAST_BALL': 'Pelota Rápida',
            'STICKY_PADDLE': 'Pala Pegajosa'
        };
        
        const activePowerUpsList = Object.keys(this.activePowerUps)
            .filter(key => Date.now() < this.activePowerUps[key])
            .map(key => powerUpNames[key] || key);
        
        const powerUpsElement = document.getElementById('powerUps');
        if (activePowerUpsList.length > 0) {
            powerUpsElement.innerHTML = '<div class="hud-label" style="margin-bottom: 8px; text-align: center;">Power-ups</div>' + 
                activePowerUpsList.map(pu => `<div class="power-up-item">${pu}</div>`).join('');
        } else {
            powerUpsElement.innerHTML = '<div class="hud-label" style="margin-bottom: 8px; text-align: center; opacity: 0.5;">Power-ups</div><div style="color: rgba(0, 255, 255, 0.3); font-size: 11px; text-align: center; margin-top: 10px;">Ninguno activo</div>';
        }
    }

    createPowerUp(x, y) {
        const powerUpTypes = [
            'ENLARGE_PADDLE',
            'SHRINK_PADDLE',
            'SHOOTING',
            'MULTI_BALL',
            'FAST_BALL',
            'STICKY_PADDLE'
        ];
        
        const type = powerUpTypes[Math.floor(Math.random() * powerUpTypes.length)];
        const size = 15;
        const geometry = new THREE.BoxGeometry(size, size, 5);
        
        // Colores diferentes para cada tipo de power-up
        const colors = {
            'ENLARGE_PADDLE': 0x00ff00, // Verde
            'SHRINK_PADDLE': 0xff0000,  // Rojo
            'SHOOTING': 0xffff00,       // Amarillo
            'MULTI_BALL': 0x00ffff,     // Cyan
            'FAST_BALL': 0xff00ff,      // Magenta
            'STICKY_PADDLE': 0x0088ff   // Azul claro
        };
        
        const material = new THREE.MeshBasicMaterial({ color: colors[type] });
        const powerUp = new THREE.Mesh(geometry, material);
        powerUp.position.set(x, y, 0);
        powerUp.userData = {
            type: type,
            fallSpeed: 2
        };
        
        this.scene.add(powerUp);
        this.powerUps.push(powerUp);
    }

    updateFallingPowerUps() {
        const paddleHalfWidth = this.paddleWidth / 2;
        const paddleHalfHeight = 10;
        const powerUpSize = 7.5;

        this.powerUps.forEach((powerUp, index) => {
            // Caer
            powerUp.position.y -= powerUp.userData.fallSpeed;

            // Colisión con paddle
            if (
                powerUp.position.y - powerUpSize < this.paddle.position.y + paddleHalfHeight &&
                powerUp.position.y + powerUpSize > this.paddle.position.y - paddleHalfHeight &&
                powerUp.position.x + powerUpSize > this.paddle.position.x - paddleHalfWidth &&
                powerUp.position.x - powerUpSize < this.paddle.position.x + paddleHalfWidth
            ) {
                this.activatePowerUp(powerUp.userData.type);
                this.scene.remove(powerUp);
                this.powerUps.splice(index, 1);
            }

            // Si cae fuera de la pantalla, eliminarlo
            if (powerUp.position.y < -this.height / 2) {
                this.scene.remove(powerUp);
                this.powerUps.splice(index, 1);
            }
        });
    }

    activatePowerUp(type) {
        const duration = 10000; // 10 segundos

        switch (type) {
            case 'ENLARGE_PADDLE':
                // Si ya hay SHRINK activo, cancelarlo
                if (this.activePowerUps['SHRINK_PADDLE']) {
                    delete this.activePowerUps['SHRINK_PADDLE'];
                }
                this.paddleWidth = this.originalPaddleWidth * 1.5;
                this.resizePaddle(this.paddleWidth);
                this.activePowerUps['ENLARGE_PADDLE'] = Date.now() + duration;
                this.updateUI();
                break;

            case 'SHRINK_PADDLE':
                // Si ya hay ENLARGE activo, cancelarlo
                if (this.activePowerUps['ENLARGE_PADDLE']) {
                    delete this.activePowerUps['ENLARGE_PADDLE'];
                }
                this.paddleWidth = this.originalPaddleWidth * 0.7;
                this.resizePaddle(this.paddleWidth);
                this.activePowerUps['SHRINK_PADDLE'] = Date.now() + duration;
                this.updateUI();
                break;

            case 'SHOOTING':
                this.activePowerUps['SHOOTING'] = Date.now() + duration;
                this.updateUI();
                break;

            case 'MULTI_BALL':
                // Crear 2 pelotas adicionales (efecto instantáneo, no tiene duración)
                const currentBall = this.balls[0];
                if (currentBall && !currentBall.userData.stuck) {
                    for (let i = 0; i < 2; i++) {
                        const angle = (Math.PI * 2 / 3) * i - Math.PI / 3;
                        const newBall = this.createNewBall(
                            currentBall.position.x,
                            currentBall.position.y
                        );
                        const ballSpeed = this.activePowerUps['FAST_BALL'] ? this.ballSpeed * 1.5 : this.ballSpeed;
                        newBall.userData.velocity.x = Math.sin(angle) * ballSpeed;
                        newBall.userData.velocity.y = Math.abs(Math.cos(angle) * ballSpeed);
                    }
                }
                break;

            case 'FAST_BALL':
                this.activePowerUps['FAST_BALL'] = Date.now() + duration;
                this.updateUI();
                break;

            case 'STICKY_PADDLE':
                this.activePowerUps['STICKY_PADDLE'] = Date.now() + duration;
                this.updateUI();
                break;
        }
    }

    updatePowerUpTimers() {
        const now = Date.now();
        let uiNeedsUpdate = false;
        
        // Verificar power-ups expirados
        if (this.activePowerUps['ENLARGE_PADDLE'] && now > this.activePowerUps['ENLARGE_PADDLE']) {
            delete this.activePowerUps['ENLARGE_PADDLE'];
            this.paddleWidth = this.originalPaddleWidth;
            this.resizePaddle(this.paddleWidth);
            uiNeedsUpdate = true;
        }

        if (this.activePowerUps['SHRINK_PADDLE'] && now > this.activePowerUps['SHRINK_PADDLE']) {
            delete this.activePowerUps['SHRINK_PADDLE'];
            this.paddleWidth = this.originalPaddleWidth;
            this.resizePaddle(this.paddleWidth);
            uiNeedsUpdate = true;
        }

        if (this.activePowerUps['SHOOTING'] && now > this.activePowerUps['SHOOTING']) {
            delete this.activePowerUps['SHOOTING'];
            uiNeedsUpdate = true;
        }

        if (this.activePowerUps['FAST_BALL'] && now > this.activePowerUps['FAST_BALL']) {
            delete this.activePowerUps['FAST_BALL'];
            uiNeedsUpdate = true;
        }

        if (this.activePowerUps['STICKY_PADDLE'] && now > this.activePowerUps['STICKY_PADDLE']) {
            delete this.activePowerUps['STICKY_PADDLE'];
            if (this.ballStuckToPaddle && this.stuckBall) {
                // Lanzar la pelota automáticamente cuando expira el power-up
                this.launchStuckBall();
            }
            uiNeedsUpdate = true;
        }

        if (uiNeedsUpdate) {
            this.updateUI();
        }
    }

    shootProjectile() {
        const projectileSize = 5;
        const geometry = new THREE.BoxGeometry(projectileSize, projectileSize * 2, 5);
        const material = new THREE.MeshBasicMaterial({ color: 0xffff00 });
        const projectile = new THREE.Mesh(geometry, material);
        projectile.position.x = this.paddle.position.x;
        projectile.position.y = this.paddle.position.y + 20;
        projectile.position.z = 0;
        projectile.userData = {
            speed: 8
        };
        
        this.scene.add(projectile);
        this.projectiles.push(projectile);
    }

    updateProjectiles() {
        const projectileSize = 2.5;
        
        this.projectiles.forEach((projectile, index) => {
            // Mover proyectil hacia arriba
            projectile.position.y += projectile.userData.speed;

            // Colisión con bloques
            this.blocks.forEach(block => {
                if (block.userData.destroyed) return;

                const blockLeft = block.position.x - block.userData.width / 2;
                const blockRight = block.position.x + block.userData.width / 2;
                const blockTop = block.position.y + block.userData.height / 2;
                const blockBottom = block.position.y - block.userData.height / 2;

                if (
                    projectile.position.x + projectileSize > blockLeft &&
                    projectile.position.x - projectileSize < blockRight &&
                    projectile.position.y + projectileSize > blockBottom &&
                    projectile.position.y - projectileSize < blockTop
                ) {
                    // Destruir bloque y proyectil
                    this.destroyBlock(block);
                    this.scene.remove(projectile);
                    this.projectiles.splice(index, 1);
                }
            });

            // Si sale de la pantalla, eliminarlo
            if (projectile.position.y > this.height / 2) {
                this.scene.remove(projectile);
                this.projectiles.splice(index, 1);
            }
        });
    }

    animate() {
        requestAnimationFrame(() => this.animate());

        if (this.lives > 0 && !this.gameWon) {
            this.updatePaddle();
            this.updateBall();
        }

        this.renderer.render(this.scene, this.camera);
    }
}

// Inicializar juego cuando se carga la página
window.addEventListener('DOMContentLoaded', () => {
    new ArkanoidGame();
});
