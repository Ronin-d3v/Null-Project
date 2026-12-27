/* tslint:disable */
/* eslint-disable */

export class CarPhysics {
    free(): void;
    [Symbol.dispose](): void;
    accelerate(delta: number): void;
    brake(delta: number): void;
    center_steering(_delta: number): void;
    collide(x: number, y: number, z: number, rotation: number): void;
    collide_with_normal(normal_x: number, normal_z: number, penetration: number): void;
    get_position(): Float32Array;
    get_rotation(): number;
    get_speed(): number;
    get_state(): string;
    get_steering(): number;
    get_velocity(): Float32Array;
    constructor();
    reset(): void;
    set_pose(x: number, y: number, z: number, rotation: number): void;
    set_velocity(x: number, z: number): void;
    steer_left(delta: number): void;
    steer_right(delta: number): void;
    update(delta: number): void;
}

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_carphysics_free: (a: number, b: number) => void;
    readonly carphysics_accelerate: (a: number, b: number) => void;
    readonly carphysics_brake: (a: number, b: number) => void;
    readonly carphysics_center_steering: (a: number, b: number) => void;
    readonly carphysics_collide: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly carphysics_collide_with_normal: (a: number, b: number, c: number, d: number) => void;
    readonly carphysics_get_position: (a: number) => [number, number];
    readonly carphysics_get_rotation: (a: number) => number;
    readonly carphysics_get_speed: (a: number) => number;
    readonly carphysics_get_state: (a: number) => [number, number];
    readonly carphysics_get_steering: (a: number) => number;
    readonly carphysics_get_velocity: (a: number) => [number, number];
    readonly carphysics_new: () => number;
    readonly carphysics_reset: (a: number) => void;
    readonly carphysics_set_pose: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly carphysics_set_velocity: (a: number, b: number, c: number) => void;
    readonly carphysics_steer_left: (a: number, b: number) => void;
    readonly carphysics_steer_right: (a: number, b: number) => void;
    readonly carphysics_update: (a: number, b: number) => void;
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
    readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
