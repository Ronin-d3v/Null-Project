import * as THREE from 'three'

export interface SmokeParticle {
  position: [number, number, number]
  velocity: [number, number, number]
  life: number
  maxLife: number
  size: number
}

export class SmokeParticlePool {
  readonly particles: SmokeParticle[]
  readonly capacity: number
  private cursor = 0

  constructor(capacity = 96) {
    this.capacity = capacity
    this.particles = Array.from({ length: capacity }, () => ({
      position: [0, -1000, 0] as [number, number, number],
      velocity: [0, 0, 0] as [number, number, number],
      life: 0,
      maxLife: 1,
      size: 0,
    }))
  }

  get activeCount(): number {
    return this.particles.reduce((count, particle) => count + (particle.life > 0 ? 1 : 0), 0)
  }

  emit(
    position: readonly number[],
    velocity: readonly number[],
    life = 1.2,
    size = 0.35
  ): void {
    const particle = this.particles[this.cursor]
    this.cursor = (this.cursor + 1) % this.capacity
    particle.position = [position[0] || 0, position[1] || 0, position[2] || 0]
    particle.velocity = [velocity[0] || 0, velocity[1] || 0, velocity[2] || 0]
    particle.life = life
    particle.maxLife = life
    particle.size = size
  }

  update(delta: number): void {
    const dt = Math.min(Math.max(0, delta), 0.1)
    for (const particle of this.particles) {
      if (particle.life <= 0) continue
      particle.life -= dt
      if (particle.life <= 0) {
        particle.life = 0
        particle.position[1] = -1000
        continue
      }
      particle.velocity[1] += 0.35 * dt
      const drag = Math.exp(-1.8 * dt)
      particle.velocity[0] *= drag
      particle.velocity[2] *= drag
      particle.position[0] += particle.velocity[0] * dt
      particle.position[1] += particle.velocity[1] * dt
      particle.position[2] += particle.velocity[2] * dt
      particle.size += dt * 0.25
    }
  }
}

export class SmokeSystem {
  readonly points: THREE.Points
  readonly pool: SmokeParticlePool
  private readonly positions: Float32Array
  private readonly sizes: Float32Array
  private readonly alphas: Float32Array

  constructor(capacity = 96) {
    this.pool = new SmokeParticlePool(capacity)
    this.positions = new Float32Array(capacity * 3)
    this.sizes = new Float32Array(capacity)
    this.alphas = new Float32Array(capacity)
    for (let index = 0; index < capacity; index += 1) this.positions[index * 3 + 1] = -1000

    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3).setUsage(THREE.DynamicDrawUsage))
    geometry.setAttribute('particleSize', new THREE.BufferAttribute(this.sizes, 1).setUsage(THREE.DynamicDrawUsage))
    geometry.setAttribute('alpha', new THREE.BufferAttribute(this.alphas, 1).setUsage(THREE.DynamicDrawUsage))
    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: `
        attribute float particleSize;
        attribute float alpha;
        varying float vAlpha;
        void main() {
          vAlpha = alpha;
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = particleSize * (300.0 / max(1.0, -mvPosition.z));
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        varying float vAlpha;
        void main() {
          float d = distance(gl_PointCoord, vec2(0.5));
          float softness = 1.0 - smoothstep(0.1, 0.5, d);
          gl_FragColor = vec4(0.72, 0.72, 0.72, softness * vAlpha);
        }
      `,
    })
    this.points = new THREE.Points(geometry, material)
    this.points.name = 'tire-smoke'
    this.points.frustumCulled = false
    this.points.renderOrder = 3
  }

  emit(position: readonly number[], velocity: readonly number[], life?: number, size?: number): void {
    this.pool.emit(position, velocity, life, size)
    this.sync()
  }

  update(delta: number): void {
    this.pool.update(delta)
    this.sync()
  }

  private sync(): void {
    for (let index = 0; index < this.pool.particles.length; index += 1) {
      const particle = this.pool.particles[index]
      this.positions[index * 3] = particle.position[0]
      this.positions[index * 3 + 1] = particle.position[1]
      this.positions[index * 3 + 2] = particle.position[2]
      this.sizes[index] = particle.size
      this.alphas[index] = particle.life > 0 ? (particle.life / particle.maxLife) * 0.42 : 0
    }
    this.points.geometry.getAttribute('position').needsUpdate = true
    this.points.geometry.getAttribute('particleSize').needsUpdate = true
    this.points.geometry.getAttribute('alpha').needsUpdate = true
  }
}
